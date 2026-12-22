import {listingDates} from './site-manager.mjs';
import {publicationCopy} from './publication-copy.mjs';
import {homepage} from './homepage.mjs';
import {liveSite,listingSettings} from './site-manager.mjs';
import {applySiteHtml,managedHomepage,homepageLabels,blockMarkup,partnerMarkup} from './site-render.mjs';
import { readFile, readdir } from "node:fs/promises";
import { libraryMarkup } from "./catalogue.mjs";
import { renderArchive } from "./archive.mjs";
import { records } from "./editorial-store.mjs";
import { keyOf, editionPage, libraryEntry, populate } from "./editions.mjs";
import { icon } from "./icons.mjs";
import { effectiveSource } from "./cms-content.mjs";
import { contentRecords } from "./content-store.mjs";
import { publicationShare, contentPage, contentListing, areaListing, airQualityListing, refreshHomepage, authorName } from "./content-render.mjs";
import { focusAreas, areaPage, generatedPages, airQualityPage } from "./focus-areas.mjs";
import { widenMenus } from "./menu-panels.mjs";
import {pagePath,rewritePublicLinks} from './public-urls.mjs';
import {publicOrigin} from './http-utils.mjs';

export const project = new URL("./", import.meta.url);
const content = new URL("content/", project);

// Each entry keeps the source label and URL used by the author.
function articleLinks(markup) {
  const links = new Map();
  for (const match of markup.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = match[2].replace(/<[^>]*>/g, "").trim();
    if (label && !links.has(match[1])) links.set(match[1], label);
  }
  if (!links.size) return "";
  const items = [...links].map(([href, label]) => '<li><a href="' + href + '">' + label + '</a></li>').join("");
  return '<details class="article-links"><summary>Links in this article</summary><ul>' + items + '</ul></details>';
}

