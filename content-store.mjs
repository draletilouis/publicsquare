import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { parseFragment, serialize as serializeNode } from 'parse5';
import { db, transaction, audit } from './cms-db.mjs';
import { problem } from './http-utils.mjs';
import { effectiveSource } from './cms-content.mjs';
import { importedBody, sanitizeHtml, plainText, safeUrl, findNode, attr, hasClass } from './rich-text.mjs';
import {pagePath,reservedSlugs} from './public-urls.mjs';
import { reconcileWixSnapshot } from './wix-reconcile.mjs';
import { reconcileEditorialMetadata, reassignArticleTopics, groupProjects, publishCourtFeesEditorial, publishSifunaEditorial } from './editorial-reconcile.mjs';

export const kinds = ['article','project','bulletin','report','video','event','author'];
const root = new URL('./', import.meta.url);
const serialize = node => node ? serializeNode(node) : '';
let migrating;
export const contentUrl = record => pagePath(record.slug);
const parseRecord = row => row ? { id:row.id, kind:row.kind, slug:row.slug, sourceKey:row.source_key, version:row.version, updated:row.updated, published:row.published, draft:JSON.parse(row.draft), live:row.live ? JSON.parse(row.live) : null, url:contentUrl(row) } : null;
export async function contentRecords() { await ensureContent(); return db.prepare('SELECT * FROM content_records ORDER BY updated DESC').all().map(parseRecord); }
export async function contentDetail(id) {
  await ensureContent();
  const record = parseRecord(db.prepare('SELECT * FROM content_records WHERE id = ?').get(id));
  if (!record) throw problem('Content not found.',404);
  return {...record,revisions:db.prepare('SELECT id,version,action,actor,created FROM content_revisions WHERE content_id = ? ORDER BY id DESC LIMIT 30').all(id)};
}
const limits = {title:240,slug:140,summary:1200,bodyHtml:350000,author:160,authorId:80,topic:100,tags:700,cover:2000,coverAlt:1000,date:10,start:10,end:10,average:15,source:240,sourceUrl:2000,attachment:2000,videoUrl:2000,location:300,eventStart:30,eventEnd:30,status:100,role:160,bylineName:160};
export function cleanContent(input, publish = false) {
  if (!input || !kinds.includes(input.kind)) throw problem('Choose a valid content type.');
  const data = {kind:input.kind};
  for (const [key,max] of Object.entries(limits)) {
    const value=input[key] ?? '';
    if (typeof value !== 'string' || value.length > max) throw problem('Check the '+key+' field.');
    data[key] = value.trim();
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug)) throw problem('Use a page address containing lowercase words separated by hyphens.');
  if(reservedSlugs.has(data.slug)||['index','site-layout'].includes(data.slug))throw problem('Choose another page address; this address is reserved.');
  if (/\{\{|\}\}/.test(data.title+data.slug+data.summary)) throw problem('Template markers cannot be entered as content.');
  for (const key of ['cover','attachment','videoUrl','sourceUrl']) if (data[key] && !safeUrl(data[key],true)) throw problem('Enter a valid address for '+key+'.');
  for (const key of ['date','start','end']) if (data[key]) {
    const date=new Date(data[key]+'T00:00:00Z');
    if (!/^\d{4}-\d\d-\d\d$/.test(data[key]) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==data[key]) throw problem('Enter a valid calendar date.');
  }
  for (const key of ['eventStart','eventEnd']) if (data[key] && !Number.isFinite(Date.parse(data[key]))) throw problem('Enter a valid event date and time.');
  if (data.eventStart && data.eventEnd && Date.parse(data.eventEnd)<Date.parse(data.eventStart)) throw problem('The event must end after it starts.');
  if (data.start && data.end && data.end<data.start) throw problem('Check the reporting period.');
  if (data.average && !/^\d+(\.\d+)?$/.test(data.average)) throw problem('Enter a non-negative PM2.5 average.');
  data.sortOrder=Number(input.sortOrder || 0);
  if (!Number.isFinite(data.sortOrder) || Math.abs(data.sortOrder)>100000) throw problem('Enter a valid display order.');
  data.bodyHtml=sanitizeHtml(data.bodyHtml);
  if(input.summaryAuto===true)data.summaryAuto=true;
  if(input.contributorOnly===true)data.contributorOnly=true;
  if (publish) {
    if (data.kind === 'author' ? !data.title : !data.title || !data.summary || !plainText(data.bodyHtml) && !data.videoUrl) throw problem(data.kind === 'author' ? 'Add the author’s name before publishing.' : 'Add a title, summary and content before publishing.');
    if (data.kind==='article' && (!data.author && !data.authorId || !data.date)) throw problem('Add an author and publication date.');
    if (data.kind==='report' && !data.attachment) throw problem('Choose a report file or download link.');
    if (data.kind==='video' && !data.videoUrl) throw problem('Add the video address.');
    if (data.kind==='event' && !data.eventStart) throw problem('Add the event start date and time.');
  }
  return data;
}
export async function saveContent(input, actor) {
  await ensureContent();
  if (!['save','publish','unpublish','restore'].includes(input.action)) throw problem('Choose an editing action.');
  const old=input.id ? db.prepare('SELECT * FROM content_records WHERE id = ?').get(input.id) : null;
  if (input.id && !old) throw problem('Content not found.',404);
  let draft=input.draft;
  if (input.action==='restore') {
    const rev=db.prepare('SELECT draft FROM content_revisions WHERE id = ? AND content_id = ?').get(input.revisionId,input.id);
    if (!rev) throw problem('Revision not found.',404);
    draft=JSON.parse(rev.draft);
  }
  const clean=cleanContent(draft,input.action==='publish');
  if (old && old.kind!==clean.kind) throw problem('The content type cannot change after creation.');
  if (clean.authorId) {
    const author=db.prepare("SELECT id FROM content_records WHERE id = ? AND kind = 'author'").get(clean.authorId);
    if (!author) throw problem('Choose an existing author profile.');
    if (input.action==='publish' && !db.prepare('SELECT live FROM content_records WHERE id = ?').get(clean.authorId).live) throw problem('Publish the selected author profile first.');
  }
  const fileNames=(await readdir(new URL('content/',root))).map(f=>f.replace(/\.html$/,''));
  const occupied=db.prepare('SELECT id FROM content_records WHERE slug = ?').get(clean.slug);
  const redirect=db.prepare('SELECT content_id FROM content_redirects WHERE slug = ?').get(clean.slug);
  if (occupied && occupied.id!==old?.id || redirect && redirect.content_id!==old?.id || fileNames.includes(clean.slug) && clean.slug!==old?.source_key) throw problem('This page address is already in use.',409);
  const now=new Date().toISOString(),id=old?.id || randomUUID();
  transaction(()=>{
    const fresh=db.prepare('SELECT version FROM content_records WHERE id = ?').get(id);
    if ((fresh?.version || 0)!==(input.version || 0)) throw problem('Another editor saved this content. Reload before saving.',409);
    const version=(fresh?.version || 0)+1;
    const json=JSON.stringify(clean),live=input.action==='publish' ? json : input.action==='unpublish' ? null : old?.live || null;
    const storedSlug=old?.live && input.action!=='publish' ? old.slug : clean.slug;
    if (old && old.slug!==storedSlug && old.live) db.prepare('INSERT INTO content_redirects(slug,content_id) VALUES (?,?) ON CONFLICT(slug) DO UPDATE SET content_id=excluded.content_id').run(old.slug,id);
    db.prepare('DELETE FROM content_redirects WHERE slug = ? AND content_id = ?').run(storedSlug,id);
    db.prepare('INSERT INTO content_records(id,kind,slug,source_key,draft,live,version,updated,published) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,draft=excluded.draft,live=excluded.live,version=excluded.version,updated=excluded.updated,published=excluded.published')
      .run(id,clean.kind,storedSlug,old?.source_key || null,json,live,version,now,input.action==='publish' ? now : old?.published || null);
    db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(id,version,json,input.action,actor,now);
    audit(actor,'content.'+input.action,id);
  });
  return contentDetail(id);
}
export function ensureContent() { return migrating ||= migrateLocal().then(queueProjectDrafts).then(repairInitialVideo).then(importExistingTags).then(reconcileWixSnapshot).then(reconcileEditorialMetadata).then(reassignArticleTopics).then(groupProjects).then(publishCourtFeesEditorial).then(publishSifunaEditorial).catch(e=>{migrating=null;throw e;}); }
async function importExistingTags(){
  if(db.prepare('SELECT id FROM migrations WHERE id = ?').get('structured-tags-v1'))return;
  for(const row of db.prepare("SELECT * FROM content_records WHERE kind='article' AND version=1 AND source_key IS NOT NULL").all()){
    const path=new URL('content/'+row.source_key+'.html',root);
    let source;try{source=await readFile(path,'utf8');}catch(e){if(e.code==='ENOENT')continue;throw e;}
    const draft=JSON.parse(row.draft);
    if(draft.tags)continue;
    const tags=[...source.matchAll(/<a\b[^>]*href="\{\{page:topic-[^}]+\}\}"[^>]*>([\s\S]*?)<\/a>/g)].map(m=>plainText(m[1])).filter(Boolean);
    if(!tags.length)continue;
    draft.tags=[...new Set(tags)].join(', ');
    transaction(()=>{
      const json=JSON.stringify(draft);
      db.prepare('UPDATE content_records SET draft=?,live=? WHERE id=? AND version=1').run(json,row.live?json:null,row.id);
      db.prepare('UPDATE content_revisions SET draft=? WHERE content_id=? AND version=1').run(json,row.id);
    });
  }
  db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run('structured-tags-v1',new Date().toISOString());
}
async function repairInitialVideo() {
  if(db.prepare('SELECT id FROM migrations WHERE id = ?').get('structured-video-address-v1'))return;
  const row=db.prepare("SELECT * FROM content_records WHERE kind='video' AND slug='video-is-parliament-a-system-of-thieves'").get();
  if(row?.version===1){
    const source=await readFile(new URL('content/parliament-interview.html',root),'utf8');
    const tree=parseFragment(source),link=findNode(tree,n=>n.tagName==='a' && /^https?:\/\//.test(attr(n,'href')));
    const draft={...JSON.parse(row.draft),slug:'parliament-interview',videoUrl:attr(link,'href'),bodyHtml:importedBody(source)};
    transaction(()=>{
      db.prepare('UPDATE content_records SET slug=?,source_key=?,draft=?,live=? WHERE id=?').run(draft.slug,draft.slug,JSON.stringify(draft),JSON.stringify(draft),row.id);
      db.prepare('UPDATE content_revisions SET draft=? WHERE content_id=? AND version=1').run(JSON.stringify(draft),row.id);
      db.prepare('INSERT OR IGNORE INTO content_redirects(slug,content_id) VALUES (?,?)').run(row.slug,row.id);
    });
  }
  db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run('structured-video-address-v1',new Date().toISOString());
}
function queueProjectDrafts() {
  if(db.prepare('SELECT id FROM migrations WHERE id = ?').get('project-reconciliation-v1'))return;
  const missing=[
    ['ucaii','UCAII : Uganda Clean Air Institutions Initiative','Building a network of universities and schools that connects air-quality monitoring with research, learning and public action.'],
    ['airtrack-premium-uganda-pilot','AirTrack Premium Uganda Pilot: Testing Cleaner Journeys in Kampala','Community walks and runs exploring how air-quality information can support everyday movement and improve the usefulness of digital tools in Uganda.'],
    ['greenlyf-mubs','GREENLYF NETWORK–MUBS COLLABORATION','Students Investigating the Air They Breathe: The GreenLyf–MUBS Citizen Science Collaboration. Connecting student leadership, portable air-quality monitoring and public storytelling through everyday journeys in Kampala.']
  ];
  transaction(()=>{
    const now=new Date().toISOString();
    for(const [slug,title,summary] of missing){
      if(db.prepare('SELECT id FROM content_records WHERE slug = ?').get(slug))continue;
      const id=randomUUID(),draft=JSON.stringify({kind:'project',slug,title,summary,bodyHtml:'',author:'Owomugisha Julian Tabaro',sortOrder:10});
      db.prepare('INSERT INTO content_records(id,kind,slug,source_key,draft,live,version,updated,published) VALUES (?,?,?,?,?,?,?,?,?)').run(id,'project',slug,null,draft,null,1,now,null);
      db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(id,1,draft,'reconciliation-draft','migration',now);
    }
    db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run('project-reconciliation-v1',now);
  });
}
async function migrateLocal() {
  if (db.prepare('SELECT id FROM migrations WHERE id = ?').get('structured-local-v1')) return;
  const archive=JSON.parse(await readFile(new URL('archive-stories.json',root),'utf8'));
  const seeds=[];
  const load=async key=>effectiveSource(key,await readFile(new URL('content/'+key+'.html',root),'utf8'));
  const imagePath=value=>value ? '/assets/images/'+value : '';
  const add=(kind,slug,data,sourceKey=slug)=>{const value={kind,slug,...data}; seeds.push({id:randomUUID(),sourceKey,data:value});return seeds.at(-1);};
  // Profiles are reused by article bylines. Keep the public writing name separate.
  const team=parseFragment(await load('team'));
  const people=[];
  function walk(n,visit){visit(n);(n.childNodes||[]).forEach(c=>walk(c,visit));}
  walk(team,n=>{if(hasClass(n,'person'))people.push(n);});
  const authors=new Map();
  for (const [i,person] of people.entries()) {
    const title=plainText(serialize(findNode(person,n=>n.tagName==='h2')));
    const bylineName=title==='Asiimwe Benedicta' ? 'Dicta Asiimwe' : title;
    const photo=findNode(person,n=>n.tagName==='img');
    const role=plainText(serialize(findNode(person,n=>n.tagName==='strong')));
    const profile=add('author','author-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-'),{title,bylineName,role,summary:role,bodyHtml:importedBody(serialize(person)),cover:attr(photo,'src').replace('{{root}}','/'),coverAlt:attr(photo,'alt'),sortOrder:i},null);
    authors.set(bylineName,profile.id);
  }
  for (const item of archive) {
    const source=await load(item.key),tree=parseFragment(source);
    const titleNode=findNode(tree,n=>n.tagName==='h1');
    const title=titleNode ? plainText(serialize(titleNode)) : item.title;
    add('article',item.key,{title,author:item.author,authorId:authors.get(item.author)||'',date:item.date,summary:item.summary,topic:item.topic||'',bodyHtml:importedBody(source),cover:imagePath(item.image),coverAlt:item.title,tags:''});
  }
  const projects=parseFragment(await load('projects'));
  const projectRows=[];walk(projects,n=>{if(hasClass(n,'project-line'))projectRows.push(n);});
  for (const [i,row] of projectRows.entries()) {
    const link=findNode(row,n=>n.tagName==='a'),slug=attr(link,'href').match(/\{\{page:([^}]+)\}\}/)?.[1];
    if (!slug) continue;
    const photo=findNode(row,n=>n.tagName==='img'),p=findNode(row,n=>n.tagName==='p');
    add('project',slug,{title:plainText(serialize(link)),summary:plainText(serialize(p)),bodyHtml:importedBody(await load(slug)),cover:attr(photo,'src').replace('{{root}}','/'),coverAlt:attr(photo,'alt'),sortOrder:i,status:''});
  }
  for (const [kind,slug] of [['report','balaalo'],['bulletin','weekly-air'],['bulletin','morning-1'],['bulletin','morning-2']]) {
    const source=await load(slug),tree=parseFragment(source);
    const title=plainText(serialize(findNode(tree,n=>n.tagName==='h1')));
    const paragraph=findNode(tree,n=>n.tagName==='p' && !hasClass(n,'byline'));
    const pdf=findNode(tree,n=>n.tagName==='a' && /\.pdf/.test(attr(n,'href')));
    const photo=findNode(tree,n=>n.tagName==='img');
    add(kind,slug,{title,summary:plainText(serialize(paragraph)),bodyHtml:importedBody(source),cover:attr(photo,'src').replace('{{root}}','/'),coverAlt:attr(photo,'alt'),attachment:attr(pdf,'href').replace('{{root}}','/'),date:slug==='weekly-air' ? '2026-11-30':'',...(slug==='weekly-air'?{start:'2026-11-23',end:'2026-11-29',average:'23.0',source:'Open-Meteo modelled estimates'}:{})});
  }
  const videos=parseFragment(await load('videos')),videoRows=[];walk(videos,n=>{if(n.tagName==='article')videoRows.push(n);});
  for (const [i,row] of videoRows.entries()) {
    const heading=findNode(row,n=>/^h[23]$/.test(n.tagName)),link=findNode(heading||row,n=>n.tagName==='a'),photo=findNode(row,n=>n.tagName==='img'),p=findNode(row,n=>n.tagName==='p');
    if (!heading || !link) continue;
    const title=plainText(serialize(heading));
    add('video','video-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'').slice(0,110),{title,summary:plainText(serialize(p))||title,bodyHtml:importedBody(serialize(row)),videoUrl:attr(link,'href'),cover:attr(photo,'src').replace('{{root}}','/'),coverAlt:attr(photo,'alt'),sortOrder:i},null);
  }
  // Preserve existing editorial publication URLs and content.
  for (const row of db.prepare('SELECT record FROM editorial_records').all()) {
    const old=JSON.parse(row.record),d=old.draft;
    const slug=d.type+'-'+old.id;
    const convert=v=>({kind:v.type,slug,...v,bodyHtml:sanitizeHtml(v.body.split(/\n\s*\n/).map(p=>'<p>'+p.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</p>').join('')),sourceUrl:v.url});
    seeds.push({id:old.id,sourceKey:slug,data:convert(d),live:old.live ? convert(old.live):null,legacy:true});
  }
  transaction(()=>{
    const now=new Date().toISOString();
    for (const seed of seeds) {
      const draft=JSON.stringify(seed.data),live=seed.legacy ? seed.live && JSON.stringify(seed.live) : draft;
      db.prepare('INSERT OR IGNORE INTO content_records(id,kind,slug,source_key,draft,live,version,updated,published) VALUES (?,?,?,?,?,?,?,?,?)').run(seed.id,seed.data.kind,seed.data.slug,seed.sourceKey,draft,live,1,now,live?now:null);
      db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(seed.id,1,draft,'import','local-migration',now);
    }
    db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run('structured-local-v1',now);
    audit('local-migration','content.import',JSON.stringify({articles:archive.length,projects:projectRows.length,source:'existing local snapshot',wixReconciliation:'pending'}));
  });
}
