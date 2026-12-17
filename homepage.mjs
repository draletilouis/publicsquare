import {listingDates,newestFirst} from './site-manager.mjs';
import {htmlEscape as esc} from './rich-text.mjs';
import {authorName} from './content-render.mjs';

const date = value => new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value));
const link = (path,title,style='jump') => `<a class="${style}" href="/${path}">${title} <span aria-hidden="true">→</span></a>`;
import {liveSite,modules} from './site-manager.mjs';
import {topics} from './article-topics.mjs';
import {focusAreas,focusAreaOf,areaPage} from './focus-areas.mjs';

const kindLabels={report:'Report',bulletin:'Bulletin',video:'Video'};
// Publications about the won campaigns are reached through their cards under "Our work", so they are not repeated below.
export const impactSlugs=['public-square-ea-statement-closing-the-utlheist-campaign','justiceforpensioners-concludes-in-success-for-more-than-1-600-pensioners'];

const paths = {
 leaf:'M20 3C20 16 18 21 7 18 2 7 12 6 20 3ZM3 22 15 10',
 scales:'M12 3v18M7 21h10M4 7h16M7 7l-3 7a3 3 0 0 0 6 0ZM17 7l-3 7a3 3 0 0 0 6 0Z',
 book:'M4 5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2V5Zm0 15a2 2 0 0 0 2 2h14v-4M8 7h8',
 bulb:'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z'
};
const symbol = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;

// "Our work" is the single homepage section about what Public Square does, grouped by the About page's focus areas.
// Each area is a <details> panel: hovering opens it on devices with a mouse (homepage.js), and a click or tap
// opens it everywhere else. Projects come from live records, so editors change them in the admin.
function ourWork(records){
 const projects=records.filter(r=>r.live?.kind==='project').sort((a,b)=>newestFirst(listingDates(a),listingDates(b)));
 const item=r=>`<li><a href="/${esc(r.slug)}">${esc(r.live.title)}</a>${r.live.status&&r.live.status!=='undefined'?`<small>${esc(r.live.status)}</small>`:''}</li>`;
 const areas=focusAreas.map(area=>{
   const mine=projects.filter(r=>focusAreaOf(r.live.topic)===area);
   const list=mine.length?`<ul>${mine.map(item).join('')}</ul>`:'<p class="sq-empty">Our projects in this area will be listed here.</p>';
   const air=area.topics.includes('air-quality')&&mine.some(r=>r.live.topic==='air-quality')?' · <a href="/air-quality-map">Air quality map</a> · <a href="/bulletins">Bulletins</a>':'';
   const extra=mine.length?`<p class="sq-more"><a href="/${areaPage(area)}">See this area</a>${air}</p>`:'';
   return `<details class="sq-area" id="work-${area.slug}"><summary>${symbol(area.icon)}<h3>${esc(area.name)}</h3><span class="sq-desc">${esc(area.description)}</span><span class="sq-count">See projects</span></summary><div class="sq-panel">${list}${extra}</div></details>`;
 });
 return `<section class="sq-section wrap sq-work"><div class="sq-row"><h2>Our work</h2></div><p class="sq-lede">Our four focus areas. Hover over an area, or select it, to see its projects and campaigns.</p><div class="sq-areas-work">${areas.join('')}</div></section>`;
}

export function topicNames(){
 const names=new Map(topics);
 const terms=(liveSite('taxonomy')?.terms||[]).filter(t=>t.type==='category');
 if(terms.length){names.clear();for(const t of terms)names.set(t.slug,t.name);}
 return names;
}

