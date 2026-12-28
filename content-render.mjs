import {listingDates} from './site-manager.mjs';
import {focusAreas,focusAreaOf,areaPage} from './focus-areas.mjs';
import {liveSite,listingSettings,sortListing} from './site-manager.mjs';
import { htmlEscape as esc, summaryRepeatsOpening } from './rich-text.mjs';
import { dateLabel } from './editions.mjs';
import { readingMinutes } from './reading-time.mjs';

const pageLink = slug => '{{page:'+slug+'}}';
export const publicationShare='<div class="publication-share" data-publication-share><details><summary aria-label="Share this publication"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.6 6.6-4.1M8.7 13.4 15.3 17.5"/></svg><span>Share</span></summary><div class="publication-share-popover" role="group" aria-label="Share publication"><button type="button" data-share-native>Share…</button><button type="button" data-copy-publication-link>Copy link</button></div></details><span role="status" aria-live="polite"></span></div>';
export function authorName(data, records) {
  const author=records.find(r=>r.id===data.authorId && r.live);
  return author ? author.live.bylineName || author.live.title : data.author || '';
}
export function contentPage(data, records=[]) {
  const title=esc(data.title),author=authorName(data,records);
  // Article summaries are listing excerpts, as on Wix, not an extra paragraph
  // inserted between the headline and byline. Render the complete body once.
  const deck=data.kind!=='article' && data.summary?.trim() && !summaryRepeatsOpening(data.summary,data.bodyHtml) ? '<p class="deck">'+esc(data.summary)+'</p>' : '';
  const metadata=[author,data.date && dateLabel(data.date)].filter(Boolean).join(' · ');

  const authorRecord=records.find(r=>r.id===data.authorId && r.live);
  const minutes=data.kind==='article'?readingMinutes(data.bodyHtml):0;
  const reading=minutes?' · <span class="reading-time" title="Estimated reading time">'+minutes+' min read'+'</span>':'';
  const views=data.kind==='article' && data.slug ? '<span hidden data-view-count="'+esc(data.slug)+'"></span>' : '';
  const byline=(authorRecord ? '<a href="'+pageLink(authorRecord.slug)+'">'+esc(author)+'</a>'+(data.date?' · '+esc(dateLabel(data.date)):'') : esc(metadata))+reading+views;
  const image=data.cover && !data.bodyHtml.includes('src="'+data.cover+'"') ? '<figure class="field-photo"><img src="'+esc(data.cover)+'" alt="'+esc(data.coverAlt||'')+'"></figure>' : '';
  const metric=data.kind==='bulletin' && data.average ? '<section class="metric"><span class="label">Weekly average PM2.5</span><strong>'+esc(data.average)+' <span class="unit">µg/m³</span></strong><p>'+esc([data.start,data.end].filter(Boolean).join(' – '))+'</p><small>'+(data.sourceUrl?'<a href="'+esc(data.sourceUrl)+'">'+esc(data.source)+'</a>':esc(data.source))+'</small></section>' : '';
  const download=data.attachment ? '<p class="report-actions"><a class="cta" href="'+esc(data.attachment)+'">Download report</a></p>' : '';
  const video=data.videoUrl ? '<p><a class="cta" href="'+esc(data.videoUrl)+'" rel="noopener">Watch video</a></p>' : '';
  const event=data.kind==='event' ? '<p class="meta">'+esc(data.eventStart)+' '+esc(data.location)+'</p>' : '';
  const info=data.kind==='project' && data.status ? '<p class="label">'+esc(data.status)+'</p>' : '';
  const profile=data.kind==='author' && data.role ? '<p class="label">'+esc(data.role)+'</p>' : '';
  const cls=data.kind==='article' ? 'wrap story-wrap' : 'inside wrap layout-'+data.kind;
  const back={article:['articles','All articles'],project:['projects','All projects'],bulletin:['bulletins','All bulletins'],report:['reports','All reports'],video:['videos','All videos'],event:['events','All events'],author:['team','Our team']}[data.kind];
  const authorsArticles=data.kind==='author' ? records.filter(r=>r.live?.kind==='article' && r.live.authorId===data.id) : [];
  const related=authorsArticles.length ? '<aside><h2>Articles by '+title+'</h2>'+authorsArticles.map(r=>'<p><a href="'+pageLink(r.slug)+'">'+esc(r.live.title)+'</a></p>').join('')+'</aside>' : '';
  const tags=data.tags?'<nav class="article-tags" aria-label="Tags">'+data.tags.split(',').map(t=>t.trim()).filter(Boolean).map(t=>'<a href="/pages/articles.html?q='+encodeURIComponent(t)+'">'+esc(liveSite('taxonomy')?.terms.find(term=>term.type==='tag'&&term.slug===t)?.name||t)+'</a>').join(' · ')+'</nav>':'';
  return {title:title+' | Public Square EA',main:'<main id="main" class="'+cls+'" tabindex="-1"><article class="'+(data.kind==='article'?'story':'managed-detail')+'">'+info+profile+'<h1>'+title+'</h1>'+deck+(metadata||views?'<p class="byline">'+byline+'</p>':'')+publicationShare+event+image+metric+'<div class="prose">'+data.bodyHtml+'</div>'+download+video+tags+(minutes>=5?publicationShare:'')+related+'</article><nav class="related"><a href="'+pageLink(back[0])+'">'+back[1]+'</a><a href="'+pageLink('library')+'">Research library</a></nav></main>'};
}
// Projects are grouped under the About page's four focus areas, in that order, by each project's Topic field.
// Each group's heading opens that area's own page, which lists only its projects (areaListing below).
const airLinks=()=>' <a href="'+pageLink('air-quality-map')+'">Air quality map</a> · <a href="'+pageLink('bulletins')+'">Air quality bulletins</a>';
const hasAir=(area,items)=>area.topics.includes('air-quality')&&items.some(r=>r.live.topic==='air-quality');
const emptyArea='<p class="group-empty">Our projects in this area will be listed here.</p>';
function projectGroups(items,cards){
  return focusAreas.map(area=>{
    const mine=cards.filter((_,i)=>focusAreaOf(items[i].live.topic)===area);
    return '<section class="project-group" id="'+area.slug+'" aria-labelledby="'+area.slug+'-title"><h2 id="'+area.slug+'-title" class="group-title"><a href="'+pageLink(areaPage(area))+'">'+esc(area.name)+'</a></h2><p class="group-intro">'+esc(area.description)+(hasAir(area,items)?airLinks():'')+'</p>'+(mine.length?mine.join(''):emptyArea)+'</section>';
  }).join('');
}
const projectCard=r=>{const d=r.live,link=pageLink(r.slug),image=d.cover?'<a class="thumb" href="'+link+'"><img src="'+esc(d.cover)+'" alt="'+esc(d.coverAlt||'')+'" loading="lazy"></a>':'';
  return '<article class="project-line"><h2><a href="'+link+'">'+esc(d.title)+'</a></h2><div><p>'+esc(d.summary)+'</p><a href="'+link+'">Read more</a></div>'+image+'</article>';};
