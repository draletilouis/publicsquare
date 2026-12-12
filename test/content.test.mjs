import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,sep} from 'node:path';

const directory=await mkdtemp(resolve(tmpdir(),'psea-content-test-'));
process.env.CMS_DATA_DIR=directory;
const {contentRecords,contentDetail,saveContent,cleanContent,ensureContent}=await import('../content-store.mjs');
const {loadTemplates}=await import('../render.mjs');
const {sanitizeHtml}=await import('../rich-text.mjs');
const {contentPage}=await import('../content-render.mjs');
const {db}=await import('../cms-db.mjs');
after(async()=>{db.close();assert.ok(directory.startsWith(resolve(tmpdir())+sep+'psea-content-test-'));await rm(directory,{recursive:true,force:true});});

test('detail pages show repeated introductions once while preserving rich text and distinct summaries',async()=>{
  const data={kind:'bulletin',title:'A bulletin',summary:'History & identity matter.',bodyHtml:'\n<!-- opening -->\n<p>History &amp; <strong>identity</strong>\u00a0matter.</p><h2>Next story</h2><p>More news.</p>'};
  const repeated=contentPage(data).main;
  assert.ok(!repeated.includes('class="deck"'));
  assert.ok(repeated.includes('<strong>identity</strong>'));
  assert.ok(repeated.includes('<h2>Next story</h2>'));
  assert.ok(contentPage({...data,summary:'A distinct summary.'}).main.includes('<p class="deck">A distinct summary.</p>'));
  assert.ok(contentPage({...data,bodyHtml:'<h2>History &amp; identity matter.</h2><p>More news.</p>'}).main.includes('class="deck"'),'a matching heading is not an opening paragraph');
  const templates=await loadTemplates();
  const morning=await templates.render('morning-1.html');
  assert.equal(morning.split('At the Jazz with Jajja youth townhall').length-1,1);
  assert.ok(morning.includes('Who Answers to Whom?'));
});

test('local migration preserves addresses and keeps incomplete Wix projects in draft',async()=>{
  const all=await contentRecords(),archive=JSON.parse(await readFile(new URL('../archive-stories.json',import.meta.url),'utf8'));
  assert.equal(all.filter(r=>r.kind==='article').length,33);
  assert.equal(all.filter(r=>r.kind==='project').length,8);
  assert.equal(all.filter(r=>r.kind==='project'&&r.live).length,5);
  assert.equal(all.filter(r=>r.kind==='video').length,5);
  for(const story of archive)assert.ok(all.find(r=>r.slug===story.key && r.sourceKey===story.key && r.live.bodyHtml));
  for(const record of all)cleanContent(record.draft,!!record.live);
  assert.equal(all.find(r=>r.slug==='ucaii').live,null);
  const before=all.length;await ensureContent();assert.equal((await contentRecords()).length,before);
});

test('published metadata and rich content drive detail pages, archives, library and homepage',async()=>{
  const all=await contentRecords(),item=all.find(r=>r.slug==='jajja-s-bazukulu-are-also-in-owino-kisekka-and-katwe');
  let draft={...item.draft,title:'An updated headline from the CMS',summary:'A revised summary shared across the public site.',bodyHtml:'<p>Body with <strong>important words</strong> and <a href="https://example.org/">a reference</a>.</p>'};
  const saved=await saveContent({id:item.id,version:item.version,action:'save',draft},'test');
  assert.ok(!(await (await loadTemplates()).render(item.slug+'.html')).includes('An updated headline from the CMS'));
  const published=await saveContent({id:item.id,version:saved.version,action:'publish',draft},'test');
  const templates=await loadTemplates();
  for(const file of [item.slug+'.html','articles.html','library.html','index.html'])assert.ok((await templates.render(file)).includes('An updated headline from the CMS'),file);
  assert.ok((await templates.render(item.slug+'.html')).includes('<strong>important words</strong>'));
  await assert.rejects(saveContent({id:item.id,version:1,action:'save',draft},'other'),{status:409});
  const restored=await saveContent({id:item.id,version:published.version,action:'restore',revisionId:(await contentDetail(item.id)).revisions.at(-1).id},'test');
  assert.equal(restored.draft.title,item.draft.title);
  assert.equal(restored.live.title,published.live.title,'restore keeps the published version intact');
});

