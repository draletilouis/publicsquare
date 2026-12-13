import {htmlEscape as esc} from './rich-text.mjs';
import {authorName} from './content-render.mjs';

const date = value => new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value));
const link = (path,title,style='jump') => `<a class="${style}" href="/${path}">${title} <span aria-hidden="true">→</span></a>`;
const image = (file,alt) => `<img loading="lazy" src="/assets/images/${file}.webp" alt="${alt}">`;
const paths = [
 'M3 8h11a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h10a3 3 0 1 1-3 3',
 'M3 9l9-6 9 6H3Zm2 3v6m5-6v6m4-6v6m5-6v6M2 21h20',
 'M20 3C20 16 18 21 7 18 2 7 12 6 20 3ZM3 22 15 10',
 'M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1ZM12 6v14',
 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4'
];
const symbol = i => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[i]}"/></svg>`;

export function airRows(records){
 return records.filter(r=>r.live?.kind==='bulletin' && r.live.average!=='' && r.live.average!=null && Number.isFinite(+r.live.average) && r.live.start && r.live.end)
  .sort((a,b)=>b.live.end.localeCompare(a.live.end)).map(({slug,live:d})=>({...d,slug}));
}
const period = d => new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).formatRange(new Date(d.start),new Date(d.end));
function airPanel(d){
 if(!d)return link('bulletins','Read our bulletins');
 return `<section class="sq-air"><div class="wrap">${symbol(0)}<div><strong>Kampala air quality</strong><small>${period(d)}</small></div>
 <div class="air-number">${Number(d.average).toFixed(1)} <b>µg/m³</b></div>
 <div><strong>Weekly PM2.5 average</strong><small>${esc(d.source||'Source unavailable')}</small></div>
 ${link(esc(d.slug),'Read the bulletin')}</div></section>`;
}

const areas=[
 ['Public accountability','How do public officials spend our money?','why-official-vehicles-are-for-official-work'],
 ['Climate justice','What are we breathing on our daily journeys?','air-is-life'],
 ['Civic education','How can more people shape public decisions?','art-and-activism'],
 ['Entrepreneurship','Who benefits from state investment?','dei-biopharma-atiak-sugar-and-inspire-africa-how-state-investment-could-work']
];
function programmes(){
 return `<section class="sq-section wrap"><div class="sq-row"><h2>Our work</h2>${link('projects','All projects')}</div><div class="sq-areas">${areas.map(([title,body,url],i)=>`<a href="/${url}">${symbol(i+1)}<h3>${title} <span>↗</span></h3><p>${body}</p></a>`).join('')}</div></section>`;
}

function latest(records,main){
 const selected=main.match(/class="lead[^"]*"[\s\S]*?href="\{\{page:([^}]+)\}\}"/)?.[1];
 const lead=selected && records.find(r=>r.live && (r.sourceKey===selected||r.slug===selected));
 const publications=records.filter(r=>r.live?.date && ['article','report','bulletin','video'].includes(r.live.kind)).sort((a,b)=>b.live.date.localeCompare(a.live.date)).slice(0,3);
 return `<section class="sq-section wrap"><div class="sq-row"><h2>Latest publications</h2>${link('library','All publications')}</div><div class="sq-grid">${publications.map(({slug,live:d})=>`<article><small>${date(d.date)}</small><h3><a href="/${esc(slug)}">${esc(d.title)}</a></h3><p>${esc(authorName(d,records))}</p></article>`).join('')}</div>${lead && !publications.includes(lead)?`<p class="sq-pick">Editor selection · <a href="/${esc(lead.slug)}">${esc(lead.live.title)}</a></p>`:''}</section>`;
}

const mission='Public Square EA is a non-partisan think tank and civil society organisation based in Kampala. We help East Africans scrutinise public spending and measure the air they breathe.';

const hero = `<section class="sq-hero"><div class="wrap">
 <div class="sq-intro"><div class="sq-kicker">Independent think tank · East Africa</div>
 <h1>Ideas.<br>Organizing.<br><em>People.</em></h1>
 <p>${mission}</p>
 <div class="sq-actions">${link('projects','Explore our work','sq-btn')}${link('about','About us')}</div></div>
 <figure class="sq-gallery"><img src="/assets/images/students.webp" alt="Participants in the Track the Air run in Kampala" fetchpriority="high">
 <figcaption><span aria-live="polite">Track the Air, Kampala</span><div hidden><button type="button" aria-label="Previous photograph">←</button><button type="button" aria-label="Next photograph">→</button></div></figcaption></figure>
 </div></section>`;
const involvement=`<section class="sq-end"><div class="wrap"><div><h2>Join the work</h2><p>Measure air quality, organise on campus or support our research.</p></div>${link('contact','Get involved','sq-btn')}</div></section>`;
const feature=`<section class="sq-feature wrap">${image('research','Participants in the AirTrack field project')}<div><div class="sq-kicker">Air is Life</div><h2 lang="lg">Empewo bwe bulamu</h2><p>What happens between one monitor and the next? Kampala residents carry portable sensors on school runs, market trips and walks to work to find out.</p><div class="sq-actions">${link('portable-monitors','Borrow a monitor','sq-btn')}${link('air-quality-map','Open map')}</div></div></section>`;
const impact=`<section class="sq-section wrap"><div class="sq-row"><h2>What changed?</h2>${link('articles','All articles')}</div><div class="sq-grid two">
 <article><small>12 Dec 2026 · Closed</small><h3>Uganda Telecom transaction</h3><p>Public Square closed #UTLHeist following a directive to terminate the transaction with Rowad Capital.</p>${link('public-square-ea-statement-closing-the-utlheist-campaign','Follow the decision')}</article>
 <article><small>5 Dec 2026 · Closed</small><h3>Justice for pensioners</h3><p>The Court of Appeal dismissed a bid for 20% of awards due to more than 1,600 former employees.</p>${link('justiceforpensioners-concludes-in-success-for-more-than-1-600-pensioners','Read the case')}</article></div></section>`;

export function homepage(main,records,configured){
 // Preserve editorial selections and custom sections below the permanent introduction.
 const news=configured?main.replace(/^<main[^>]*>|<\/main>$/g,'').replaceAll('<h1','<h2').replaceAll('</h1>','</h2>').replaceAll('owino-market-in-central-kampala-seen-from-abo-214760dca.jpg','owino-small.webp'):latest(records,main);
 return `<main id="main" class="square" tabindex="-1">${hero}${airPanel(airRows(records)[0])}${programmes()}${impact}${feature}${news}${involvement}</main>`;
}