// The Air quality page lists only the air quality projects. The top menu's "Air quality" dropdown already links
// to the map, bulletins and articles, so the page does not repeat those links.
export function airQualityListing(records){
  const config=listingSettings('project');
  const selected=records.filter(r=>r.live?.kind==='project'&&r.live.topic==='air-quality');
  const byId=new Map(selected.map(r=>[r.id,r]));
  const items=sortListing(selected.map(r=>({...r.live,...listingDates(r),id:r.id})),config.sort,'newest').map(r=>byId.get(r.id));
  return {title:'Air quality projects | Public Square EA',main:'<main id="main" class="inside wrap layout-projects" tabindex="-1"><header class="interior-intro"><h1>Air quality projects</h1><p class="deck">We measure the air Kampala breathes with residents, universities and public screens, and take the evidence to decision-makers.</p></header>'+(items.length?items.map(projectCard).join(''):emptyArea)+'</main>'};
}
// One focus area's page: its name, the About page description and only its projects, in the Our work page's order.
export function areaListing(area,records){
  const config=listingSettings('project');
  const selected=records.filter(r=>r.live?.kind==='project'&&focusAreaOf(r.live.topic)===area);
  const byId=new Map(selected.map(r=>[r.id,r]));
  const items=sortListing(selected.map(r=>({...r.live,...listingDates(r),id:r.id})),config.sort,'newest').map(r=>byId.get(r.id));
  return {title:esc(area.name)+' | Public Square EA',main:'<main id="main" class="inside wrap layout-projects" tabindex="-1"><header class="interior-intro"><h1>'+esc(area.name)+'</h1><p class="deck">'+esc(area.about||area.description)+(hasAir(area,items)?airLinks():'')+'</p></header>'+(items.length?items.map(projectCard).join(''):emptyArea)+'</main>'};
}
export function contentListing(kind, records, sourceMain='') {
  const names={project:['Our work','projects'],report:['Reports & briefs','reports'],video:['Videos','videos'],event:['Events','events'],author:['Meet our team','team'],bulletin:['Bulletins','bulletins']};
  const [defaultHeading,layout]=names[kind];
  const config=listingSettings(kind);
  const heading=config.heading?esc(config.heading):sourceMain.match(/<h1\b[^>]*>([^<]+)<\/h1>/)?.[1] || defaultHeading;
  const selected=records.filter(r=>r.live?.kind===kind && !(kind==='author' && r.live.contributorOnly));
  const ordered=sortListing(selected.map(r=>({...r.live,...listingDates(r),id:r.id})),config.sort,kind==='author'?'manual':'newest');
  const byId=new Map(selected.map(r=>[r.id,r]));
  const items=ordered.map(r=>byId.get(r.id));
  const cards=items.map(r=>{
    const d=r.live,link=pageLink(r.slug),image=d.cover?'<a class="thumb" href="'+link+'"><img src="'+esc(d.cover)+'" alt="'+esc(d.coverAlt||'')+'" loading="lazy"></a>':'';
    if(kind==='project') return projectCard(r);
    if(kind==='author'){
      const role=String(d.role||'').trim();
      const summary=String(d.summary||'').trim();
      const summaryMarkup=summary&&summary!==role?'<p>'+esc(summary)+'</p>':'';
      return '<section class="person">'+image+'<div><h2><a href="'+link+'">'+esc(d.title)+'</a></h2><p><strong>'+esc(role)+'</strong></p>'+summaryMarkup+'<a href="'+link+'">View profile</a></div></section>';
    }
    const when=d.date?dateLabel(d.date):d.eventStart||'';
    // Events lead with their date; elsewhere the date follows the summary so an older piece isn't judged by its age first.
    const meta=when?'<p class="meta">'+esc(when)+'</p>':'';
    const lead=kind==='event'?meta:'',tail=kind==='event'?'':meta;
    return '<article class="entry managed-card">'+image+'<div>'+lead+'<h2><a href="'+link+'">'+esc(d.title)+'</a></h2><p>'+esc(d.summary)+'</p>'+tail+'<a href="'+link+'">Read more</a></div></article>';
  });
  const html=kind==='project'&&items.length?projectGroups(items,cards):cards.join('');
  return '<main id="main" class="inside wrap layout-'+layout+'" tabindex="-1"><header class="interior-intro"><h1>'+heading+'</h1>'+(config.intro?'<p class="deck">'+esc(config.intro)+'</p>':'')+'</header>'+(html||'<p>'+esc(config.emptyText||'No published '+(kind==='event'?'events':kind+'s')+' yet.')+'</p>')+'</main>';
}
export function refreshHomepage(main, records) {
  const stories=records.filter(r=>r.live?.kind==='article');
  const originalLead=main.match(/class="lead[^"]*"[\s\S]*?href="\{\{page:([^}]+)\}\}"/)?.[1];
  const selectedRecord=records.find(r=>r.slug===originalLead||r.sourceKey===originalLead);
  let replacedLead=false;
  if(selectedRecord&&!selectedRecord.live){
    const fallback=[...stories].sort((a,b)=>(b.live.date||'').localeCompare(a.live.date||''))[0];
    if(fallback){main=main.replaceAll(pageLink(originalLead),pageLink(fallback.slug));replacedLead=true;}
    else main=main.replace(/<section class="lead[\s\S]*?<\/section>/,'');
  }
  main=main.replace(/(<div class="grid home-articles">)([\s\S]*?)(<\/div><\/section>)/,(_,start,cards,end)=>start+cards.replace(/<article>[\s\S]*?<\/article>/g,card=>{
    const target=card.match(/href="\{\{page:([^}]+)\}\}"/)?.[1];
    const record=records.find(r=>r.slug===target||r.sourceKey===target);
    return record&&!record.live?'':card;
  })+end);
  for (const r of stories) {
    const slug=r.sourceKey||r.slug;
    // Update selected cards by identity, retaining their placement and topic labels.
    const escaped=slug.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const re=new RegExp('(<h[123][^>]*><a href="\\{\\{page:'+escaped+'\\}\\}">)[\\s\\S]*?(</a></h[123]>)','g');
    main=main.replace(re,(_,prefix,suffix)=>prefix+esc(r.live.title)+suffix);
  }
  const selected=main.match(/class="lead[^"]*"[\s\S]*?href="\{\{page:([^}]+)\}\}"/)?.[1];
  const lead=stories.find(r=>r.slug===selected||r.sourceKey===selected);
  if(lead) {
    const d=lead.live;
    main=main.replace(/(<p class="deck">)[\s\S]*?(<\/p>)/,(_,a,b)=>a+esc(d.summary)+b)
      .replace(/<p class="meta">[\s\S]*?<\/p>/,()=>'<p class="meta">'+esc(authorName(d,records))+' · '+esc(dateLabel(d.date))+'</p>');
    if(d.cover) main=main.replace(/(<figure class="photo"><img)[^>]+>/,()=>'<figure class="photo"><img src="'+esc(d.cover)+'" alt="'+esc(d.coverAlt||'')+'" fetchpriority="high">');
    else if(replacedLead)main=main.replace(/<figure class="photo">[\s\S]*?<\/figure>/,'').replace('class="lead wrap"','class="lead wrap no-photo"');
  }
  const bulletin=records.filter(r=>r.live?.kind==='bulletin' && r.live.average).sort((a,b)=>(b.live.end||'').localeCompare(a.live.end||''))[0];
  if(bulletin) main=main.replaceAll('{{page:weekly-air}}',pageLink(bulletin.slug)).replace(/<h2 class="air-headline">[\s\S]*?<\/h2>/,()=>'<h2 class="air-headline">'+esc(bulletin.live.title)+'</h2>').replace(/<p class="air-summary">[\s\S]*?<\/p>/,()=>'<p class="air-summary">'+esc(bulletin.live.summary)+'</p>');
  return main;
}
