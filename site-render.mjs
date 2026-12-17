import {listingDates,newestFirst} from './site-manager.mjs';
import {htmlEscape as esc,plainText} from './rich-text.mjs';
import {publicOrigin} from './http-utils.mjs';
import {liveSite,defaultSocials} from './site-manager.mjs';
import {parseFragment} from 'parse5';
import {cleanPublicUrl} from './public-urls.mjs';
import {searchPolicy} from './search-index.mjs';

// Use source locations so label edits preserve the existing homepage structure.
export function homepageLabels(html,config=liveSite('home')){
 if(!config)return html;
 const edits=[];
 function visit(node,section=''){
  const attrs=Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]));
  const classes=(attrs.class||'').split(/\s+/);
  if(node.tagName==='section')section=classes.includes('lead')?'lead':classes.includes('more')?'stories':classes.includes('project')?'bulletin':classes.includes('managed-partners')?'partners':'';
  let key='';
  if(section==='lead')key=node.tagName==='p'&&classes.includes('deck')?'leadSnippet':classes.includes('label')?'leadEyebrow':node.tagName==='figcaption'?'leadCaption':node.tagName==='a'&&classes.includes('cta')?'leadButton':'';
  if(section==='stories')key=node.tagName==='h2'?'storiesHeading':node.tagName==='a'&&/(?:page:articles|\/articles\.html)/.test(attrs.href||'')?'storiesButton':'';
  if(section==='bulletin')key=classes.includes('label')?'bulletinEyebrow':node.tagName==='figcaption'?'bulletinCaption':node.tagName==='a'&&/(?:page:air-quality-map|\/air-quality-map\.html)/.test(attrs.href||'')?'mapButton':node.tagName==='a'&&node.parentNode?.attrs?.some(a=>a.name==='class'&&a.value==='actions')?'bulletinButton':'';
  if(section==='partners'&&node.tagName==='h2')key='partnersHeading';
  const loc=node.sourceCodeLocation;
  if(key&&config[key]&&loc?.startTag&&loc.endTag)edits.push({start:loc.startTag.endOffset,end:loc.endTag.startOffset,text:esc(config[key])});
  for(const child of node.childNodes||[])visit(child,section);
 }
 visit(parseFragment(html,{sourceCodeLocationInfo:true}));
 for(const e of edits.sort((a,b)=>b.start-a.start))html=html.slice(0,e.start)+e.text+html.slice(e.end);
 if(config.intro)html=html.replace(/(<main\b[^>]*>)/,match=>match+'<div class="wrap"><p class="deck">'+esc(config.intro).replaceAll('\n','<br>')+'</p></div>');
 return html;
}
const href=r=>'/pages/'+r.slug+'.html';
const photo=(src,alt='')=>src?'<img src="'+esc(src)+'" alt="'+esc(alt)+'" loading="lazy">':'';
export function partnerMarkup(value=liveSite('people')){return '<section class="wrap managed-partners"><h2>Our partners</h2><div class="grid">'+(value?.partners||[]).map(p=>'<article>'+photo(p.image,p.alt)+'<h3>'+esc(p.name)+'</h3><p>'+esc(p.text)+'</p>'+(p.url?'<a href="'+esc(p.url)+'">Visit website</a>':'')+'</article>').join('')+'</div></section>';}
function cards(items,caption=''){return '<div class="grid">'+items.map(r=>'<article>'+(caption?'<figure>'+photo(r.live.cover,r.live.coverAlt)+'<figcaption>'+esc(caption)+'</figcaption></figure>':photo(r.live.cover,r.live.coverAlt))+'<h3><a href="'+href(r)+'">'+esc(r.live.title)+'</a></h3><p>'+esc(r.live.summary)+'</p></article>').join('')+'</div>';}
export function blockMarkup(blocks,records){return (blocks||[]).filter(b=>!b.hidden).map(b=>{const title=b.title?'<h2>'+esc(b.title)+'</h2>':'';const text='<p>'+esc(b.text).replaceAll('\n','<br>')+'</p>';let body='';switch(b.type){case 'heading':body=title;break;case 'image':body=title+'<figure>'+photo(b.image,b.alt)+'<figcaption>'+esc(b.text)+'</figcaption></figure>';break;case 'gallery':body=title+'<div class="grid">'+(b.images||[]).map(i=>photo(i.image,i.alt)).join('')+'</div>';break;case 'cards':case 'related':body=title+cards((b.items||[]).map(i=>records.find(r=>r.id===i.contentId&&r.live)).filter(Boolean));break;case 'quote':body=title+'<blockquote>'+text+'</blockquote>';break;case 'statistic':body=title+'<p class="managed-stat">'+esc(b.text)+'</p>';break;case 'cta':case 'download':case 'video':body=title+text+(b.url?'<a class="cta" href="'+esc(b.url)+'">'+esc(b.type==='download'?'Download':b.type==='video'?'Watch video':b.title||'Read more')+'</a>':'');break;default:body=title+text;}return '<section class="managed-block">'+body+'</section>';}).join('');}
export function managedHomepage(records,config=liveSite('home')){if(!config?.enabled)return null;const articles=records.filter(r=>r.live?.kind==='article').sort((a,b)=>newestFirst(listingDates(a),listingDates(b)));const select=id=>records.find(r=>r.id===id&&r.live);const lead=config.latest?articles[0]:select(config.lead);const parts=(config.sections||[]).filter(s=>!s.hidden).map(s=>{if(s.type==='lead'&&lead){const d=lead.live;return '<section class="lead wrap"><div><div class="label">'+esc(config.leadEyebrow||'')+'</div><h1><a href="'+href(lead)+'">'+esc(d.title)+'</a></h1><p class="deck">'+esc(d.summary)+'</p><a class="cta" href="'+href(lead)+'">Read more</a></div><figure class="photo">'+photo(config.leadImage||d.cover,config.leadAlt||d.coverAlt)+'<figcaption>'+esc(config.leadCaption||'')+'</figcaption></figure></section>';}if(s.type==='stories')return '<section class="more wrap"><h2>More from Public Square</h2><a href="/pages/articles.html">'+esc(config.storiesButton||'All articles')+'</a>'+cards((config.stories||[]).map(i=>select(i.contentId)).filter(Boolean))+'</section>';if(s.type==='partners')return partnerMarkup();const r=select(s.type==='bulletin'?config.bulletin:config.project);return r?'<section class="project"><div class="wrap"><div class="label">'+esc(s.type==='bulletin'?config.bulletinEyebrow||'':'')+'</div><h2>'+esc(r.live.title)+'</h2>'+cards([r],s.type==='bulletin'?config.bulletinCaption:'')+(s.type==='bulletin'?'<div class="actions"><a href="'+href(r)+'">'+esc(config.bulletinButton||'Read the weekly bulletin')+'</a><a href="/pages/air-quality-map.html">'+esc(config.mapButton||'Open the air quality map')+'</a></div>':'')+'</div></section>':'';});return '<main id="main" class="layout-index" tabindex="-1">'+parts.join('')+'</main>';}
function footer(site){
 const name=esc(site?.name||'Public Square EA');
 const tagline=esc(site?.description||'Ideas, Organizing, People');
 const address=esc(site?.address||'Kampala, Uganda');
 const email=esc(site?.email||'info@publicsquareea.org');
 const socials=(site?.socials??defaultSocials).map(item=>`<a href="${esc(item.url)}">${esc(item.label)}</a>`).join('');
 const copyright=site?.copyright?esc(site.copyright):'© '+new Date().getFullYear()+' '+name;
 return `<footer><div class="wrap footer-links">
 <div><strong>${name}</strong><p>${tagline}</p><p>${address}</p><a href="mailto:${email}">${email}</a>${site?.phone?'<p>'+esc(site.phone)+'</p>':''}</div>
 <div><h2>Explore</h2><a href="/library">Publications</a><a href="/projects">Our work</a><a href="/air-quality-map">Air quality map</a><a href="/about">About us</a></div>
 <div data-editorial-links><h2>Get involved</h2><a href="/contact">Contact the team</a><a href="/portable-monitors">Borrow a monitor</a><a href="mailto:${email}?subject=Supporting%20Public%20Square">Support our work</a><a href="mailto:${email}?subject=Partnership%20enquiry">Partner with us</a></div>
 </div><div class="wrap footer-bottom"><small>${copyright}</small><div>${socials}</div></div></footer>`;
}

