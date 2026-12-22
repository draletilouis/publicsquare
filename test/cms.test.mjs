import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';

const directory = await mkdtemp(resolve(tmpdir(), 'psea-test-'));
process.env.CMS_DATA_DIR = resolve(directory, 'unit');
const { pageIds, pageDetail, previewSource, savePage, effectiveSource } = await import('../cms-content.mjs');
const { db } = await import('../cms-db.mjs');
const { DatabaseSync } = await import('node:sqlite');
let child;
after(async () => {
  if (child && child.exitCode === null && child.signalCode === null) { const exited = new Promise(r => child.once('exit', r)); child.kill(); await exited; }
  db.close();
  assert.ok(directory.startsWith(resolve(tmpdir()) + sep + 'psea-test-'));
  await rm(directory, { recursive: true, force: true });
});
const valuesOf = detail => Object.fromEntries(detail.fields.map(f => [f.id, f.value]));

test('all imported pages and the shared layout have valid editable fields', async () => {
  const ids = await pageIds();
  assert.ok(ids.length >= 81);
  for (const id of ids) {
    const page = await pageDetail(id);
    const preview = await previewSource(id, valuesOf(page));
    assert.ok(preview.includes('<'), id);
    assert.equal(new Set(page.fields.map(f => f.id)).size, page.fields.length, id);
  }
});

test('drafts, publishing, conflicts, revisions, unpublishing and template drift', async () => {
  const original = await readFile(new URL('../content/about.html', import.meta.url), 'utf8');
  const page = await pageDetail('about');
  const heading = page.fields.find(f => f.kind === 'text' && f.value === 'About Public Square');
  assert.ok(heading);
  const values = valuesOf(page); values[heading.id] = 'A new organisation heading';
  const draft = await savePage('about', { action: 'save', sourceHash: page.sourceHash, version: 0, values }, 'test@example.test');
  assert.equal(await effectiveSource('about', original), original);
  await assert.rejects(savePage('about', { action: 'publish', sourceHash: page.sourceHash, version: 0, values }, 'test'), { status: 409 });
  const live = await savePage('about', { action: 'publish', sourceHash: page.sourceHash, version: draft.version, values }, 'test');
  assert.match(await effectiveSource('about', original), /A new organisation heading/);
  assert.equal(await effectiveSource('about', original + '\n<!-- changed -->'), original + '\n<!-- changed -->');
  values[heading.id] = '<script>alert("injected")</script>';
  const preview = await previewSource('about', values);
  assert.ok(preview.includes('&lt;script&gt;'));
  assert.ok(!preview.includes('<script>alert'));
  const restored = await savePage('about', { action: 'restore', sourceHash: page.sourceHash, version: live.version, revisionId: draft.revisions[0].id }, 'test');
  assert.ok(restored.revisions.some(r => r.action === 'restore'));
  await savePage('about', { action: 'unpublish', sourceHash: page.sourceHash, version: restored.version, values: valuesOf(restored) }, 'test');
  assert.equal(await effectiveSource('about', original), original);
});

test('script destinations and template injection are rejected', async () => {
  const page = await pageDetail('about'), values = valuesOf(page);
  const link = page.fields.find(f => f.kind === 'href');
  values[link.id] = 'javascript:alert(1)';
  await assert.rejects(previewSource('about', values), /Invalid link/);
  values[link.id] = '{{page:not-a-real-page}}';
  await assert.rejects(savePage('about', { action: 'save', version: page.version, sourceHash: page.sourceHash, values }, 'test'), /valid web address/);
});

