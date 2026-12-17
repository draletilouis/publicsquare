// The top menu's dropdowns open as wide panels: each link gets an icon and a one-line description, and a featured
// card beside the links shows the newest article, the latest won campaign, the latest air bulletin or the mission.
// Publications also lists the article categories (the thematic areas). The panels are built from whatever links the menu holds, so editors still change the menu's labels and destinations in the admin;
// descriptions and the featured cards come from live records and update with them.
import {htmlEscape as esc} from './rich-text.mjs';
import {listingDates,newestFirst} from './site-manager.mjs';
import {focusAreas,areaPage,airQualityPage} from './focus-areas.mjs';
import {authorName} from './content-render.mjs';
import {impactSlugs,topicNames} from './homepage.mjs';

const paths = {
 scales:'M12 3v18M7 21h10M4 7h16M7 7l-3 7a3 3 0 0 0 6 0ZM17 7l-3 7a3 3 0 0 0 6 0Z',
 leaf:'M20 3C20 16 18 21 7 18 2 7 12 6 20 3ZM3 22 15 10',
 book:'M4 5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2V5Zm0 15a2 2 0 0 0 2 2h14v-4M8 7h8',
 bulb:'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z',
 map:'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14',
 wind:'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8',
 calendar:'M4 6h16v14H4zM4 10h16M8 3v4m8-4v4m-8 7h2m4 0h2m-8 3h2',
 article:'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
 report:'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
 video:'M3 6h18v12H3zM10 9.5v5l4.5-2.5z',
 info:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-11v6m0-9v.01',
 people:'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6m1-9a3 3 0 1 0 0-6m2 15c0-2.6-1.3-4.8-3.3-5.6',
 building:'M3 21h18M5 21V7l7-4 7 4v14M9 10h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1',
 megaphone:'M3 10v4h3l7 5V5L6 10H3Zm14-1a4 4 0 0 1 0 6',
 mic:'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3',
 quote:'M7 7h4v4c0 3-1.5 5-4 6m6-10h4v4c0 3-1.5 5-4 6',
 mail:'M3 6h18v12H3ZM3 7l9 6 9-6',
 arrow:'M5 12h14m-6-6 6 6-6 6'
};
const symbol = name => `<svg class="mega-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.arrow}"/></svg>`;
const day = value => new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));

// Icon and description for each destination the dropdowns may link to. Descriptions carry no counts.
function destinations(){
 const map=new Map();
 for(const area of focusAreas)map.set('/'+areaPage(area),{icon:area.icon,text:area.short});
 map.set('/air-quality-map',{icon:'map',text:'Readings from community monitors across Kampala'});
 map.set('/'+airQualityPage,{icon:'wind',text:'Projects measuring Kampala’s air'});
 map.set('/air-archive',{icon:'calendar',text:'What changed in the city’s air each week'});
 map.set('/articles',{icon:'article',text:'Analysis and commentary from our writers'});
 map.set('/reports',{icon:'report',text:'Research reports and policy briefs'});
 map.set('/videos',{icon:'video',text:'Talks, interviews and The Sunday Chat'});
 map.set('/about',{icon:'info',text:'Who we are and the areas we work in'});
 map.set('/team',{icon:'people',text:'The researchers, writers and organisers behind our work'});
 map.set('/contact',{icon:'mail',text:'Send us a message or find our contact details'});
 return map;
}

function airFeature(records){
 const latest=records.filter(r=>r.live?.kind==='bulletin'&&r.live.average).sort((a,b)=>newestFirst(listingDates(a),listingDates(b)))[0];
 if(!latest)return '';
 const d=latest.live,period=String(d.summary||'').replace(/^Reporting period:\s*/i,'')||day(d.date);
 return `<aside class="mega-feature"><small>Latest air bulletin · ${esc(period)}</small><p class="mega-figure">${esc(d.average)} <span>µg/m³ PM2.5</span></p><p>${esc(d.title)}</p><a href="/${esc(latest.slug)}">Read the bulletin <span aria-hidden="true">→</span></a></aside>`;
}