export async function loadTemplates(override = null) {
  const custom=liveSite('pages')?.pages||[];
  const originals = (await readdir(content)).filter(file => /^[a-z0-9-]+\.html$/.test(file));
  const managed = (await contentRecords()).map(r=>r.live ? {...r,live:publicationCopy(r.live)} : r);
  const managedSources = new Set(managed.map(r=>r.sourceKey).filter(Boolean));
  const liveManaged = managed.filter(r=>r.live);
  const published = (await records()).filter(r=>r.live).sort((a,b)=>b.live.date.localeCompare(a.live.date) || b.published.localeCompare(a.published));
  const editions = new Map(published.map(record=>[keyOf(record)+".html", record.live]));
  const files = [...new Set([...originals.filter(f=>!managedSources.has(f.slice(0,-5))),...[...editions.keys()].filter(f=>!managedSources.has(f.slice(0,-5))),...liveManaged.map(r=>r.slug+'.html'),...custom.map(p=>p.slug+'.html'),...(liveSite('people')?.partners?.length?['partners.html']:[]),...generatedPages.map(p=>p+'.html')])];
  const names = new Set([...originals.map(f=>f.slice(0,-5)),...files.map(file => file.slice(0, -5)),...managed.map(r=>r.slug)]);
  const aliases = new Map(managed.filter(r=>r.sourceKey).map(r=>[r.sourceKey,r.slug]));
  const baseLayout = await readFile(new URL("layout.html", project), "utf8");
  const layout = override?.id === "site-layout" ? override.source : await effectiveSource("site-layout", baseLayout);
  async function render(file) {
    if (!files.includes(file)) return null;
    const item = liveManaged.find(r=>r.slug+'.html'===file);
    if (item) return format(contentPage({...item.live,id:item.id},managed),false,item.kind==='article'?'location':'',file);
    const customPage=custom.find(p=>p.slug+'.html'===file);if(customPage)return format({title:customPage.title,main:'<main id="main" class="inside wrap" tabindex="-1"><h1>'+escapeTitle(customPage.title)+'</h1>'+blockMarkup(customPage.blocks,managed)+'</main>'},false,'',file);
    const area=focusAreas.find(a=>areaPage(a)+'.html'===file);if(area)return format(areaListing(area,managed),false,'',file);
    if(file===airQualityPage+'.html')return format(airQualityListing(managed),false,'',file);
    if(file==='partners.html')return format({title:'Our partners',main:'<main id="main">'+partnerMarkup()+'</main>'},false,'',file);
    if (editions.has(file)) {
      const edition = editions.get(file);
      return format(editionPage(edition),false,edition.type === "article" ? "location" : "",file);
    }
    const original = await readFile(new URL(file, content), "utf8");
    const source = override?.id === file.slice(0,-5) ? override.source : await effectiveSource(file.slice(0,-5), original);
    const parts = source.match(/^<!-- (.*?) -->\s*([\s\S]+)$/);
    if (!parts) throw new Error("Missing page title in " + file);
    const home = file === "index.html";
    let markup=parts[2].trim();
    if(file==='about.html'&&!managed.some(r=>r.live?.kind==='event')){
      markup=markup.replace('<p><a href="{{page:events}}">Events</a></p>','');
    }
    let main = populate(file,markup,published);
    if (file === "articles.html") main = await renderArchive(main,published,managed);
    if (file === "index.html") main = homepageLabels(managedHomepage(managed)||refreshHomepage(main,managed));
    const listingKinds = {'projects.html':'project','reports.html':'report','videos.html':'video','events.html':'event','team.html':'author','bulletins.html':'bulletin'};
    if (listingKinds[file]) main=contentListing(listingKinds[file],orderedTeam(managed),main);
    if(file==='air-archive.html')main=contentListing('bulletin',managed.filter(r=>r.live?.average),main);
    if(file==='morning-archive.html')main=contentListing('bulletin',managed.filter(r=>r.live?.kind==='bulletin'&&!r.live.average),main);
    if (file === "library.html") {
      // Projects have their own section; the library holds only things to read or watch.
      const entries=liveManaged.filter(r=>r.kind!=='author'&&r.kind!=='project').map(r=>({...listingDates(r),sortOrder:r.live.sortOrder,key:r.slug,kind:{article:'Article',project:'Project',bulletin:'Bulletin',report:'Report',video:'Video',event:'Event'}[r.kind],title:r.live.title,byline:[authorName(r.live,managed),r.live.date&&dateLabelForLibrary(r.live.date)].filter(Boolean).join(', '),excerpt:r.live.summary}));
      const config=listingSettings('library');
      if(config.heading)main=main.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/,()=>'<h1>'+escapeTitle(config.heading)+'</h1>');
      if(config.intro)main=main.replace('</header>',()=>'<p class="deck">'+escapeTitle(config.intro)+'</p></header>');
      if(config.emptyText)main=main.replace(/(<p id="nothing-found"[^>]*>)[\s\S]*?(<\/p>)/,(_,a,b)=>a+escapeTitle(config.emptyText)+b);
      const catalogue = await libraryMarkup(originals.filter(f=>!managedSources.has(f.slice(0,-5))), content, entries, config.sort);
      main = main.replace("{{formats}}", () => catalogue.formats).replace("{{records}}", () => catalogue.records);
    }
    if (main.includes('class="byline"')) {
      const title = parts[1].replace(/\s*\| Public Square EA$/, "").replace(/&amp;/g, "&").replace(/&#39;|&apos;|&#x27;/gi, "'").replace(/&quot;/g, '"');
      const query = '<a href="mailto:info@publicsquareea.org?subject=' + encodeURIComponent("Editorial query: " + title) + '">Query this article</a>';
      const references = articleLinks(main);
      main = main.replace(/(<p class="byline">[\s\S]*?<\/p>)/, (_, byline) => byline + '<div class="article-tools">' + query + references + '</div>');
      main = main.replace("</main>", '<aside class="reader-note"><a href="{{page:library}}">Research library</a>' + query + '</aside></main>');
    }
    const archiveCurrent = file === "articles.html" ? "page" : main.includes('class="byline"') ? "location" : "";
    return format({title:parts[1],main},home,archiveCurrent,file);
  }
  function format({title,main},home,archiveCurrent = "",file="") {
    const root = '/';
    if(home) main=homepage(main,managed,!!liveSite('home')||override?.id==='index');
    if(file==='air-data-guide.html') main=main.replace('<section',publicationShare+'<section');
    if(file==='library.html'){
      const resultsShare=publicationShare.replace('Share this publication','Share library results').replace('<span>Share</span>','<span>Share results</span>');
      main=main.replace(/<p [^>]*id="results-count"[^>]*><\/p>/,count=>'<div class="library-results-bar">'+count+resultsShare+'</div>');
    }
    if(['articles','reports','videos','bulletins','air-archive','morning-archive','library'].includes(file.replace(/\.html$/,''))){
      main+='<template id="card-share">'+publicationShare+'</template>';
    }
    const formatted=layout
      .replace('</head>',file==='articles.html'?'<link rel="stylesheet" href="/assets/archive.css"></head>':'</head>')
      .replace('</head>',home?'<link rel="stylesheet" href="/assets/homepage.css"><script defer src="/assets/homepage.js"></script></head>':'</head>')
      .replace("{{archive-current}}",archiveCurrent ? ' aria-current="' + archiveCurrent + '"' : "")
      .replace("{{title}}", () => title)
      .replace("{{main}}", () => main)
      .replace(/\{\{icon:([a-z]+)\}\}/g, (_, name) => icon(name))
      .replaceAll("{{root}}", root)
      .replace(/\{\{page:([\w-]+)\}\}/g, (_, name) => {
        name = aliases.get(name) || name;
        if (!names.has(name)) throw new Error("Unknown publication link: " + name);
        return pagePath(name);
      });
    return rewritePublicLinks(widenMenus(applySiteHtml(formatted,home?'/':'/pages/'+file,managed),managed),publicOrigin);
  }
  return { files, render, preview: draft => format(draft.kind ? contentPage(publicationCopy(draft),managed) : editionPage(draft),false).replace("<head>",'<head><base href="/">') };
}
function dateLabelForLibrary(date) { return new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z')); }

function escapeTitle(value){return String(value).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function orderedTeam(records){const order=liveSite('people')?.team||[];return records.map(r=>{const index=order.findIndex(i=>i.contentId===r.id);return r.kind==='author'&&order.length?{...r,live:r.live?{...r.live,sortOrder:index<0?1000+(r.live.sortOrder||0):index}:null}:r;});}
