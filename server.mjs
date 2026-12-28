import { handleViews } from './article-views.mjs';
import { serveAsset } from './public-assets.mjs';
import {liveSite} from './site-manager.mjs';
import {queueEnquiryMail,runOperations,recoverStaleMail} from './admin-operations.mjs';
import {htmlEscape} from './rich-text.mjs';
import { handleEditor } from "./editorial-routes.mjs";
import { createServer } from "node:http";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { gzip } from "node:zlib";
import { promisify } from "node:util";
import { loadTemplates, project } from "./render.mjs";
import { handleAdmin, serveUpload } from "./admin-routes.mjs";
import { needsSetup, setupToken } from "./admin-auth.mjs";
import { publicOrigin, production, originFor } from "./http-utils.mjs";
import { dataDirectory } from "./cms-db.mjs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { ensureContent } from './content-store.mjs';
import { db } from './cms-db.mjs';
import { handleAirMap } from './air-map-data.mjs';
import { databaseCache } from './database-cache.mjs';
import {pagePath,cleanPublicUrl} from './public-urls.mjs';
import {searchPolicy} from './search-index.mjs';

const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".webp": "image/webp", ".pdf": "application/pdf",
};
const inbox = pathToFileURL(resolve(dataDirectory, "inquiries") + "/");
const compress = promisify(gzip);
const cachedPage = databaseCache();

async function saveInquiry(request, response) {
  const reply = (status, message) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ message }));
  };
  if (request.headers.origin !== originFor(request)) return reply(403, "Open the contact page and try again.");
  if (request.headers["content-type"] !== "application/json") return reply(415, "Send the form as JSON.");
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 32768) return reply(413, "Please shorten your message.");
    chunks.push(chunk);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { return reply(400, "Check the form and try again."); }
  const field = key => typeof data?.[key] === "string" ? data[key].trim() : "";
  const name = field("name"), email = field("email"), message = field("message");
  if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || email.length > 254 || !message || message.length > 5000) {
    return reply(400, "Enter your name, a valid email address and a message of up to 5,000 characters.");
  }
  await mkdir(inbox, { recursive: true });
  await writeFile(new URL(randomUUID() + ".json", inbox), JSON.stringify({
    receivedAt: new Date().toISOString(), name, email, message
  }, null, 2), { flag: "wx" });
  queueEnquiryMail({name,email,message});
  return reply(201, "Your enquiry has been received by Public Square EA.");
}

