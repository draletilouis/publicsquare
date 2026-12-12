import {parse} from 'parse5';

export const pagePath=slug=>slug==='index'?'/':'/'+slug;
export const reservedSlugs=new Set(['admin','api','assets','media','map','editor','healthz','pages','post']);

// Keep external URLs, file downloads, queries and fragments intact.
export function cleanPublicUrl(value,origin='') {
  let url=String(value),prefix='';
  if(/^https?:\/\//i.test(url)){
    if(!origin)return url;
    try{const parsed=new URL(url);if(parsed.origin!==origin)return url;prefix=parsed.origin;url=parsed.pathname+parsed.search+parsed.hash;}catch{return url;}
  }
  const [,path,suffix='']=url.match(/^([^?#]*)([?#][\s\S]*)?$/);
  if(/^(?:\/|\.\.\/)?map\/index\.html$/.test(path))return prefix+'/map'+suffix;
  const old=path.match(/^(?:\/pages\/|pages\/|\.\.\/(?:pages\/)?|\/?)([a-z0-9-]+)\.html$/);
  return old?prefix+pagePath(old[1])+suffix:prefix+url;
}

// Source locations preserve the page's markup and text while normalizing links
// from templates, imported content, and existing saved navigation settings.
export function rewritePublicLinks(html,origin='') {
  const changes=[];
  const escape=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;');
  function visit(node){
    for(const attr of node.attrs||[]){
      if(!['href','src','action'].includes(attr.name))continue;
      const next=cleanPublicUrl(attr.value,origin),loc=node.sourceCodeLocation?.attrs?.[attr.name];
      if(next!==attr.value&&loc)changes.push({start:loc.startOffset,end:loc.endOffset,text:attr.name+'="'+escape(next)+'"'});
    }
    for(const child of node.childNodes||[])visit(child);
  }
  visit(parse(html,{sourceCodeLocationInfo:true}));
  for(const c of changes.sort((a,b)=>b.start-a.start))html=html.slice(0,c.start)+c.text+html.slice(c.end);
  return html;
}
