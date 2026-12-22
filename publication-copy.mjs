import corrections from './publication-corrections.json' with {type:'json'};
import excerpts from './archive-excerpts.json' with {type:'json'};

// Work on render copies only. Preserve original CMS records and revision history.
// Match the reviewed fragments so replacement copy from editors takes precedence.
export function publicationCopy(data) {
  const note = excerpts[data.slug];
  const summary = note && data.summary===note.original ? note.summary : data.summary;
  let bodyHtml=data.bodyHtml||'';
  const changes=Object.hasOwn(corrections,data.slug)?corrections[data.slug]:[];
  for(const [before,after] of changes) bodyHtml=bodyHtml.replace(before,()=>after);

  bodyHtml=bodyHtml
    .replace(/<p>(?:[\s\u200b]|&nbsp;|<br>)*<\/p>/gi,'')
    .replace(/>hashtag#(?=\w)/g,'>#')
    .replace(/<a href="http:\/\/(?:school\.It|hours\.It|commuters\.It|favourite\.In|exit\.Support|faltered\.In|much\.Data)" rel="noopener">( |It|Data)<\/a>/g,'$1')
    .replace(/<u> <\/u>/g,' ')
    .replace(/<u>(favourite\.|exit\.|much\.|Data)<\/u>/g,'$1')
    .replace(/(<a href="https?:\/\/[^"]+" rel="noopener">)(https?:\/\/[^<]+)(<\/a>)/g,(all,start,url,end)=>{
      if(!start.includes('"'+url+'"')||url.length<48||!URL.canParse(url))return all;
      const host=new URL(url).hostname.replace(/^www\./,'');
      if(!/^[a-z0-9.-]+$/i.test(host))return all;
      return start+(host==='ulii.org'?'Court ruling on ULII':host)+end;
    });

  // Imported Wix cards repeated controls and the page title inside the body.
  if(data.kind==='video' && data.videoUrl){
    if(bodyHtml.includes('&#123;&#123;icon:play&#125;&#125;')){
      bodyHtml=bodyHtml.replace(/^\s*<a [^>]+><img [^>]+>&#123;&#123;icon:play&#125;&#125;<\/a>([^<]+)<h3><a [^>]+>[^<]+<\/a><\/h3>\s*(<p>[\s\S]*?<\/p>)/,'$2\n<p><em>$1</em></p>');
    }
    bodyHtml=bodyHtml.replace(/<a href="([^"]+)" rel="noopener">Watch the full interview<\/a>/,
      (match,url)=>url===data.videoUrl?'':match);
  }
  if(data.kind==='report' && data.attachment){
    bodyHtml=bodyHtml.replace(/<a href="([^"]+)" rel="noopener">(?:Open the report|&#123;&#123;icon:download&#125;&#125;Download PDF \([^)]*\))<\/a>/g,
      (match,url)=>url===data.attachment?'':match);
  }
  if(data.slug==='weekly-air' && data.average==='23.0' && data.start==='2026-11-23'){
    bodyHtml=bodyHtml.replace('<p>Published 30 November 2026</p>','')
      .replace('Average PM2.5 in Kampala for 23–29 November 2026, up 26% compared with 16–22 November.', 'Kampala’s average PM2.5 concentration for 23–29 November 2026 rose 26% compared with 16–22 November.')
      .replace('<strong>23.0 µg/m³</strong>','').replace('Source: modelled Open-Meteo estimates.','');
  }
  const copy={...data,summary,bodyHtml};
  if(data.slug==='video-activism-or-career'||data.slug==='video-the-ship-is-sinking'){
    for(const field of ['summary','bodyHtml','coverAlt']){
      if(copy[field]) copy[field]=copy[field].replaceAll(/\bTrevor Moli\b/g,'Trevor Mukholi');
    }
  }
  return copy;
}