function missingPage(request,response,status=404){
  const heading=status===410?'This page has been retired':'Page not found';
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="robots" content="noindex"><title>${heading} | Public Square EA</title>
    <link rel="stylesheet" href="/assets/site.css"></head>
    <body><main class="wrap inside"><p><a href="/">Public Square EA</a></p><h1>${heading}</h1>
    <p>Search the <a href="/library">research library</a> or browse <a href="/articles">all articles</a>.</p>
    <p>Explore <a href="/projects">our projects</a>, meet <a href="/team">the team</a> or
    <a href="/contact">contact us</a> for help finding a publication.</p></main></body></html>`;
  response.writeHead(status,{'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex'});
  response.end(request.method==='HEAD'?undefined:html);
}

const legacyProjects=new Map([
  ['kampala-breathes-campaign','kampala-breathes'],
  ['the-kampala-airwatch-project','kampala-airwatch'],
  ['the-portable-monitor-borrowing-programme','portable-monitors'],
  ['airtrack-premium-uganda-pilot','airtrack-premium-uganda-pilot'],
  ['art-and-activism','art-and-activism'],
  ['greenlyf-network-mubs-collaboration','greenlyf-mubs']
]);

const server = createServer(async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  try {
    const host = request.headers.host;
    const allowedHosts = publicOrigin ? [new URL(publicOrigin).host] : ["127.0.0.1:" + port, "localhost:" + port];
    const route = new URL(request.url, "http://localhost").pathname;
    if (route === "/healthz" && ["GET","HEAD"].includes(request.method)) {
      response.writeHead(200,{"Content-Type":"text/plain"}).end(request.method === "HEAD" ? undefined : "ok"); return;
    }
    if (!allowedHosts.includes(host)) {
      if (publicOrigin && host === 'admin.' + new URL(publicOrigin).host && ['GET','HEAD'].includes(request.method)) {
        const target = new URL(request.url, 'http://localhost');
        response.writeHead(301, { Location: publicOrigin + (route.startsWith('/admin/') ? route : '/admin/') + target.search }).end();
        return;
      }
      const redirectHosts = (process.env.REDIRECT_HOSTS || '').split(',').map(value => value.trim()).filter(Boolean);
      if (publicOrigin && redirectHosts.includes(host) && ['GET','HEAD'].includes(request.method)) {
        response.writeHead(301, { Location: publicOrigin + new URL(request.url, 'http://localhost').pathname + new URL(request.url, 'http://localhost').search }).end();
        return;
      }
      response.writeHead(403).end();
      return;
    }
    if (route==='/api/article-views' || route.startsWith('/api/article-views/')) return handleViews(route,request,response);
    if(route==='/api/map-settings'&&request.method==='GET'){response.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(liveSite('map')||{}));return;}
    const redirectRule=liveSite('seo')?.redirects?.find(r=>r.from===route||cleanPublicUrl(r.from)===route);if(redirectRule&&['GET','HEAD'].includes(request.method)){const target=cleanPublicUrl(redirectRule.to,publicOrigin);if(target.split(/[?#]/)[0]!==route){response.writeHead(301,{Location:target}).end();return;}}
    if(route==='/robots.txt'&&['GET','HEAD'].includes(request.method)){const body='User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/admin/\nSitemap: '+originFor(request)+'/sitemap.xml\n';response.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'}).end(request.method==='HEAD'?undefined:body);return;}
    if(route==='/sitemap.xml'&&['GET','HEAD'].includes(request.method)){const templates=await loadTemplates(),origin=originFor(request),seo=liveSite('seo');
      const urls=templates.files.map(f=>pagePath(f.slice(0,-5))).filter(path=>{
        const page=seo?.pages?.find(p=>cleanPublicUrl(p.path)===path);
        const policy=searchPolicy(path,page);
        if(policy.noindex)return false;
        if(policy.canonical&&cleanPublicUrl(policy.canonical.startsWith('/')?origin+policy.canonical:policy.canonical,origin)!==origin+path)return false;
        const rule=seo?.redirects?.find(r=>cleanPublicUrl(r.from)===path);
        return !rule||cleanPublicUrl(rule.to,origin).split(/[?#]/)[0]===path;
      });
      const xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(path=>'<url><loc>'+htmlEscape(origin+path)+'</loc></url>').join('')+'</urlset>';response.writeHead(200,{'Content-Type':'application/xml'}).end(request.method==='HEAD'?undefined:xml);return;}
    if (await handleAdmin(route, request, response)) return;
    if (await serveUpload(route, request, response)) return;
    if (await handleAirMap(route, request, response)) return;
    if (await handleEditor(route, request, response)) return;
    // Wix blog listings (categories, tags, hashtags, pagination) no longer exist on this site.
    if(['GET','HEAD'].includes(request.method)&&(
      /^\/blog\/(?:categories|tags|hashtags|page)(?:\/|$)/.test(route)||
      /^\/members-area\/[^/]+\/profile\/?$/.test(route)
    ))return missingPage(request,response,410);
    if(['GET','HEAD'].includes(request.method)) {
      const staticAliases={'/contact-3':'contact','/team-4':'team','/news':'projects','/news-bulletins':'bulletins','/s-projects-side-by-side':'about','/blog':'articles','/reports-and-briefs':'reports','/our-team':'team','/about-public-square':'about'};
      const oldSlug=route.match(/^\/(?:pages\/([a-z0-9-]+)\.html|post\/([a-z0-9-]+)\/?|([a-z0-9-]+)(?:\.html|\/)?)$/);
      const projectKey=route.match(/^\/news\/([a-z0-9-]+)\.?\/?$/)?.[1];
      const slug=legacyProjects.get(projectKey)||oldSlug?.[1]||oldSlug?.[2]||oldSlug?.[3];
      const redirect=slug && db.prepare('SELECT content_id FROM content_redirects WHERE slug = ?').get(slug);
      const item=slug && db.prepare('SELECT slug FROM content_records WHERE live IS NOT NULL AND (id=? OR source_key=? OR slug=?) ORDER BY updated DESC LIMIT 1').get(redirect?.content_id||null,slug,slug);
      const alias=staticAliases[route.replace(/\/$/,'')];
      const target=route==='/map/index.html'?'/map':alias?pagePath(alias):slug?pagePath(item?.slug||slug):null;
      if(target&&target!==route){response.writeHead(301,{Location:target+new URL(request.url,'http://localhost').search}).end();return;}
    }
    if (request.method === "POST" && route === "/api/inquiries") {
      await saveInquiry(request, response);
      return;
    }
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405).end();
      return;
    }
    const slug=route.match(/^\/([a-z0-9-]+)$/)?.[1];
    const page = route === '/' ? 'index.html' : slug&&slug!=='map'?slug+'.html':null;
    let body, type;
    if (page) {
      body = await cachedPage('html:'+page,async()=>(await loadTemplates()).render(page));
      type = types[".html"];
    } else if (route === '/map' || /^\/assets\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.[a-z0-9]+$/i.test(route)) {
      const assetType = types[extname(route)];
      if (route.startsWith('/assets/') && assetType && !assetType.startsWith('text/')) {
        return await serveAsset(route, request, response, assetType);
      }
      body = await readFile(new URL(route==='/map'?'map/index.html':route.slice(1), project));
      type = types[route==='/map'?'.html':extname(route)];
    }
    if (body == null || !type) {
      if(!/^\/(assets|api|admin|media)(\/|$)/.test(route))return missingPage(request,response);
      response.writeHead(404).end("Page not found");
      return;
    }
    if (type.startsWith("text/")) {
      response.setHeader("Vary", "Accept-Encoding");
      const encodings = (request.headers["accept-encoding"] || "").split(",");
      const gzipAllowed = encodings.some(value => /^\s*gzip\s*(?:;\s*q=(?:1(?:\.0+)?|0\.\d*[1-9]\d*))?\s*$/i.test(value));
      if (gzipAllowed) {
        const source=body;
        body = page ? await cachedPage('gzip:'+page+':'+createHash('sha256').update(source).digest('hex'),()=>compress(source)) : await compress(source);
        response.setHeader("Content-Encoding", "gzip");
      }
    }
    if (route.startsWith('/assets/') && !type.startsWith('text/html')) {
      const tag = '"' + createHash('sha256').update(body).digest('hex') + '"';
      response.setHeader('ETag', tag);
      response.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      if (request.headers['if-none-match'] === tag) return response.writeHead(304).end();
    }
    response.writeHead(200, { "Content-Type": type, "Content-Length": Buffer.byteLength(body) });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch (error) {
    if (error.code === "ENOENT") response.writeHead(404).end("Page not found");
    else {
      console.error(error.message);
      response.writeHead(500).end("The server could not complete this request.");
    }
  }
});
await ensureContent();
const operationsTimer=setInterval(()=>runOperations().catch(e=>console.error('Background operations:',e.message)),30000);operationsTimer.unref();
recoverStaleMail();
runOperations().catch(e=>console.error('Background operations:',e.message));
server.listen(port, production ? "0.0.0.0" : "127.0.0.1", () => {
  const origin = publicOrigin || "http://127.0.0.1:" + port;
  console.log("Public Square EA is open at " + origin);
  if (needsSetup()) console.log("Create the first administrator using this one-time setup link: " + origin + "/admin/?setup=" + encodeURIComponent(setupToken));
});
