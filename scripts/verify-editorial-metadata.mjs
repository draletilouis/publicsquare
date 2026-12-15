import { mkdir, writeFile } from 'node:fs/promises';
import { parse } from 'parse5';
import { contentRecords } from '../content-store.mjs';
import { authorName } from '../content-render.mjs';
import { articleTopics as articleCategories } from '../editorial-reconcile.mjs';
import { db } from '../cms-db.mjs';

const records=await contentRecords(),articles=records.filter(r=>r.kind==='article'&&r.live),failures=[];
const rows=articles.map(r=>{
 const profile=records.find(a=>a.kind==='author'&&a.live&&a.id===r.live.authorId);
 const row={slug:r.slug,author:authorName(r.live,records),profile:profile?.slug||'',category:r.live.topic||''};
 if(!profile||row.category!==articleCategories[r.slug]||row.author!==r.live.author)failures.push(row);
 return row;
});
const origin=process.argv[2];
if(origin){
 const response=await fetch(new URL('/articles',origin));
 if(response.status!==200)throw Error('Archive unavailable');
 const doc=parse(await response.text()),cards=[];
 const attrs=n=>Object.fromEntries((n.attrs||[]).map(a=>[a.name,a.value]));
 function visit(n){if(attrs(n).class?.split(' ').includes('feed-item'))cards.push(n);for(const c of n.childNodes||[])visit(c);}visit(doc);
 if(cards.length!==articles.length)failures.push({archiveCount:cards.length,expected:articles.length});
 const text=n=>n.nodeName==='#text'?n.value:(n.childNodes||[]).map(text).join('');
 function find(n,p){if(p(n))return n;for(const c of n.childNodes||[]){const match=find(c,p);if(match)return match;}}
 const profileSlugs=new Set();
 for(let offset=0;offset<rows.length;offset+=4){
  await Promise.all(rows.slice(offset,offset+4).map(async row=>{
   const card=cards.find(n=>find(n,c=>attrs(c).href==='/'+row.slug));
   if(!card||attrs(card)['data-topic']!==row.category)failures.push({slug:row.slug,error:'Archive category mismatch'});
   const r=await fetch(new URL('/'+row.slug,origin)),page=parse(await r.text());
   const byline=find(page,n=>attrs(n).class==='byline');
   const name=byline&&find(byline,n=>n.tagName==='a');
   if(r.status!==200||!name||text(name)!==row.author||attrs(name).href!=='/'+row.profile)failures.push({slug:row.slug,error:'Live author relationship mismatch'});
   profileSlugs.add(row.profile);
  }));
 }
 for(const slug of profileSlugs){const r=await fetch(new URL('/'+slug,origin));if(r.status!==200)failures.push({profile:slug,status:r.status});}
}
const report={checkedAt:new Date().toISOString(),origin:origin||'local',articles:rows.length,authors:new Set(rows.map(r=>r.profile)).size,categories:Object.fromEntries([...new Set(rows.map(r=>r.category))].map(c=>[c,rows.filter(r=>r.category===c).length])),failures,rows};
await mkdir('research/editorial-metadata-2026-12-13',{recursive:true});
await writeFile('research/editorial-metadata-2026-12-13/'+(origin?'live':'local')+'.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,rows:undefined}));db.close();if(failures.length)process.exitCode=1;