test('backup creates a readable SQLite snapshot and manifest', async () => {
  await mkdir(resolve(process.env.CMS_DATA_DIR, 'map-migration'), { recursive: true });
  await writeFile(resolve(process.env.CMS_DATA_DIR, 'map-migration', 'test-original.csv'), 'Latitude,Longitude,PM2.5\n0,32,10\n');
  const destination = resolve(directory, 'backups');
  const result = spawnSync(process.execPath, ['scripts/backup.mjs', destination], {
    cwd: resolve(import.meta.dirname, '..'), env: process.env, encoding: 'utf8'
  });
  assert.equal(result.status, 0, result.stderr);
  const path = result.stdout.trim().replace('Backup written to ', '');
  assert.ok(path.startsWith(destination + sep));
  const snapshot = new DatabaseSync(resolve(path, 'cms.sqlite'), { readOnly: true });
  assert.ok(snapshot.prepare('SELECT count(*) AS count FROM page_revisions').get().count >= 4);
  snapshot.close();
  const manifest = JSON.parse(await readFile(resolve(path, 'manifest.json'), 'utf8'));
  assert.equal(manifest.database, 'cms.sqlite');
  assert.ok(manifest.directories.includes('map-migration'));
  assert.equal(await readFile(resolve(path, 'map-migration', 'test-original.csv'), 'utf8'), 'Latitude,Longitude,PM2.5\n0,32,10\n');
});

