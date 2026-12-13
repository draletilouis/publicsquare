import {publicationCopy} from '../publication-copy.mjs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { parse, parseFragment } from 'parse5';
import { readingLabel } from '../reading-time.mjs';
const origin=new URL(process.argv[2]);
if(origin.protocol!=='https:')throw Error('Use HTTPS');
const snapshot=JSON.parse(await readFile(new URL('../content-snapshots/wix-2026-12-12.json',import.meta.url),'utf8'));
const attr=(n,key)=>n?.attrs?.find(a=>a.name===key)?.value;
const has=(n,cls)=>(attr(n,'class')||'').split(' ').includes(cls);
const text=n=>n?.nodeName==='#text'?n.value:(n?.childNodes||[]).map(text).join('');
function find(n,p){if(p(n))return n;for(const c of n.childNodes||[]){const match=find(c,p);if(match)return match;}}
const norm=s=>s.replace(/\s+/g,' ').trim();
const rows=[];
const articles=snapshot.records.filter(r=>r.draft.kind==='article');
for(let offset=0;offset<articles.length;offset+=4){
 rows.push(...await Promise.all(articles.slice(offset,offset+4).map(async({draft})=>{
  const d=publicationCopy(draft);
  const response=await fetch(new URL('/'+d.slug,origin));
  const page=parse(await response.text()),story=find(page,n=>n.tagName==='article'&&has(n,'story'));
  if(!story)return {slug:d.slug,status:response.status,pass:false};
  const children=story.childNodes.filter(n=>n.tagName),heading=children.findIndex(n=>n.tagName==='h1');
  const body=find(story,n=>has(n,'prose')),actual=norm(text(body)),expected=norm(text(parseFragment(d.bodyHtml)));
  // Preserve the existing, separately reviewed single-letter Finance ministry correction.
  const reviewedEdit=d.slug==='dei-biopharma-atiak-sugar-and-inspire-africa-how-state-investment-could-work'&&actual===expected.replace('the finance ministry','the Finance ministry');
  const result={slug:d.slug,status:response.status,noExcerptHeader:!find(story,n=>has(n,'deck')),bylineAfterHeadline:heading>=0&&has(children[heading+1],'byline'),readingTime:text(find(story,n=>has(n,'reading-time'))),fullTextPreserved:actual===expected||reviewedEdit};
  return {...result,pass:result.status===200&&result.noExcerptHeader&&result.bylineAfterHeadline&&result.fullTextPreserved&&result.readingTime===readingLabel(d.bodyHtml)};
 })));
}
const report={origin:origin.origin,checkedAt:new Date().toISOString(),articles:rows.length,passed:rows.filter(r=>r.pass).length,failures:rows.filter(r=>!r.pass),rows};
await mkdir('research/article-layout-2026-12-13',{recursive:true});
await writeFile('research/article-layout-2026-12-13/live.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,rows:undefined}));if(report.failures.length)process.exitCode=1;
