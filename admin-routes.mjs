import { readFile, mkdir, writeFile, unlink, readdir, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { db, dataDirectory, audit } from './cms-db.mjs';
import { session, needsSetup, authenticate, requireAdmin, logout } from './admin-auth.mjs';
import { pageIds, pageDetail, savePage, previewSource } from './cms-content.mjs';
import { problem, readJson, json } from './http-utils.mjs';
import { loadTemplates } from './render.mjs';
import { contentRecords, contentDetail, saveContent, cleanContent } from './content-store.mjs';
import {airLibrary,airDetail,saveContributor,saveAirDraft,airAction,publicAirData} from './air-store.mjs';
import {siteLibrary,siteDocument,saveSite,previewSite,liveSite} from './site-manager.mjs';
import {usersList,accountAction,acceptAccess,enquiries,saveEnquiry,queueContent,taskList,finishReviews,mailStatus,retryFailedMail} from './admin-operations.mjs';
import {requireOrigin} from './http-utils.mjs';
import {databaseCache} from './database-cache.mjs';
const cachedInventory=databaseCache({maxEntries:1,maxBytes:2*1024*1024});

export async function handleAdmin(route, req, res) {
  if (!['/admin','/admin/','/admin/content','/admin/content/','/admin/air','/admin/air/','/admin/manage/','/admin/access/'].includes(route) && !route.startsWith('/api/admin/')) return false;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    if (route.startsWith('/admin')) {
      if (!['GET', 'HEAD'].includes(req.method)) throw problem('Method not allowed.', 405);
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https: data:; frame-src 'self' about:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : await readFile(new URL(route.includes('/content') ? 'content-admin.html' : route.includes('/air') ? 'air-admin.html' : route.includes('/manage')?'site-admin.html':route.includes('/access')?'access-admin.html':'admin.html', import.meta.url), 'utf8'));
      return true;
    }
    if (route === '/api/admin/session' && req.method === 'GET') {
      const user = session(req);
      json(res, 200, { user: user ? { email: user.email, csrf: user.csrf,role:user.role } : null, setupRequired: needsSetup() });
      return true;
    }
    if (['/api/admin/login', '/api/admin/setup'].includes(route) && req.method === 'POST') {
      json(res, 200, await authenticate(req, res, await readJson(req), route.endsWith('/setup')));
      return true;
    }
    if(route==='/api/admin/accept-access'&&req.method==='POST'){requireOrigin(req);json(res,200,acceptAccess(await readJson(req)));return true;}
    const user = requireAdmin(req, req.method !== 'GET');
    if(user.role==='editor'){
      if(['/api/admin/users','/api/admin/enquiries','/api/admin/email-status','/api/admin/site/email','/api/admin/email-retry'].includes(route))throw problem('Administrator access required.',403);
      if(req.method==='POST'){
        if(route==='/api/admin/air/contributors')throw problem('An administrator manages contributor profiles.',403);
        if(!['/api/admin/site-preview','/api/admin/air/draft','/api/admin/media','/api/admin/logout','/api/admin/tasks'].includes(route)&&!route.endsWith('/preview')&&route!=='/api/admin/content-preview'){
          // Inspect once and make the parsed payload available to the matching handler.
          const input=await readJson(req);req.adminInput=input;
          if(!['save','restore'].includes(input.action))throw problem('Editors save drafts and submit for review; administrators publish.',403);
        }
      }
    }
    const input=()=>req.adminInput||readJson(req);
    if(route==='/api/admin/site'&&req.method==='GET'){json(res,200,siteLibrary());return true;}
    if(/^\/api\/admin\/site\/[a-z]+$/.test(route)){const key=route.split('/').at(-1);if(req.method==='GET')json(res,200,siteDocument(key));else if(req.method==='POST')json(res,200,saveSite({...await input(),key},user.email));else throw problem('Method not allowed.',405);return true;}
    if(route==='/api/admin/site-preview'&&req.method==='POST'){
      const body=await input();
      if(body.key==='map'){const mapHtml=await previewSite('map',body.value,async()=>{const {liveSite}=await import('./site-manager.mjs');const config=JSON.stringify(liveSite('map')).replaceAll('<','\\u003c');return (await readFile(new URL('map/index.html',import.meta.url),'utf8')).replace('</head>','<base href="/"><script type="application/json" id="mapDraftSettings">'+config+'</script></head>');});json(res,200,{html:mapHtml,interactiveMap:true});return true;}
      const fallback=body.key==='listings'?'articles.html':body.key==='pages'?(body.value.pages?.[0]?.slug||'about')+'.html':body.key==='people'?(body.value.partners?.length?'partners.html':'team.html'):'index.html';const file=/^(?:index|[a-z0-9-]+)\.html$/.test(body.file||'')?body.file:fallback;
      const html=await previewSite(body.key,body.value,async()=>(await loadTemplates()).render(file));json(res,200,{html:html?.replace('<head>','<head><base href="'+(file==='index.html'?'/':'/pages/')+'">')});return true;
    }
    if(route==='/api/admin/users'){if(req.method==='GET')json(res,200,usersList());else if(req.method==='POST')json(res,200,accountAction(await input(),user));else throw problem('Method not allowed.',405);return true;}
    if(route==='/api/admin/enquiries'){if(req.method==='GET')json(res,200,await enquiries());else if(req.method==='POST')json(res,200,await saveEnquiry(await input(),user.email));else throw problem('Method not allowed.',405);return true;}
    if(route==='/api/admin/email-retry'&&req.method==='POST'){json(res,200,retryFailedMail(user.email));return true;}
    if(route==='/api/admin/email-status'&&req.method==='GET'){json(res,200,mailStatus());return true;}
    if(route==='/api/admin/tasks'){if(req.method==='GET')json(res,200,taskList());else if(req.method==='POST')json(res,200,await queueContent(await input(),user));else throw problem('Method not allowed.',405);return true;}
    if(route==='/api/admin/air'&&req.method==='GET')json(res,200,await airLibrary());
    else if(route==='/api/admin/air/contributors'&&req.method==='POST')json(res,200,await saveContributor(await readJson(req),user.email));
    else if(route==='/api/admin/air/draft'&&req.method==='POST')json(res,200,await saveAirDraft(await readJson(req,35000000),user.email));
    else if(route==='/api/admin/air/action'&&req.method==='POST')json(res,200,await airAction(await input(),user.email));
    else if(/^\/api\/admin\/air\/preview\/[a-f0-9-]+$/.test(route)&&req.method==='GET')json(res,200,await publicAirData(route.split('/').at(-1)));
    else if(/^\/api\/admin\/air\/[a-f0-9-]+$/.test(route)&&req.method==='GET')json(res,200,await airDetail(route.split('/').at(-1)));
    else if (route === '/api/admin/logout' && req.method === 'POST') {
      logout(req, res); json(res, 200, { ok: true });
    } else if (route === '/api/admin/content' && req.method === 'GET') {
      const records=await contentRecords();
      json(res,200,records.map(r=>({id:r.id,kind:r.kind,slug:r.slug,title:r.draft.title,summary:r.draft.summary,updated:r.updated,url:r.url,authorId:r.draft.authorId||'',writingName:r.live?.bylineName || r.live?.title || r.draft.bylineName || r.draft.title,state:!r.live?'Draft':JSON.stringify(r.draft)===JSON.stringify(r.live)?'Published':'Unpublished changes'})));
    } else if (route === '/api/admin/content' && req.method === 'POST') {
      const body=await input();const result=await saveContent(body,user.email);if(body.action==='publish')finishReviews(result.id);json(res,200,result);
    } else if (/^\/api\/admin\/content\/[a-f0-9-]+(?:\/preview)?$/.test(route)) {
      const id=route.split('/')[4];
      if(req.method==='GET' && !route.endsWith('/preview'))json(res,200,await contentDetail(id));
      else if(req.method==='POST' && route.endsWith('/preview')) {
        const data=await readJson(req);await contentDetail(id);
        json(res,200,{html:(await loadTemplates()).preview(cleanContent(data.draft))});
      } else throw problem('Method not allowed.',405);
    } else if (route === '/api/admin/content-preview' && req.method === 'POST') {
      const data=await readJson(req);json(res,200,{html:(await loadTemplates()).preview(cleanContent(data.draft))});
    } else if (route === '/api/admin/pages' && req.method === 'GET') {
      const body=await cachedInventory('pages',async()=>{
      const managedSources=new Set((await contentRecords()).map(r=>r.sourceKey));
      for(const page of liveSite('pages')?.pages||[])managedSources.add(page.slug);
      if(liveSite('home')?.enabled)managedSources.add('index');
      if(liveSite('site'))managedSources.add('site-layout');
      const pages = [];
      for (const id of await pageIds()) {
        if(managedSources.has(id))continue;
        const detail = await pageDetail(id);
        pages.push({ id, title: detail.title, state: detail.state, fields: detail.fields.length });
      }
      return JSON.stringify(pages);
      });
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'}).end(body);
    } else if (/^\/api\/admin\/pages\/[a-z0-9-]+(?:\/preview)?$/.test(route)) {
      const id = route.split('/')[4];
      if (req.method === 'GET' && !route.endsWith('/preview')) json(res, 200, await pageDetail(id));
      else if (req.method === 'POST') {
        const input = req.adminInput||await readJson(req);
        if (route.endsWith('/preview')) {
          const source = await previewSource(id, input.values);
          const templates = await loadTemplates({ id, source });
          const html = await templates.render(id === 'site-layout' ? 'index.html' : id + '.html');
          json(res, 200, { html: html.replace('<head>', '<head><base href="' + (id === 'index' || id === 'site-layout' ? '/' : '/pages/') + '">') });
        } else json(res, 200, await savePage(id, input, user.email));
      } else throw problem('Method not allowed.', 405);
    } else if (route === '/api/admin/media' && req.method === 'GET') {
      const uploads=db.prepare('SELECT * FROM media ORDER BY created DESC').all().map(m=>({...m,url:'/media/'+m.id}));
      const bundled=[];
      for(const directory of ['images','reports'])for(const name of await readdir(new URL('assets/'+directory+'/',import.meta.url))){
        const ext=name.split('.').at(-1).toLowerCase(),mime={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf'}[ext];
        if(!mime)continue;
        const metadata=await stat(new URL('assets/'+directory+'/'+name,import.meta.url));
        bundled.push({id:'bundled-'+name,name,mime,bytes:metadata.size,url:'/assets/'+directory+'/'+name,bundled:true});
      }
      json(res,200,[...uploads,...bundled]);
    } else if (route === '/api/admin/media' && req.method === 'POST') {
      const input = await readJson(req, 15000000);
      if (typeof input.content !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(input.content)) throw problem('Choose a valid image or PDF.');
      const bytes = Buffer.from(input.content, 'base64');
      if (!bytes.length || bytes.length > 10000000) throw problem('Files must be smaller than 10 MB.');
      const magic = bytes.subarray(0, 16);
      let mime, ext;
      if (magic.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) { mime = 'image/png'; ext = 'png'; }
      else if (magic[0] === 255 && magic[1] === 216 && magic[2] === 255) { mime = 'image/jpeg'; ext = 'jpg'; }
      else if (magic.toString('ascii', 0, 4) === 'RIFF' && magic.toString('ascii', 8, 12) === 'WEBP') { mime = 'image/webp'; ext = 'webp'; }
      else if (magic.toString('ascii', 0, 5) === '%PDF-') { mime = 'application/pdf'; ext = 'pdf'; }
      else throw problem('Supported formats: JPG, PNG, WebP and PDF.');
      const id = randomUUID() + '.' + ext, directory = resolve(dataDirectory, 'uploads');
      await mkdir(directory, { recursive: true });
      const path = resolve(directory, id);
      await writeFile(path, bytes, { flag: 'wx' });
      try {
        db.prepare('INSERT INTO media(id,name,mime,bytes,created,actor) VALUES (?,?,?,?,?,?)').run(id, String(input.name || 'Upload').slice(0, 200), mime, bytes.length, new Date().toISOString(), user.email);
        audit(user.email, 'media.upload', id);
      } catch (error) { await unlink(path); throw error; }
      json(res, 201, { id, url: '/media/' + id, name: String(input.name || 'Upload').slice(0, 200), mime, bytes: bytes.length });
    } else if (route === '/api/admin/activity' && req.method === 'GET') {
      json(res, 200, db.prepare('SELECT actor,action,target,created FROM audit ORDER BY id DESC LIMIT 100').all());
    } else throw problem('Admin endpoint not found.', 404);
  } catch (error) {
    if (!error.status) throw error;
    json(res, error.status, { error: error.message });
  }
  return true;
}
export async function serveUpload(route, req, res) {
  if (!route.startsWith('/media/')) return false;
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return true; }
  const id = route.slice(7);
  if (!/^[a-f0-9-]{36}\.(jpg|png|webp|pdf)$/.test(id)) { res.writeHead(404).end(); return true; }
  const media = db.prepare('SELECT mime FROM media WHERE id = ?').get(id);
  if (!media) { res.writeHead(404).end(); return true; }
  const bytes = await readFile(resolve(dataDirectory, 'uploads', id));
  res.writeHead(200, { 'Content-Type': media.mime, 'Content-Length': bytes.length, 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'public, max-age=31536000, immutable' });
  res.end(req.method === 'HEAD' ? undefined : bytes);
  return true;
}
