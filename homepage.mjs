import {listingDates,newestFirst} from './site-manager.mjs';
import {htmlEscape as esc} from './rich-text.mjs';
import {authorName} from './content-render.mjs';

const date = value => new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value));
const link = (path,title,style='jump') => `<a class="${style}" href="/${path}">${title} <span aria-hidden="true">→</span></a>`;
import {liveSite,modules} from './site-manager.mjs';
import {topics} from './article-topics.mjs';

const kindLabels={report:'Report',bulletin:'Bulletin',video:'Video'};
// Publications already featured under "Our achievements" are not repeated further down the page.
// The won campaigns already lead the page under "Our achievements", so the Projects section shows other work.
const achievementProjects=['utlheist','justice-for-pensioners'];
const impactSlugs=['public-square-ea-statement-closing-the-utlheist-campaign','justiceforpensioners-concludes-in-success-for-more-than-1-600-pensioners'];

const paths = [
 'M3 9l9-6 9 6H3Zm2 3v6m5-6v6m4-6v6m5-6v6M2 21h20',
 'M20 3C20 16 18 21 7 18 2 7 12 6 20 3ZM3 22 15 10',
 'M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1ZM12 6v14',
 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4'
];
const symbol = i => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[i]}"/></svg>`;

// The four focus areas keep their original descriptions. Each opens the articles filed under its closest topic,
// so an area leads to all of its writing rather than to one hand-picked article.
const areas=[
 ['Public accountability','How do public officials spend our money?','public-accountability'],
 ['Climate justice','What are we breathing on our daily journeys?','air-quality'],
 ['Civic education','How can more people shape public decisions?','political-civil-rights'],
 ['Entrepreneurship','Who benefits from state investment?','corporate-accountability']
];
function ourWork(){
 return `<section class="sq-section wrap"><div class="sq-row"><h2>Our work</h2></div><div class="sq-areas">${areas.map(([title,body,topic],i)=>`<a href="/articles?topic=${topic}">${symbol(i)}<h3>${title} <span aria-hidden="true">↗</span></h3><p>${body}</p></a>`).join('')}</div></section>`;
}

function topicNames(){
 const names=new Map(topics);
 const terms=(liveSite('taxonomy')?.terms||[]).filter(t=>t.type==='category');
 if(terms.length){names.clear();for(const t of terms)names.set(t.slug,t.name);}
 return names;
}

// Projects are ongoing work in the field: shown with photographs and no dates, because they are not read once and finished.
function projects(records){
 const items=records.filter(r=>r.live?.kind==='project' && !achievementProjects.includes(r.slug))
   .sort((a,b)=>newestFirst(listingDates(a),listingDates(b))).slice(0,3);
 if(!items.length)return '';
 const cards=items.map(({slug,live:d})=>{
   const image=d.cover?`<img loading="lazy" src="${esc(d.cover)}" alt="${esc(d.coverAlt && d.coverAlt!==d.title ? d.coverAlt : '')}">`:'';
   return `<article><a class="sq-project" href="/${esc(slug)}">${image}<h3>${esc(d.title)}</h3></a>${d.summary?`<p>${esc(d.summary)}</p>`:''}</article>`;
 });
 return `<section class="sq-section wrap"><div class="sq-row"><h2>Projects</h2>${link('projects','All projects')}</div><p class="sq-lede">Long-running work on the ground: research partnerships, campaigns and community programmes you can join or follow.</p><div class="sq-grid">${cards.join('')}</div></section>`;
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
const impact=`<section class="sq-section wrap"><div class="sq-row"><h2>Our achievements</h2>${link('articles','All articles')}</div><div class="sq-grid two">
 <article><small>Campaign won</small><h3>Uganda Telecom transaction</h3><p>Public Square closed #UTLHeist following a directive to terminate the transaction with Rowad Capital.</p><p class="sq-date"><time datetime="2026-12-12">12 Dec 2026</time></p>${link('utlheist','See the campaign')}</article>
 <article><small>Campaign won</small><h3>Justice for pensioners</h3><p>The Court of Appeal dismissed a bid for 20% of awards due to more than 1,600 former employees.</p><p class="sq-date"><time datetime="2026-12-05">5 Dec 2026</time></p>${link('justice-for-pensioners','See the campaign')}</article></div></section>`;

export function homepage(main,records,configured){
 const photos=liveSite('photos')||modules.photos.defaults;
 // Preserve editorial selections and custom sections below the permanent introduction.
 const news=configured?main.replace(/^<main[^>]*>|<\/main>$/g,'').replaceAll('<h1','<h2').replaceAll('</h1>','</h2>').replaceAll('owino-market-in-central-kampala-seen-from-abo-214760dca.jpg','owino-small.webp'):publications(records,main);
 return `<main id="main" class="square" tabindex="-1">${hero(photos.gallery)}${ourWork()}${impact}${projects(records)}${feature(photos)}${news}</main>`;
}
