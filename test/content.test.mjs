import {publicationCopy} from '../publication-copy.mjs';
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

test('Wix reconciliation preserves addresses and publishes the complete exported inventory',async()=>{
  const all=await contentRecords(),archive=JSON.parse(await readFile(new URL('../archive-stories.json',import.meta.url),'utf8'));
  assert.equal(all.filter(r=>r.kind==='article').length,43);
  assert.equal(all.filter(r=>r.kind==='project').length,10,'8 imported projects plus the two won campaigns');
  assert.equal(all.filter(r=>r.kind==='project'&&r.live).length,10);
  assert.equal(all.filter(r=>r.kind==='video').length,5);
  for(const story of archive)assert.ok(all.find(r=>r.slug===story.key && r.sourceKey===story.key && r.live.bodyHtml));
  for(const record of all)cleanContent(record.draft,!!record.live);
  assert.ok(all.find(r=>r.slug==='ucaii').live.bodyHtml);
  const before=all.length;await ensureContent();assert.equal((await contentRecords()).length,before);
});

test('all rendered publications use clean public links, including imported content',async()=>{
  const templates=await loadTemplates();
  const {parse}=await import('parse5');
  const known=new Set(templates.files.map(f=>f==='index.html'?'/':'/'+f.slice(0,-5)));
  for(const file of templates.files){
    const html=await templates.render(file);
    function visit(node){
      for(const attr of node.attrs||[]){
        if(attr.name!=='href'&&attr.name!=='src')continue;
        const path=attr.value.split(/[?#]/)[0];
        if(!path.startsWith('/')||path.startsWith('//'))continue;
        assert.ok(!/^\/pages\/|\.html$/.test(path),file+' exposes '+path);
        if(attr.name==='href'&&/^\/[a-z0-9-]*$/.test(path))assert.ok(known.has(path)||['/map','/admin'].includes(path),file+' links to unknown page '+path);
      }
      for(const child of node.childNodes||[])visit(child);
    }
    visit(parse(html));
  }
});

test('publication intros suppress truncated repeats after media and preserve distinct summaries',async()=>{
  const {summaryRepeatsOpening}=await import('../rich-text.mjs');
  const {editionPage}=await import('../editions.mjs');
  const opening="Public Square EA's position on Sunday's Jazz with Jajja is straightforward: a President sitting down with young people is welcome, but a lakeside invitation is not a conversation with Uganda's youth.";
  const summary=opening.slice(0,160)+'...';
  const body='<br><p><br></p><figure><img src="/media/photo.png" alt=""><figcaption>A caption.</figcaption></figure><p>'+opening+'</p><p>The rest of the article.</p>';
  for(const kind of ['article','bulletin','report','video','event']){
    const html=contentPage({kind,title:'Publication',summary,bodyHtml:body}).main;
    assert.ok(!html.includes('class="deck"'),kind+' repeats its excerpt');
    assert.ok(html.includes(opening));assert.ok(html.includes('The rest of the article.'));
    assert.equal(contentPage({kind,title:'Publication',summary:'A distinct overview with additional information.',bodyHtml:body}).main.includes('class="deck"'),kind!=='article');
  }
  assert.ok(summaryRepeatsOpening(summary.replace(/\.\.\.$/,'…'),body));
  assert.ok(!summaryRepeatsOpening('Public...',body),'a very short overlap is insufficient');
  assert.ok(!summaryRepeatsOpening('A caption.',body),'image captions are excluded');
  assert.ok(!summaryRepeatsOpening(summary,'<blockquote><p>'+opening+'</p></blockquote><p>A different opening.</p>'));
  assert.ok(!editionPage({type:'article',title:'Legacy publication',summary,body:opening+'\n\nMore.'}).main.includes('class="deck'));
  const all=await contentRecords(),templates=await loadTemplates();
  const {parse,serialize}=await import('parse5');
  const {findNode,hasClass,plainText}=await import('../rich-text.mjs');
  for(const record of all.filter(r=>r.live&&['article','bulletin','report','video','event'].includes(r.kind))){
    const html=await templates.render(record.slug+'.html'),tree=parse(html);
    const prose=findNode(tree,n=>hasClass(n,'prose'));
    assert.equal(plainText(serialize(prose)),plainText(publicationCopy(record.live).bodyHtml),record.slug+' must retain its reviewed body text');
    if(record.kind==='article'){
      assert.ok(!findNode(tree,n=>hasClass(n,'deck')),record.slug+' must not show its listing excerpt as an article introduction');
      assert.match(html,/<h1>[^]*?<\/h1><p class="byline">/,record.slug+' places the author directly after the headline');
    }
    if(summaryRepeatsOpening(record.live.summary,record.live.bodyHtml))assert.ok(!findNode(tree,n=>hasClass(n,'deck')),record.slug+' repeats its opening summary');
  }
  const example=all.find(r=>r.slug==='jajja-s-bazukulu-are-also-in-owino-kisekka-and-katwe');
  const rendered=await templates.render(example.slug+'.html');
  assert.ok(!rendered.includes('class="deck"'),'the screenshot article must not show a second, truncated introduction');
  assert.ok(rendered.includes('Anthony Natif'));
  assert.ok((await templates.render('articles.html')).includes(example.live.summary.replaceAll('&','&amp;').replaceAll("'",'&#39;')),'listing excerpts remain available');
});

test('Wix article headers omit excerpts even when they span paragraphs or start with image captions',()=>{
  const {main}=contentPage({kind:'article',title:'Article',author:'Writer',date:'2026-12-13',summary:'Caption. First paragraph. The next paragraph begins,...',bodyHtml:'<figure><img src="/media/image.jpg" alt=""><figcaption>Caption.</figcaption></figure><p>First paragraph.</p><p>The next paragraph begins, then continues in full.</p>'});
  assert.ok(!main.includes('class="deck"'));
  assert.ok(!main.includes('begins,...'));
  assert.match(main,/<h1>Article<\/h1><p class="byline">Writer/);
  assert.ok(main.includes('<figcaption>Caption.</figcaption>'));
  assert.ok(main.includes('<p>The next paragraph begins, then continues in full.</p>'));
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
  const templates=await loadTemplates();
  const html=await templates.render('transition-to-full-authoritarianism-through-the-performance-of-change-politics.html');
  assert.ok(html.includes('Updated writing name'));
  const organisationArticle=await templates.render('better-days-at-uganda-telecom.html');
  assert.ok(organisationArticle.includes('Pamoja Public Square EA'));
  assert.ok(!organisationArticle.includes('Updated writing name'),'a profile edit must not replace the verified organisation byline');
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

test('automatic summary mode survives draft saves, publishing and revisions',async()=>{
  const draft={kind:'article',title:'Automatic summary workflow',slug:'automatic-summary-workflow',author:'Test Writer',date:'2026-12-12',bodyHtml:'<p>First opening.</p>',summary:'First opening.',summaryAuto:true};
  const saved=await saveContent({action:'save',draft},'test');
  assert.equal((await contentDetail(saved.id)).draft.summaryAuto,true);
  const published=await saveContent({id:saved.id,version:saved.version,action:'publish',draft:{...saved.draft,bodyHtml:'<p>Revised opening.</p>',summary:'Revised opening.'}},'test');
  assert.equal(published.live.summaryAuto,true);
  assert.equal(published.live.summary,'Revised opening.');
  const manual=await saveContent({id:saved.id,version:published.version,action:'save',draft:{...published.draft,summary:'A custom summary.',summaryAuto:false}},'test');
  assert.equal(manual.draft.summaryAuto,undefined);
  assert.equal(manual.live.summary,'Revised opening.');
  const restored=await saveContent({id:saved.id,version:manual.version,action:'restore',revisionId:saved.revisions[0].id,draft:manual.draft},'test');
  assert.equal(restored.draft.summaryAuto,true);
  await saveContent({id:saved.id,version:restored.version,action:'unpublish',draft:restored.draft},'test');
});

test('archive features one photo story and preserves editor changes to imported summaries and covers',async()=>{
  const {renderArchive}=await import('../archive.mjs');
  const notes=JSON.parse(await readFile(new URL('../archive-excerpts.json',import.meta.url),'utf8'));
  const slug='court-of-appeal-dismisses-bid-to-divert-20-percent-of-pensioners-awards';
  const record=(key,cover,summary,date)=>({slug:key,live:{kind:'article',title:key,cover,summary,date,author:'Public Square EA'}});
  const scan=record(slug,notes[slug].documentCover,notes[slug].original,'2026-12-05');
  const story=record('fieldwork','/assets/images/field-air.webp','Field report','2026-12-04');
  const render=records=>renderArchive('{{archive-stories}}',[],records);
  const html=await render([scan,story]);
  assert.equal(html.match(/data-featured/g)?.length,1);
  assert.ok(html.includes(notes[slug].summary));
  assert.ok(!html.includes(notes[slug].documentCover));
  assert.equal((await render([scan])).includes('data-featured'),false);
  const updated=await render([record(slug,'/assets/images/market.webp','Updated by the editor','2026-12-05')]);
  assert.match(updated,/data-featured/);
  assert.match(updated,/Updated by the editor/);
  assert.match(updated,/market\.webp/);
});

test('projects page lists air quality projects first, then other projects, and the library holds no projects',async()=>{
  const templates=await loadTemplates(),projects=await templates.render('projects.html'),library=await templates.render('library.html');
  const air=projects.indexOf('id="air-projects"'),other=projects.indexOf('id="other-projects"');
  assert.ok(air>0&&other>air,'air quality group comes before other projects');
  assert.ok(projects.indexOf('UCAII')>air&&projects.indexOf('UCAII')<other);
  for(const title of ['#UTLHeist','#JusticeForPensioners','Art &amp; Activism'])assert.ok(projects.indexOf(title)>other,title);
  assert.ok(!library.includes('>Project<'),'projects are not listed as publications');
  assert.ok(!projects.includes('Research library</a></div>'),'the Publications menu lists articles, reports and videos only');
});