function workFeature(records){
 const won=records.filter(r=>r.live?.kind==='project'&&/won/i.test(r.live.status||'')).sort((a,b)=>newestFirst(listingDates(a),listingDates(b)))[0];
 if(!won)return '';
 const d=won.live,summary=String(d.summary||''),short=summary.length>130?summary.slice(0,130).replace(/\s+\S*$/,'')+'…':summary;
 return `<aside class="mega-feature"><small>${esc(d.status)}</small><p class="mega-title">${esc(d.title)}</p>${short?`<p>${esc(short)}</p>`:''}<a href="/${esc(won.slug)}">See the campaign <span aria-hidden="true">→</span></a></aside>`;
}

function articleFeature(records){
 // Statements about the won campaigns are left out, as on the homepage: the Our work card already features them.
 const latest=records.filter(r=>r.live?.kind==='article'&&listingDates(r).date&&!impactSlugs.includes(r.slug)).sort((a,b)=>newestFirst(listingDates(a),listingDates(b)))[0];
 if(!latest)return '';
 const d=latest.live,by=authorName(d,records);
 return `<aside class="mega-feature"><small>Latest article</small><p class="mega-title">${esc(d.title)}</p><p>${by?esc(by)+' · ':''}${day(listingDates(latest).date)}</p><a href="/${esc(latest.slug)}">Read the article <span aria-hidden="true">→</span></a></aside>`;
}

const aboutFeature=()=>'<aside class="mega-feature"><small>Ideas · Organizing · People</small><p>A non-partisan East African think tank bringing people together to debate ideas, shape public decisions and hold power accountable.</p><a href="/contact">Get in touch <span aria-hidden="true">→</span></a></aside>';

// Icons for the default article categories; a category added in the admin gets the article icon.
const topicIcons={'public-accountability':'scales','economic-social-cultural-rights':'people','corporate-accountability':'building','climate-environment':'leaf','political-civil-rights':'megaphone','air-quality':'wind','sunday-chat':'mic',editorial:'quote'};

// Publications: the thematic areas (article categories, named as in Site → Categories), then the menu's own links
// as formats. A category with no articles yet, such as The Sunday Chat while it is only a
// video, opens a library search for its name instead of an empty list.
function publicationsPanel(links,records){
 const articles=records.filter(r=>r.live?.kind==='article');
 const areas=[...topicNames()].map(([slug,name])=>{
   const n=articles.filter(r=>r.live.topic===slug).length;
   const href=n?'/articles?topic='+encodeURIComponent(slug):'/library?q='+encodeURIComponent(name.replace(/^The\s+/i,''));
   return `<a href="${href}">${symbol(topicIcons[slug]||'article')}<span><strong>${esc(name)}</strong></span></a>`;
 }).join('');
 const formats=links.replace(/<a([^>]*?)href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g,(_,before,href,after,text)=>`<a${before}href="${href}"${after}>${text}</a>`);
 return `<details class="group mega mega-pubs"><summary>Publications</summary><div class="submenu mega-panel"><div class="mega-links"><p class="mega-heading">Thematic areas</p><div class="mega-topics">${areas}</div><p class="mega-heading">Formats</p><div class="mega-formats" role="group" aria-label="Publication formats">${formats}</div></div>${articleFeature(records)}</div></details>`;
}

export function widenMenus(html,records){
 const info=destinations();
 const features={'Publications':()=>articleFeature(records),'Our work':()=>workFeature(records),'Air quality':()=>airFeature(records),'About':aboutFeature};
 return html.replace(/<details class="group"><summary>(Publications|Our work|Air quality|About)<\/summary><div class="submenu">([\s\S]*?)<\/div><\/details>/g,(_,label,links)=>{
   if(label==='Publications')return publicationsPanel(links,records);
   const items=links.replace(/<a([^>]*?)href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g,(link,before,href,after,text)=>{
     const d=info.get(href.split(/[?#]/)[0]);
     return `<a${before}href="${href}"${after}>${symbol(d?.icon)}<span><strong>${text}</strong>${d?`<small>${esc(d.text)}</small>`:''}</span></a>`;
   });
   return `<details class="group mega"><summary>${label}</summary><div class="submenu mega-panel"><div class="mega-links">${items}</div>${features[label]()}</div></details>`;
 });
}