export function applySiteHtml(html,path,records){
 const site=liveSite('site');if(site){const nav=[];const groups=new Set();for(const item of site.menu||[]){if(item.group){if(groups.has(item.group))continue;groups.add(item.group);nav.push('<details class="group"><summary>'+esc(item.group)+'</summary><div class="submenu">'+site.menu.filter(i=>i.group===item.group).map(i=>'<a href="'+esc(i.url)+'">'+esc(i.label)+'</a>').join('')+'</div></details>');}else nav.push('<a href="'+esc(item.url)+'">'+esc(item.label)+'</a>');}html=html.replace(/<nav aria-label="(?:Primary|Mobile)">[\s\S]*?<\/nav>/g,match=>'<nav aria-label="'+(match.includes('Primary')?'Primary':'Mobile')+'">'+nav.join('')+'</nav>').replace(/<img class="logo"[^>]*>/,'<img class="logo" src="'+esc(site.logo)+'" alt="'+esc(site.name)+' homepage">');}
 html=html.replace(/<footer>[\s\S]*?<\/footer>/,()=>footer(site));
 if(site?.email)html=html.replace(/(<a\b[^>]*\bhref=")mailto:info@publicsquareea\.org([^"\s]*)("[^>]*>)([\s\S]*?)(<\/a>)/gi,(_,start,suffix,end,label,close)=>start+'mailto:'+esc(encodeURIComponent(site.email).replace('%40','@'))+suffix+end+(label.trim()==='info@publicsquareea.org'?esc(site.email):label)+close);
 if(site?.name)html=html.replace(/<title>([\s\S]*?)<\/title>/,(_,title)=>'<title>'+title.replace(/Public Square EA/g,()=>esc(site.name))+'</title>');
 const taxonomy=liveSite('taxonomy');const item=records.find(r=>r.live&&'/'+r.slug===cleanPublicUrl(path));const related=(taxonomy?.relations||[]).filter(r=>r.source===item?.id).map(r=>records.find(i=>i.id===r.target&&i.live)).filter(Boolean);if(related.length)html=html.replace('</main>','<section class="wrap managed-related"><h2>Related publications</h2>'+cards(related)+'</section></main>');
 const seo=liveSite('seo')||{};
 const url=cleanPublicUrl(path);
 const page=seo.pages?.find(p=>cleanPublicUrl(p.path)===url)||{};
 const title=page.title||plainText(html.match(/<title>([\s\S]*?)<\/title>/)?.[1]);
 const name=site?.name||'Public Square EA';
 const defaults={
  '/about':'Explore Public Square EA’s work on public accountability, climate justice, civic education and entrepreneurship across East Africa.',
  '/videos':'Watch Public Square EA interviews and discussions on political participation in Uganda, the business of protest and the role of Parliament.',
  '/bulletins':'Catch up on Morning Square news briefings and weekly reports tracking changes in Kampala’s air quality and fine particle pollution.',
  '/morning-archive':'Browse past editions of Morning Square for brief accounts of the events, public statements and political debates making news in Uganda.',
  '/library':'Search Public Square EA’s research library and filter results by format to find articles, reports, guides, data tools, videos and bulletins.',
  '/the-cost-of-looking-away-how-tolerance-and-the-erosion-of-punishment-are-undoing-uganda-1':'Draleti Louis draws on childhood lessons about honesty to ask why Ugandans tolerate wrongdoing and what that tolerance costs society.',
  '/the-cost-of-looking-away-how-tolerance-and-the-erosion-of-punishment-are-undoing-uganda-2':'In The Cost of Looking Away, Draleti Louis examines how a lack of consequences for misconduct erodes accountability in Uganda.',
  '/':name+' is a non-partisan East African think tank working on public accountability, climate justice, civic education and entrepreneurship.',
  '/contact':'Contact '+name+' with questions, media enquiries or proposals for collaboration in East Africa.',
  '/articles':'Read analysis and commentary from '+name+' on governance, public policy, civic life and clean air in East Africa.',
  '/reports':'Explore research reports and policy briefs from '+name+' on issues affecting East African communities.',
  '/team':'Meet the people behind the research, advocacy and community projects at '+name+'.',
  '/projects':'Explore the projects '+name+' runs with communities in East Africa, from air quality monitoring to civic education.'
 };
 const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||'';
 const opening=()=>Array.from(main.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi),m=>plainText(m[1])).find(p=>p.length>=65);
 const summary=defaults[url]||item?.live?.summary||opening()||title+' — Research and perspectives from East Africa.';
 const description=page.description||seo.description||(summary.length>165?summary.slice(0,162).replace(/\s+\S*$/,'')+'…':summary);
 const rawImage=page.image||seo.image||item?.live?.cover||site?.logo||'/assets/images/public-square-logo.webp';
 const image=publicOrigin?new URL(rawImage,publicOrigin).href:rawImage;
 const policy=searchPolicy(url,page),preferred=policy.canonical||url;
 const canonical=cleanPublicUrl(preferred.startsWith('/')?(publicOrigin?publicOrigin+preferred:(policy.canonical?preferred:'')):preferred,publicOrigin);
 const meta=(key,value,property=false)=>value?'<meta '+(property?'property':'name')+'="'+key+'" content="'+esc(value)+'">':'';
 let tags=meta('description',description)+meta('og:description',description,true)+meta('og:image',image,true)
  +meta('og:title',title,true)+meta('og:url',canonical,true)+meta('og:site_name',name,true)
  +meta('og:type',item?.live?.kind==='article'?'article':'website',true)
  +meta('twitter:card',item?.live?.cover||page.image?'summary_large_image':'summary');
 if(canonical)tags+='<link rel="canonical" href="'+esc(canonical)+'">';
 if(page.noindex)tags+=meta('robots','noindex, nofollow');
 else if(policy.noindex)tags+=meta('robots','noindex, follow');
 if(url==='/'&&publicOrigin){
  const home=publicOrigin+'/';
  const publisher={'@type':'Organization','@id':home+'#organization',name,url:home};
  const website={'@type':'WebSite',name,url:home,publisher:{'@id':publisher['@id']}};
  const data=JSON.stringify({'@context':'https://schema.org','@graph':[publisher,website]}).replace(/</g,'\\u003c');
  tags+='<script type="application/ld+json">'+data+'</script>';
 }
 html=html.replace('</head>',()=>tags+'</head>');
 if(page.title)html=html.replace(/<title>[\s\S]*?<\/title>/,()=>'<title>'+esc(page.title)+'</title>');
 return html;
}
