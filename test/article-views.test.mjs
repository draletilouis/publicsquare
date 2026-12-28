import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const dir=await mkdtemp(resolve(tmpdir(),'psea-views-'));
process.env.CMS_DATA_DIR=dir;
process.env.PUBLIC_ORIGIN='https://publicsquareea.org';
const {db}=await import('../cms-db.mjs');
const {handleViews}=await import('../article-views.mjs');
const {databaseCache}=await import('../database-cache.mjs');
const {loadTemplates}=await import('../render.mjs');
after(async()=>{db.close();await rm(dir,{force:true,recursive:true});});

test('published articles have persistent counters without invalidating the page cache',async()=>{
  const templates=await loadTemplates();
  const articles=db.prepare("SELECT id,slug FROM content_records WHERE kind='article' AND live IS NOT NULL").all();
  const {id,slug}=articles[0];
  const archive=await templates.render('articles.html');
  for(const item of articles){
    const label='data-view-count="'+item.slug+'"';
    assert.ok(archive.includes(label),item.slug);
    const page=await templates.render(item.slug+'.html');
    assert.ok(page.includes(label)&&page.includes('/assets/article-views.js'),item.slug);
  }
  function request(path='',method='GET',headers={}){
    const req={method,headers:{origin:process.env.PUBLIC_ORIGIN,'x-article-view':'1',...headers}};
    const res={setHeader(k,v){this[k]=v},writeHead(status){this.status=status;return this},end(data){this.body=data&&JSON.parse(data)}};
    handleViews('/api/article-views'+(path?'/'+path:''),req,res);
    return res;
  }
  const cache=databaseCache({enabled:true});
  await cache('article',()=> 'cached');
  assert.equal(request().body[slug],0);
  assert.equal(request(slug,'POST',{origin:'https://example.com'}).status,403);
  assert.equal(request('missing','POST').status,404);
  assert.equal(request(slug,'POST',{'user-agent':'Googlebot'}).body.views,0);
  const first=request(slug,'POST');
  assert.equal(first.body.views,1);
  assert.ok(first['Set-Cookie'].includes('Path=/api/article-views/'+slug+'; Max-Age=1800'));
  assert.equal(request(slug,'POST',{cookie:first['Set-Cookie'].split(';')[0]}).body.views,1);
  assert.equal(request(slug,'POST').body.views,2);
  assert.equal(request().body[slug],2);
  assert.equal(request().body[articles[1].slug],0);
  assert.equal(await cache('article',()=> 'miss'),'cached');
  const other=new DatabaseSync(resolve(dir,'cms.sqlite'),{readOnly:true});
  try{assert.equal(other.prepare('SELECT views FROM article_views WHERE article_id=?').get(id).views,2)}finally{other.close()}
  db.prepare("UPDATE content_records SET slug='renamed-article' WHERE id=?").run(id);
  assert.equal(await cache('article',()=> 'new'),'new');
  assert.equal(request('renamed-article').body.views,2);
  db.prepare('UPDATE content_records SET live=NULL WHERE id=?').run(id);
  assert.equal(request('renamed-article','POST').status,404);
  assert.equal(request().body['renamed-article'],undefined);
});