test('new content has draft, publish, rename/redirect and unpublish lifecycle',async()=>{
  const draft={kind:'project',slug:'test-project',title:'A test project',summary:'An isolated test project.',bodyHtml:'<h2>Progress</h2><p>Work in progress.</p>'};
  let record=await saveContent({action:'save',draft},'test');
  assert.equal(await (await loadTemplates()).render('test-project.html'),null);
  record=await saveContent({id:record.id,version:record.version,action:'publish',draft},'test');
  let templates=await loadTemplates();assert.ok((await templates.render('projects.html')).includes('A test project'));
  const renamed={...record.draft,slug:'test-project-renamed'};
  record=await saveContent({id:record.id,version:record.version,action:'save',draft:renamed},'test');
  assert.equal(record.slug,'test-project','draft address changes keep the live URL');
  record=await saveContent({id:record.id,version:record.version,action:'publish',draft:renamed},'test');
  assert.ok(db.prepare('SELECT content_id FROM content_redirects WHERE slug=?').get('test-project'));
  templates=await loadTemplates();assert.ok(await templates.render('test-project-renamed.html'));
  record=await saveContent({id:record.id,version:record.version,action:'unpublish',draft:record.draft},'test');
  assert.equal(await (await loadTemplates()).render('test-project-renamed.html'),null);
  await assert.rejects(saveContent({action:'save',draft:{...draft,slug:'about'}},'test'),{status:409});
});

test('author profile changes update article bylines and all output is sanitized',async()=>{
  const all=await contentRecords(),author=all.find(r=>r.kind==='author'&&r.draft.bylineName==='Dicta Asiimwe');
  await saveContent({id:author.id,version:author.version,action:'publish',draft:{...author.draft,bylineName:'Updated writing name'}},'test');
  const html=await (await loadTemplates()).render('better-days-at-uganda-telecom.html');
  assert.ok(html.includes('Updated writing name'));
  const clean=sanitizeHtml('<script>alert(1)</script><p onclick="bad()"><a href="javascript:alert(1)">unsafe link</a><img src="/assets/images/public-square-logo.webp" onerror="bad()"><strong>safe</strong></p>');
  assert.ok(!/script|onclick|onerror|javascript:/.test(clean));assert.ok(clean.includes('<strong>safe</strong>'));
  assert.throws(()=>cleanContent({kind:'event',slug:'event-test',title:'Event',summary:'Summary',bodyHtml:'<p>Body</p>',eventStart:'bad'},true),/event date/);
});

test('a reusable author can start with a name and update multiple linked publications',async()=>{
  let author=await saveContent({action:'save',draft:{kind:'author',slug:'author-reusable-test',title:'Reusable writer'}},'test');
  const draft={kind:'article',slug:'reusable-first',title:'First linked article',summary:'Linked author test.',date:'2026-12-08',authorId:author.id,bodyHtml:'<p>Article text.</p>'};
  await assert.rejects(saveContent({action:'publish',draft},'test'),/Publish the selected author/);
  author=await saveContent({id:author.id,version:author.version,action:'publish',draft:author.draft},'test');
  const first=await saveContent({action:'publish',draft},'test');
  const second=await saveContent({action:'publish',draft:{...draft,slug:'reusable-second',title:'Second linked article'}},'test');
  await saveContent({id:author.id,version:author.version,action:'publish',draft:{...author.draft,bylineName:'New shared byline',cover:'/assets/images/public-square-logo.webp'}},'test');
  const templates=await loadTemplates();
  for(const record of [first,second]){assert.equal((await contentDetail(record.id)).live.authorId,author.id);assert.ok((await templates.render(record.slug+'.html')).includes('New shared byline'));}
  const archive=await templates.render('articles.html');assert.ok(archive.includes('New shared byline'));assert.ok(archive.includes('class="feed-author"><img src="/assets/images/public-square-logo.webp"'));
});