for(const mode of ['development','production'])test('HTTP admin workflow protects private APIs and publishes real pages ('+mode+')', async t => {
  let ownedChild;
  t.after(async()=>{if(ownedChild&&ownedChild.exitCode===null&&ownedChild.signalCode===null){const stopped=new Promise(r=>ownedChild.once('exit',r));ownedChild.kill();await stopped;}});
  const portServer = createServer();
  await new Promise(r => portServer.listen(0, '127.0.0.1', r));
  const port = portServer.address().port;
  await new Promise(r => portServer.close(r));
  const base = 'http://127.0.0.1:' + port;
  const httpDirectory=resolve(directory,'http-'+mode);
  const mapDirectory=resolve(httpDirectory,'air-map');
  await mkdir(mapDirectory,{recursive:true});
  await writeFile(resolve(mapDirectory,'published.json'),JSON.stringify({schema:1,collections:[{file:'sample.csv',contributor:'A public contributor',readings:[[0,32,10,'=test']]}]}));
  async function startServer() {
  child = spawn(process.execPath, ['server.mjs'], {
    cwd: resolve(import.meta.dirname, '..'),
    env: { ...process.env, NODE_ENV: mode, PUBLIC_ORIGIN: mode==='production'?base.replace('http:','https:'):'', REDIRECT_HOSTS: 'old.example.org', PORT: String(port), CMS_DATA_DIR: httpDirectory, ADMIN_SETUP_TOKEN: 'test-only-bootstrap-token' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  ownedChild=child;
  let output = '';
  await new Promise((resolveReady, reject) => {
    const timeout = setTimeout(() => reject(Error('Server startup timed out: ' + output)), 15000);
    child.stdout.on('data', chunk => { output += chunk; if (output.includes('is open at')) { clearTimeout(timeout); resolveReady(); } });
    child.stderr.on('data', chunk => { output += chunk; });
    child.once('exit', code => { clearTimeout(timeout); reject(Error('Server exited: ' + code + ' ' + output)); });
  });
  }
  await startServer();
  let cookie = '', csrf = '';
  async function request(path, body, withCsrf = true) {
    const headers = { Cookie: cookie, Origin: mode==='production'?base.replace('http:','https:'):base };
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; if (withCsrf) headers['X-CSRF-Token'] = csrf; }
    const res = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }
  assert.equal((await request('/healthz')).status, 200);
  if (mode === 'production') {
    const { request: httpRequest } = await import('node:http');
    const withHost = (path, host, method = 'GET') => new Promise((resolveResponse, reject) => {
      const req = httpRequest(base + path, { method, headers: { Host: host } }, res => {
        res.resume(); resolveResponse({ status: res.statusCode, headers: { get: name => res.headers[name] } });
      }); req.on('error', reject); req.end();
    });
    const oldAddress = await withHost('/articles?q=air', 'old.example.org');
    const shortcut = await withHost('/', 'admin.127.0.0.1:' + port);
    assert.equal(shortcut.status, 301);
    assert.equal(shortcut.headers.get('location'), base.replace('http:', 'https:') + '/admin/');
    const shortcutWrite = await withHost('/api/admin/login', 'admin.127.0.0.1:' + port, 'POST');
    assert.equal(shortcutWrite.status, 403);
    assert.equal(oldAddress.status, 301);
    assert.equal(oldAddress.headers.get('location'), base.replace('http:', 'https:') + '/articles?q=air');
    const unknownHost = await withHost('/', 'unknown.example.org');
    assert.equal(unknownHost.status, 403);
    const oldWrite = await withHost('/api/admin/login', 'old.example.org', 'POST');
    assert.equal(oldWrite.status, 403);
  }
  for(const [legacy,target] of [['/index.html','/'],['/pages/index.html','/'],['/pages/contact.html','/contact'],['/contact.html','/contact'],['/contact/','/contact'],['/map/index.html','/map'],['/pages/articles.html?q=air','/articles?q=air']]){
    const redirect=await request(legacy);assert.equal(redirect.status,301,legacy);assert.equal(redirect.headers.get('location'),target);
  }
  const home=(await request('/')).data;
  assert.equal(home.match(/<meta name="description"/g)?.length,1);
  assert.ok(home.includes('property="og:title"'));
  if(mode==='production'){
    const data=JSON.parse(home.split('<script type="application/ld+json">')[1].split('</script>')[0]);
    assert.deepEqual(data['@graph'].map(x=>x['@type']),['Organization','WebSite']);
    assert.equal(data['@graph'][1].url,base.replace('http:','https:')+'/');
  }
  assert.ok(home.includes('href="/contact"'));assert.ok(home.includes('href="/"'));
  assert.ok(!/href="(?:\.\.\/|\/pages\/|pages\/)?[a-z0-9-]+\.html/.test(home),'homepage navigation and story cards use clean URLs');
  for(const [legacy,current] of Object.entries({
    '/news/kampala-breathes-campaign.':'/kampala-breathes',
    '/news/the-kampala-airwatch-project/':'/kampala-airwatch',
    '/news/the-portable-monitor-borrowing-programme':'/portable-monitors',
    '/news/airtrack-premium-uganda-pilot':'/airtrack-premium-uganda-pilot',
    '/news/art-and-activism':'/art-and-activism',
    '/news/greenlyf-network-mubs-collaboration':'/greenlyf-mubs',
    '/team-4/':'/team','/contact-3':'/contact','/team-4':'/team','/news':'/projects',
    '/news-bulletins':'/bulletins','/s-projects-side-by-side':'/about'
  })) {
    const moved=await request(legacy+'?source=search');
    assert.equal(moved.status,301);
    assert.equal(moved.headers.get('location'),current+'?source=search');
    assert.equal((await request(current)).status,200);
  }
  for(const removed of ['/blog/categories/public-accountabilty','/blog/categories/climate-justice','/blog/tags/cleanair','/blog/hashtags/utlheist','/blog/page/2']){const gone=await request(removed);assert.equal(gone.status,410,removed);assert.ok(gone.data.includes('href="/articles"'));}
  assert.equal((await request('/blog')).headers.get('location'),'/articles');
  const contact=await request('/contact');assert.equal(contact.status,200);assert.ok(contact.data.includes('/assets/site.css'));
  assert.equal((await request('/articles')).status,200);
  const sheets=await request('/fact-sheets');
  assert.equal(sheets.status,200);
  assert.match(sheets.data,/<h1>Fact Sheets<\/h1>/);
  assert.match(sheets.data,/href="\/assets\/images\/images-2266aab3d.png" download=/);
  assert.match((await request('/air-data-guide')).data,/href="\/fact-sheets"/);
  assert.equal((await request('/assets/images/images-2266aab3d.png')).headers.get('content-type'),'image/png');
  assert.equal((await request('/map')).status,200);
  assert.ok((await request('/air-quality-map')).data.includes('src="/map"'));
  if(mode==='production')assert.ok(contact.data.includes('rel="canonical" href="'+base.replace('http:','https:')+'/contact"'));
  // Public assets can revalidate, but HTML, CMS data and drafts stay private.
  assert.equal(contact.headers.get('cache-control'),'no-store');
  const css = await fetch(base+'/assets/site.css');
  assert.equal(css.status,200);
  assert.match(css.headers.get('cache-control'),/must-revalidate/);
  const tag = css.headers.get('etag');
  assert.ok(tag);
  await css.arrayBuffer();
  const cached = await fetch(base+'/assets/site.css',{headers:{'If-None-Match':tag}});
  assert.equal(cached.status,304);
  assert.equal((await cached.arrayBuffer()).byteLength,0);
  const manifest = await readFile(new URL('../web-images/manifest.json',import.meta.url),'utf8')
    .then(JSON.parse).catch(error=>{if(error.code!=='ENOENT') throw error; return {};});
  const [path] = Object.keys(manifest);
  if (path) {
    const source = await readFile(new URL('..'+path, import.meta.url));
    const original = await fetch(base+path,{headers:{Accept:'image/webp'}});
    assert.deepEqual(Buffer.from(await original.arrayBuffer()),source);
    const headers = {Accept:'image/webp,image/*','Sec-Fetch-Dest':'image'};
    const image = await fetch(base+path,{headers});
    assert.equal(image.headers.get('content-type'),'image/webp');
    assert.match(image.headers.get('vary'),/Sec-Fetch-Dest/);
    assert.notEqual(image.headers.get('etag'),original.headers.get('etag'));
    assert.ok((await image.arrayBuffer()).byteLength < source.length);
    const conditionalImage = await fetch(base+path,{headers:{...headers,'If-None-Match':image.headers.get('etag')}});
    assert.equal(conditionalImage.status,304);
    const headImage = await fetch(base+path,{method:'HEAD',headers});
    assert.equal(headImage.headers.get('content-length'),image.headers.get('content-length'));
    const legacy = await fetch(base+path,{headers:{...headers,Accept:'image/webp;q=0, image/jpeg'}});
    assert.deepEqual(Buffer.from(await legacy.arrayBuffer()),source);
  }
  const head=await fetch(base+'/contact',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
  for(const [path,status] of [['/missing-public-page',404],['/news/nonexistent',404],['/members-area/old/profile',410]]){
    const missing=await request(path);
    assert.equal(missing.status,status);
    assert.match(missing.data,/href="\/team"/);
    assert.equal(missing.headers.get('x-robots-tag'),'noindex');
  }
  assert.doesNotMatch((await request('/about')).data,/href="\/events"/);
  const publicMap=(await request('/sitemap.xml')).data;
  for(const path of ['/morning-archive','/author-draleti-louis','/author-joe-m-watema','/author-owomugisha-julian-tabaro','/author-pamoja-public-square-ea']){
    assert.ok(!publicMap.includes(path+'</loc>'));
    assert.match((await request(path)).data,/content="noindex, follow"/);
  }
  assert.match(publicMap,/\/author-asiimwe-benedicta<\/loc>/);
  const mapData=await request('/api/air-map');assert.equal(mapData.status,200);assert.equal(mapData.data.collections[0].readings[0][0],0);
  assert.equal((await request('/api/air-map',{})).status,405);
  const download=await request('/api/air-map/download/sample.csv');assert.equal(download.status,200);assert.ok(download.data.includes("'=test"));
  assert.equal((await request('/api/air-map/download/missing.csv')).status,404);
  const conditional=await fetch(base+'/api/air-map',{headers:{'If-None-Match':mapData.headers.get('etag')}});assert.equal(conditional.status,304);
  const savedMap=await readFile(resolve(mapDirectory,'published.json'),'utf8');
  await writeFile(resolve(mapDirectory,'published.json'),'invalid dataset');
  const preserved=await request('/api/air-map');assert.equal(preserved.status,200,'database publications are independent of the old bootstrap file');
  await writeFile(resolve(mapDirectory,'published.json'),savedMap);
  assert.equal((await request('/api/air-map')).status,200);
  assert.equal((await request('/api/admin/pages')).status, 401);
  assert.equal((await request('/api/editorial')).status, 401);
  assert.equal((await request('/editor/')).status, 303);
  assert.equal((await request('/api/admin/setup', { email: 'owner@example.test', password: 'a-long-test-password', token: 'wrong' })).status, 403);
  const owner = await request('/api/admin/setup', { email: 'owner@example.test', password: 'a-long-test-password', token: 'test-only-bootstrap-token' });
  assert.equal(owner.status, 200); csrf = owner.data.csrf;
  assert.match(owner.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.equal((await request('/api/admin/pages')).status, 200);
  assert.equal((await request('/api/admin/air/contributors',{name:'CSRF check'},false)).status,403);
  const contributorResult=await request('/api/admin/air/contributors',{name:'Reusable monitor contributor'});assert.equal(contributorResult.status,200);
  const contributorId=contributorResult.data.savedId;
  const airDraft=await request('/api/admin/air/draft',{mode:'new',title:'Private collection',contributorId,units:'ug/m3',base64:Buffer.from('Latitude,Longitude,PM2.5\n0.3,32.5,17\n300,32.5,20\n').toString('base64'),filename:'test.csv'});
  assert.equal(airDraft.status,200);assert.equal(airDraft.data.draft.report.rejected,1);
  const airId=airDraft.data.id,previewId=airDraft.data.draft.id;
  assert.ok(!(await request('/api/air-map')).data.collections.some(c=>c.title==='Private collection'));
  assert.ok((await request('/api/admin/air/preview/'+previewId)).data.preview);
  assert.equal((await request('/api/admin/air/action',{id:airId,version:airDraft.data.version,action:'publish',reviewed:false})).status,400);
  assert.equal((await request('/api/admin/air/action',{id:airId,version:airDraft.data.version,action:'publish',reviewed:true})).status,200);
  assert.ok((await request('/api/air-map')).data.collections.some(c=>c.title==='Private collection'));
  assert.equal((await request('/api/admin/logout', {}, false)).status, 403);
  const page = (await request('/api/admin/pages/about')).data;
  const values = valuesOf(page);
  const heading = page.fields.find(f => f.value === 'About Public Square');
  values[heading.id] = 'Published by the admin';
  const draft = await request('/api/admin/pages/about', { action: 'save', version: page.version, sourceHash: page.sourceHash, values });
  assert.equal(draft.status, 200);
  assert.ok(!(await request('/about')).data.includes('Published by the admin'));
  const preview = await request('/api/admin/pages/about/preview', { values });
  assert.equal(preview.status, 200); assert.ok(preview.data.html.includes('Published by the admin'));
  assert.equal((await request('/api/admin/pages/about', { action: 'publish', version: draft.data.version, sourceHash: page.sourceHash, values })).status, 200);
  assert.ok((await request('/about')).data.includes('Published by the admin'));
  assert.equal((await request('/api/admin/media', { name: 'bad.html', content: Buffer.from('<html>bad</html>').toString('base64') })).status, 400);
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZWQAAAAASUVORK5CYII=';
  const upload = await request('/api/admin/media', { name: 'sample.png', content: png });
  assert.equal(upload.status, 201);
  assert.equal(upload.data.mime,'image/png');assert.equal(upload.data.bytes,Buffer.from(png,'base64').length);
  const author=await request('/api/admin/content',{action:'publish',draft:{kind:'author',slug:'author-upload-test',title:'Uploaded portrait author',cover:upload.data.url}});
  assert.equal(author.status,200);
  assert.equal((await request(upload.data.url)).headers.get('content-type'), 'image/png');
  const publication = await request('/api/admin/content', { action: 'publish', draft: { kind: 'article', slug:'cms-integration-article', title: 'CMS integration article', authorId: author.data.id, cover:upload.data.url, date: '2026-12-08', summary: 'An isolated integration test.', bodyHtml: '<p>Article body.</p><figure><img src="'+upload.data.url+'" alt="Uploaded image"></figure>' } });
  assert.equal(publication.status, 200);
  const articleHtml=(await request('/cms-integration-article')).data;
  assert.ok(articleHtml.includes('Uploaded portrait author'));assert.ok(articleHtml.includes(upload.data.url));
  assert.equal((await request('/api/admin/content')).data.find(r=>r.id===publication.data.id).authorId,author.data.id);
  assert.equal((await request('/' + publication.data.slug)).status, 200);
  const renamed=await request('/api/admin/content',{id:publication.data.id,version:publication.data.version,action:'publish',draft:{...publication.data.draft,slug:'cms-integration-article-renamed'}});
  assert.equal(renamed.status,200);
  const oldAddress=await request('/pages/cms-integration-article.html');
  assert.equal(oldAddress.status,301);assert.equal(oldAddress.headers.get('location'),'/cms-integration-article-renamed');
  assert.equal((await request('/post/cms-integration-article')).status,301);
  assert.equal((await request('/cms-integration-article')).headers.get('location'),'/cms-integration-article-renamed');
  assert.equal((await request('/cms-integration-article-renamed')).status,200);
  assert.equal((await request('/admin/content/')).status,200);
  assert.ok((await request('/api/admin/media')).data.some(item=>item.bundled),'the media picker includes imported files');
  assert.equal((await request('/api/admin/logout', {})).status, 200);
  assert.equal((await request('/api/admin/pages')).status, 401);
  assert.equal((await request('/api/admin/air/preview/'+previewId)).status,401,'draft preview requires authentication');
  assert.ok((await request('/about')).data.includes('Published by the admin'));
  const login = await request('/api/admin/login', { email: 'owner@example.test', password: 'a-long-test-password' });
  assert.equal(login.status, 200); csrf = login.data.csrf;
  assert.equal((await request('/api/admin/setup', { email: 'another@example.test', password: 'a-long-test-password', token: 'test-only-bootstrap-token' })).status, 403);
  assert.ok((await request('/api/admin/activity')).data.some(item => item.action === 'page.publish'));
  const site=(await request('/api/admin/site/site')).data;
  // Warm both inventories and the compressed public page before mutations.
  await request('/api/admin/pages');
  await request('/');
  const siteValue={...site.draft,name:'Managed organisation',description:'A managed footer'};
  const sitePreview=await request('/api/admin/site-preview',{key:'site',value:siteValue});assert.equal(sitePreview.status,200);assert.ok(sitePreview.data.html.includes('Managed organisation'));
  assert.ok(!(await request('/')).data.includes('Managed organisation'),'preview does not publish settings');
  assert.equal((await request('/api/admin/site/site',{action:'publish',version:site.version,value:siteValue})).status,200);
  assert.ok((await request('/')).data.includes('A managed footer'));
  const external=new DatabaseSync(resolve(httpDirectory,'cms.sqlite'));
  try {
    const row=external.prepare('SELECT live FROM site_documents WHERE key=?').get('site');
    const value={...JSON.parse(row.live),description:'Updated through another database connection'};
    external.prepare('UPDATE site_documents SET live=? WHERE key=?').run(JSON.stringify(value),'site');
    assert.ok((await request('/')).data.includes(value.description),'external commits invalidate public HTML and gzip');
    assert.equal((await fetch(base+'/api/admin/pages')).status,401,'a warm inventory still requires authentication');
  } finally {external.close();}
  const seo=(await request('/api/admin/site/seo')).data;
  assert.equal((await request('/api/admin/site/seo',{action:'publish',version:seo.version,value:{...seo.draft,pages:[{path:'/pages/about.html',noindex:true},{path:'/team',canonical:'https://example.org/team'}],redirects:[{from:'/events',to:'/contact'},{from:'/old-contact',to:'/pages/contact.html'}]}})).status,200);
  assert.equal((await request('/old-contact')).headers.get('location'),'/contact');const sitemap=await request('/sitemap.xml');assert.equal(sitemap.status,200);assert.doesNotMatch(sitemap.data,/\/(team|events)<\/loc>/);assert.match(sitemap.data,/\/contact<\/loc>/);assert.ok(!sitemap.data.includes('/pages/'));assert.ok(!sitemap.data.includes('.html'));assert.ok(!sitemap.data.includes('/about</loc>'),'legacy noindex settings still match clean URLs');
  for(const path of ['/topic-cleanair','/about-original','/video-the-ship-is-sinking','/events'])assert.ok(!sitemap.data.includes(path+'</loc>'),path+' stays out of the sitemap');assert.match(sitemap.data,/\/videos<\/loc>/);const duplicate='/the-cost-of-looking-away-how-tolerance-and-the-erosion-of-punishment-are-undoing-uganda-';assert.ok(!sitemap.data.includes(duplicate+'1</loc>'));assert.ok(sitemap.data.includes(duplicate+'2</loc>'));const topic=(await request('/topic-cleanair')).data;assert.equal(topic.match(/<meta name="robots" content="([^"]+)"/)?.[1],'noindex, follow');assert.match((await request(duplicate+'1')).data,new RegExp('rel="canonical" href="[^"]*'+duplicate+'2"'));assert.doesNotMatch((await request('/videos')).data,/name="robots"/);
  assert.equal((await request('/api/inquiries',{name:'Inbox test',email:'sender@example.test',message:'An isolated contact enquiry.'})).status,201);
  const enquiries=(await request('/api/admin/enquiries')).data;assert.equal(enquiries.length,1);
  assert.equal((await request('/api/admin/enquiries',{id:enquiries[0].id,version:0,status:'handled',assignee:'owner',note:'Reviewed'})).status,200);
  const invitation=await request('/api/admin/users',{action:'invite',email:'editor@example.test',role:'editor'});assert.equal(invitation.status,200);
  assert.equal((await request('/api/admin/accept-access',{token:invitation.data.token,password:'a-long-editor-password'})).status,200);
  assert.equal((await request('/api/admin/accept-access',{token:invitation.data.token,password:'a-long-editor-password'})).status,400);
  const editorLogin=await request('/api/admin/login',{email:'editor@example.test',password:'a-long-editor-password'});csrf=editorLogin.data.csrf;
  assert.equal((await request('/api/admin/session')).data.user.role,'editor');
  assert.equal((await request('/api/admin/users')).status,403);assert.equal((await request('/api/admin/enquiries')).status,403);
  assert.equal((await request('/api/admin/site/site',{action:'publish',version:site.version+1,value:siteValue})).status,403);
  const editorDraft=await request('/api/admin/content',{action:'save',draft:{kind:'article',slug:'editor-review-test',title:'Editor draft',summary:'A draft for review',author:'Editor',date:'2026-12-11',bodyHtml:'<p>Draft body</p>'}});assert.equal(editorDraft.status,200);
  assert.equal((await request('/api/admin/content',{action:'publish',id:editorDraft.data.id,version:editorDraft.data.version,draft:editorDraft.data.draft})).status,403);
  assert.equal((await request('/api/admin/tasks',{id:editorDraft.data.id,version:editorDraft.data.version,kind:'review'})).status,200);
  const ownerLogin=await request('/api/admin/login',{email:'owner@example.test',password:'a-long-test-password'});csrf=ownerLogin.data.csrf;
  const stopped = new Promise(r => child.once('exit', r)); child.kill(); await stopped;
  await startServer();
  assert.equal((await request('/api/admin/pages')).status, 200, 'the session survives restart');
  assert.ok((await request('/about')).data.includes('Published by the admin'));
  assert.equal((await request(upload.data.url)).status, 200, 'uploaded files survive restart');
  assert.ok((await request('/api/air-map')).data.collections.some(c=>c.title==='Private collection'),'published map data survives restart');
  const shutdown=new Promise(r=>child.once('exit',r));child.kill();await shutdown;
});