// Publications are things to read: text-only cards labelled by topic, with author and date as supporting detail.
function publications(records,main){
 const selected=main.match(/class="lead[^"]*"[\s\S]*?href="\{\{page:([^}]+)\}\}"/)?.[1];
 const lead=selected && records.find(r=>r.live && (r.sourceKey===selected||r.slug===selected));
 const names=topicNames();
 const items=records.filter(r=>r.live && listingDates(r).date && ['article','report','bulletin','video'].includes(r.live.kind) && !impactSlugs.includes(r.slug)).sort((a,b)=>newestFirst(listingDates(a),listingDates(b))).slice(0,3);
 const card=record=>{const {slug,live:d}=record,when=listingDates(record).date;
   const label=kindLabels[d.kind]||names.get(d.topic)||'Article';
   return `<article><small>${esc(label)}</small><h3><a href="/${esc(slug)}">${esc(d.title)}</a></h3>${d.summary?`<p>${esc(d.summary.length>180?d.summary.slice(0,180).replace(/\s+\S*$/,'')+'…':d.summary)}</p>`:''}<p class="sq-date">${authorName(d,records)?esc(authorName(d,records))+' · ':''}<time datetime="${esc(when)}">${date(when)}</time></p></article>`;};
 const used=new Set(records.filter(r=>r.live?.kind==='article').map(r=>r.live.topic));
 const topicLinks=[...names].filter(([slug])=>used.has(slug)).map(([slug,name])=>`<a href="/articles?topic=${encodeURIComponent(slug)}">${esc(name)}</a>`).join('');
 return `<section class="sq-section wrap"><div class="sq-row"><h2>Publications</h2>${link('library','All publications')}</div><p class="sq-lede">Analysis, reports and statements from our researchers and writers.</p><div class="sq-grid">${items.map(card).join('')}</div>${topicLinks?`<nav class="sq-topics" aria-label="Articles by topic"><span>Read by topic</span>${topicLinks}</nav>`:''}${lead && !items.includes(lead)?`<p class="sq-pick">Editor selection · <a href="/${esc(lead.slug)}">${esc(lead.live.title)}</a></p>`:''}</section>`;
}

const mission='Public Square EA is a non-partisan East African think tank and civil society organisation. We bring people together to debate ideas, shape public decisions and hold power accountable.';

const hero = gallery => `<section class="sq-hero"><div class="wrap">
 <div class="sq-intro"><div class="sq-kicker">Independent think tank · East Africa</div>
 <h1>Ideas.<br>Organizing.<br><em>People.</em></h1>
 <p>${mission}</p>
 <div class="sq-actions">${link('projects','Explore our work','sq-btn')}${link('about','About us')}</div></div>
 <figure class="sq-gallery" data-photos="${esc(JSON.stringify(gallery))}">
 <img src="${esc(gallery[0].image)}" alt="${esc(gallery[0].alt)}" fetchpriority="high">
 <figcaption><span aria-live="polite">${esc(gallery[0].caption)}</span><div hidden><button type="button" aria-label="Previous photograph">←</button><button type="button" aria-label="Next photograph">→</button></div></figcaption></figure>
 </div></section>`;
const feature=photos=>`<section class="sq-feature wrap"><img loading="lazy" src="${esc(photos.feature)}" alt="${esc(photos.featureAlt)}"><div><div class="sq-kicker">Air is Life</div><h2 lang="lg">Empewo bwe bulamu</h2><p>What happens between one monitor and the next? Kampala residents carry portable sensors on school runs, market trips and walks to work to find out.</p><div class="sq-actions">${link('portable-monitors','Borrow a monitor','sq-btn')}${link('air-quality-map','Open map')}</div></div></section>`;
export function homepage(main,records,configured){
 const photos=liveSite('photos')||modules.photos.defaults;
 // Preserve editorial selections and custom sections below the permanent introduction.
 const news=configured?main.replace(/^<main[^>]*>|<\/main>$/g,'').replaceAll('<h1','<h2').replaceAll('</h1>','</h2>').replaceAll('owino-market-in-central-kampala-seen-from-abo-214760dca.jpg','owino-small.webp'):publications(records,main);
 return `<main id="main" class="square" tabindex="-1">${hero(photos.gallery)}${ourWork(records)}${feature(photos)}${news}</main>`;
}
