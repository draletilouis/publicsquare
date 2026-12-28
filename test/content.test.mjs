import {publicationCopy} from '../publication-copy.mjs';
import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,sep} from 'node:path';

const directory=await mkdtemp(resolve(tmpdir(),'psea-content-test-'));
process.env.CMS_DATA_DIR=directory;
const {contentRecords,contentDetail,saveContent,cleanContent,ensureContent}=await import('../content-store.mjs');
const {publishCourtFeesEditorial}=await import('../editorial-reconcile.mjs');
const {loadTemplates}=await import('../render.mjs');
const {sanitizeHtml}=await import('../rich-text.mjs');
const {contentPage}=await import('../content-render.mjs');
const {db}=await import('../cms-db.mjs');
after(async()=>{db.close();assert.ok(directory.startsWith(resolve(tmpdir())+sep+'psea-content-test-'));await rm(directory,{recursive:true,force:true});});

test('each public page has a unique description matching its social preview',async()=>{
  const templates=await loadTemplates();
  const seen=new Map();
  for(const file of templates.files){
    const html=await templates.render(file);
    const descriptions=[...html.matchAll(/<meta name="description" content="([^"]+)"/g)];
    assert.equal(descriptions.length,1,file);
    const description=descriptions[0][1].trim();
    assert.ok(description,file);
    assert.equal(html.match(/<meta property="og:description" content="([^"]+)"/)?.[1],description,file);
    assert.ok(!seen.has(description),file+' shares a description with '+seen.get(description));
    seen.set(description,file);
  }
});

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
  assert.equal(morning.split('</head>')[1].split('At the Jazz with Jajja youth townhall').length-1,1);
  assert.ok(morning.includes('Who Answers to Whom?'));
});

test('Wix reconciliation preserves addresses and publishes the complete exported inventory',async()=>{
  const all=await contentRecords(),archive=JSON.parse(await readFile(new URL('../archive-stories.json',import.meta.url),'utf8'));
  assert.equal(all.filter(r=>r.kind==='article').length,45,'43 imported articles plus two editorials');
  assert.equal(all.filter(r=>r.kind==='project').length,10,'8 imported projects plus the two won campaigns');
  assert.equal(all.filter(r=>r.kind==='project'&&r.live).length,10);
  assert.equal(all.filter(r=>r.kind==='video').length,5);
  for(const story of archive)assert.ok(all.find(r=>r.slug===story.key && r.sourceKey===story.key && r.live.bodyHtml));
  for(const record of all)cleanContent(record.draft,!!record.live);
  assert.ok(all.find(r=>r.slug==='ucaii').live.bodyHtml);
  const before=all.length;await ensureContent();assert.equal((await contentRecords()).length,before);
});

