const escaped = {"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;", "{":"&#123;", "}":"&#125;"};
export const esc = value => String(value ?? "").replace(/[&<>"'{}]/g, ch=>escaped[ch]);
export const keyOf = record => record.live.type + "-" + record.id;
export function dateLabel(value) {
  return value ? new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(value+"T00:00:00Z")) : "";
}
function period(d) { return [dateLabel(d.start),dateLabel(d.end)].filter(Boolean).join(" – "); }
function source(d) {
  return d.url ? '<a href="'+esc(d.url)+'">'+esc(d.source || "Source")+'</a>' : esc(d.source);
}
function link(r) { return "{{page:"+keyOf(r)+"}}"; }
export function editionPage(d) {
  const air=d.type==="bulletin", title=esc(d.title || "Untitled draft");
  const sections=d.body.split(/\r?\n\s*\n/).filter(Boolean).map(p=>"<p>"+esc(p).replace(/\r?\n/g,"<br>")+"</p>").join("");
  const metric=air?'<section class="metric"><span class="label">Weekly average PM2.5</span><strong>'+esc(d.average || "—")+' <small class="unit">µg/m³</small></strong><p>'+esc(period(d))+'</p><small>Data source: '+(source(d)||"—")+'</small><a href="{{page:air-data-guide}}">How to read these figures</a></section>':"";
  const byline=[esc(d.author),dateLabel(d.date)].filter(Boolean).join(", ");
  return {title:title+" | Public Square EA", main:'<main id="main" class="wrap story-wrap" tabindex="-1"><article class="story"><p class="eyebrow edition-type">'+(air?"Kampala air quality bulletin":"Articles &amp; analysis")+'</p><h1>'+title+'</h1><p class="deck edition-deck">'+esc(d.summary)+'</p><p class="byline">'+byline+'</p>'+metric+'<div class="prose">'+sections+'</div>'+(!air&&(d.source||d.url)?'<p class="reader-note">Source: '+source(d)+'</p>':'')+'</article><nav class="related"><a href="{{page:'+(air?'air-archive':'articles')+'}}">'+(air?'Weekly bulletin archive':'Articles and analysis')+'</a><a href="{{page:library}}">Research library</a></nav></main>'};
}
export function libraryEntry(r) {
 const d=r.live;
 return {key:keyOf(r),kind:d.type==="article"?"Article":"Bulletin",title:d.title,byline:[d.author,dateLabel(d.date)].join(", "),excerpt:d.summary};
}
function articleCard(r,feed) {
 const d=r.live, a='<a href="'+link(r)+'">'+esc(d.title)+'</a>';
 return feed?'<article class="feed-item"><div class="feed-copy"><small>'+esc(d.author)+', '+dateLabel(d.date)+'</small><h2>'+a+'</h2><p>'+esc(d.summary)+'</p></div></article>':'<article><p class="eyebrow">Latest analysis</p><h3>'+a+'</h3><p class="meta">'+esc(d.author)+', '+dateLabel(d.date)+'</p></article>';
}
export function populate(file, main, published) {
 const articles=published.filter(r=>r.live.type==="article");
 const bulletins=published.filter(r=>r.live.type==="bulletin").sort((a,b)=>b.live.end.localeCompare(a.live.end));
 const newest=bulletins[0], current=newest && newest.live.end >= "2026-11-29";
 if (file==="articles.html") return main.replace('<div class="pub-feed">',()=>'<div class="pub-feed">'+articles.map(r=>articleCard(r,true)).join(""));
 if (file==="air-archive.html") return main.replace('<article class="entry">',()=>bulletins.map(r=>'<article class="entry"><small>'+esc(period(r.live))+'</small><h2><a href="'+link(r)+'">'+esc(r.live.title)+'</a></h2><p>'+esc(r.live.summary)+'</p></article>').join("")+'<article class="entry">');
 if (file==="bulletins.html" && current) return main.replace(/(<div class="bulletin-cards">\s*)<article>[\s\S]*?<\/article>/,(_,prefix)=>prefix+'<article><h2><a href="'+link(newest)+'">Kampala Air Quality Bulletin</a></h2><small>'+period(newest.live)+'</small><h3>'+esc(newest.live.title)+'</h3><p>'+esc(newest.live.summary)+'</p><a href="'+link(newest)+'">Read the bulletin</a></article>');
 if (file==="index.html") {
   if(articles.length) main=main.replace(/(<section class="dispatch"[\s\S]*?<\/div>\s*)<article>[\s\S]*?<\/article>/,(_,prefix)=>prefix+articleCard(articles[0],false));
   if(current) {
     const d=newest.live;
     main=main.replaceAll("{{page:weekly-air}}",link(newest)).replace(/<h2>What was in Kampala’s air\?<\/h2><p class="air-summary">[\s\S]*?<\/p>/,()=>'<h2>'+esc(d.title)+'</h2><p class="air-summary">'+esc(d.summary)+'</p>').replace(/<p class="reading-value">[\s\S]*?<\/small>/,()=>'<p class="reading-value">'+esc(d.average)+' <span>µg/m³</span></p><p>'+period(d)+', Kampala</p><small>'+source(d)+'</small>');
   }
 }
 return main;
}