test('the Sifuna editorial has one credited cover, five headings and a stable publication',async()=>{
  const {publishSifunaEditorial}=await import('../editorial-reconcile.mjs');
  const slug='would-an-edwin-sifuna-presidency-cause-meaningful-change-for-kampala';
  const {id,live,version}=(await contentRecords()).find(r=>r.slug===slug);
  assert.equal(live.author,'Public Square');
  assert.equal(live.topic,'editorial');
  assert.equal(live.date,'2026-12-28');
  assert.equal(live.cover,'/assets/images/edwin-sifuna-2024.jpg');
  assert.equal((await readFile(new URL('..'+live.cover,import.meta.url))).readUInt16BE(),0xffd8);
  const templates=await loadTemplates(),html=await templates.render(slug+'.html');
  assert.ok(html.includes('<h1>'+live.title+'</h1>'));
  assert.equal(html.split('src="'+live.cover+'"').length-1,1);
  assert.ok(html.includes('alt="'+live.coverAlt+'"'));
  assert.match(html,/og:image" content="[^"]*edwin-sifuna-2024.jpg"/);
  assert.match(html,/<figcaption>[^<]*<a [^>]+>LuffyDe/);
  assert.equal(live.bodyHtml.match(/<h2>/g).length,5);
  assert.ok(live.bodyHtml.endsWith('postponed forever.</p>'));
  assert.ok((await templates.render('articles.html')).includes('/'+slug));
  const edited=await saveContent({id,version,action:'save',draft:{...live,title:'Revised draft'}},'test');
  publishSifunaEditorial();
  const updated=await contentDetail(id);
  assert.equal(updated.version,edited.version);
  assert.equal(updated.draft.title,'Revised draft');
  assert.equal(updated.live.title,live.title);
  assert.equal((await contentRecords()).filter(r=>r.slug===slug).length,1);
});

test('the court fees editorial publishes once under Editorial with the Public Square byline',async()=>{
  const slug='justice-at-a-premium-why-raising-court-fees-in-a-clogged-system-shuts-out-the-poor';
  const record=(await contentRecords()).find(r=>r.slug===slug);
  assert.equal(record.live.topic,'editorial');
  assert.equal(record.live.author,'Public Square');
  assert.ok(record.live.bodyHtml.includes('href="https://x.com/JudiciaryUG/status/2136088433756103151"'));
  const edited=await saveContent({id:record.id,version:record.version,action:'publish',draft:{...record.draft,title:'An editor’s correction'}},'test');
  publishCourtFeesEditorial();
  const after=await contentDetail(record.id);
  assert.equal(after.version,edited.version);
  assert.equal(after.live.title,'An editor’s correction');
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

test('projects page groups projects under the four About focus areas, and the library holds no projects',async()=>{
  const templates=await loadTemplates(),full=await templates.render('projects.html'),library=await templates.render('library.html');
  const body=html=>html.slice(html.indexOf('<main')),projects=body(full);
  const at=['public-accountability','climate-justice','civic-education','entrepreneurship'].map(slug=>projects.indexOf('<section class="project-group" id="'+slug+'"'));
  assert.ok(at[0]>0&&at.every((p,i)=>!i||p>at[i-1]),'all four areas, in the About page order');
  for(const title of ['#UTLHeist','#JusticeForPensioners'])assert.ok(projects.indexOf(title)>at[0]&&projects.indexOf(title)<at[1],title);
  assert.ok(projects.indexOf('UCAII')>at[1]&&projects.indexOf('UCAII')<at[2]);
  assert.ok(projects.indexOf('Art &amp; Activism')>at[2]&&projects.indexOf('Art &amp; Activism')<at[3]);
  assert.ok(projects.slice(at[3]).includes('class="group-empty"'),'an area without projects says so');
  const menu=full.match(/<summary>Our work<\/summary><div class="submenu[^"]*"><div class="mega-links">([\s\S]*?)<\/div>/)[1];
  assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map(m=>m[1].replace(/^.*\//,'').replace('.html','')),['work-public-accountability','work-climate-justice','work-civic-education','work-entrepreneurship'],'the menu opens each area, with no "All our work" item');
  const civic=body(await templates.render('work-civic-education.html')),air=body(await templates.render('work-climate-justice.html'));
  assert.ok(civic.includes('<h1>Civic Education</h1>')&&civic.includes('Art &amp; Activism'));
  for(const title of ['#UTLHeist','UCAII'])assert.ok(!civic.includes('>'+title),'an area page lists only its own projects: '+title);
  assert.ok(air.includes('UCAII')&&!air.includes('Art &amp; Activism'));
  assert.ok((await templates.render('work-entrepreneurship.html')).includes('class="group-empty"'));
  assert.ok(!library.includes('>Project<'),'projects are not listed as publications');
  assert.ok(!full.includes('Research library</a></div>'),'the Publications menu lists articles, reports and videos only');
});

test('the Air quality menu links the map, projects and bulletins, and the page lists only air projects',async()=>{
  const templates=await loadTemplates(),full=await templates.render('air-quality.html'),page=full.slice(full.indexOf('<main'));
  const menu=full.match(/<summary>Air quality<\/summary><div class="submenu[^"]*"><div class="mega-links">([\s\S]*?)<\/div>/)[1];
  assert.deepEqual([...menu.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m=>m[1]),['Air quality map','Air quality projects','Weekly air bulletins']);
  assert.ok(!full.includes('>Air quality map</a><details'),'the old standalone map link is gone');
  assert.ok(page.includes('<h1>Air quality projects</h1>')&&page.includes('UCAII'));
  assert.ok(!page.includes('air-links'),'the page does not repeat the menu as link cards');
  assert.ok(!page.includes('Art &amp; Activism')&&!page.includes('#UTLHeist'),'only air quality projects are listed');
});

test('the top menu dropdowns open as wide panels with descriptions and a live featured card',async()=>{
  const {widenMenus}=await import('../menu-panels.mjs');
  const menu='<details class="group"><summary>Our work</summary><div class="submenu"><a href="/work-civic-education">Civic Education</a></div></details><details class="group"><summary>Air quality</summary><div class="submenu"><a href="/air-archive">Weekly air bulletins</a></div></details><details class="group"><summary>About</summary><div class="submenu"><a href="/team">Our team</a></div></details><details class="group"><summary>More</summary><div class="submenu"><a href="/x">X</a></div></details>';
  const records=[{slug:'art',live:{kind:'project',title:'Art',topic:'political-civil-rights'}},
    {slug:'won',live:{kind:'project',title:'#Won <b>',topic:'corporate-accountability',status:'Campaign won',summary:'Closed',date:'2026-12-01'}},
    {slug:'old-air',live:{kind:'bulletin',title:'Old',average:'40.0',date:'2026-11-01',summary:'Reporting period: 1–7 Nov'}},
    {slug:'new-air',live:{kind:'bulletin',title:'Air improves',average:'18.5',date:'2026-12-08',summary:'Reporting period: 1–7 December 2026'}}];
  const html=widenMenus(menu,records);
  assert.equal(html.match(/class="group mega"/g).length,3,'Our work, Air quality and About become wide panels');
  assert.ok(html.includes('<summary>More</summary><div class="submenu"><a href="/x">X</a>'),'a dropdown added in the admin under another name is unchanged');
  assert.ok(html.includes('The researchers, writers and organisers')&&html.includes('href="/contact"'),'About has descriptions and a contact card');
  assert.ok(html.includes('<small>Young people in public debate</small>'),'area descriptions carry no project counts');
  assert.ok(html.includes('#Won &lt;b&gt;')&&html.includes('href="/won"'),'the latest won campaign, escaped');
  assert.ok(html.includes('18.5 <span>')&&html.includes('1–7 December 2026')&&!html.includes('40.0'),'the newest air bulletin');
  assert.equal(widenMenus(menu,[]).match(/mega-feature/g).length,1,'without records only the About card, which needs none, is shown');
});

test('the Publications panel groups articles by thematic area, without counts, with formats and the latest article',async()=>{
  const {widenMenus}=await import('../menu-panels.mjs');
  const menu='<details class="group"><summary>Publications</summary><div class="submenu"><a href="/articles">Articles</a><a href="/videos">Videos</a></div></details>';
  const records=[1,2].map(i=>({slug:'a'+i,live:{kind:'article',title:'Air '+i,topic:'air-quality',date:'2026-12-0'+i}}))
    .concat({slug:'ed',live:{kind:'article',title:'Opinion & more',topic:'editorial',date:'2026-12-05'}});
  const html=widenMenus(menu,records);
  const topics=html.match(/<div class="mega-topics" role="group" aria-label="Thematic areas">([\s\S]*?)<\/div>/)[1];
  assert.ok(!html.includes('>Thematic areas<'),'no visible Thematic areas label');
  assert.deepEqual([...topics.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m=>m[1]).slice(0,2),['Public Accountability','Economic, Social &amp; Cultural Rights'],'the thematic areas, in order');
  assert.equal(topics.match(/<strong>/g).length,8);
  assert.ok(!topics.includes('<small>'),'no article counts');
  assert.ok(html.includes('href="/articles?topic=air-quality"'),'an area opens its filtered articles');
  assert.ok(html.includes('href="/library?q=Sunday%20Chat"'),'an area without articles opens a library search');
  assert.ok(html.includes('<div class="mega-formats" role="group" aria-label="Publication formats"><a href="/articles">Articles</a><a href="/videos">Videos</a></div>'),'the menu links become the formats');
  assert.ok(html.includes('Opinion &amp; more'),'the latest article, escaped');
});
