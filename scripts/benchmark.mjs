// Real HTTP requests against an isolated, reusable CMS fixture. Never uses production accounts.
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {request} from 'node:http';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';

const args=Object.fromEntries(process.argv.slice(2).map(a=>{const i=a.indexOf('=');return [a.slice(2,i),a.slice(i+1)];}));
const fixture=resolve(args.fixture||'var/performance-fixture');
process.env.CMS_DATA_DIR=fixture;
await mkdir(resolve(fixture,'air-map'),{recursive:true});
try {await copyFile(resolve('var/air-map/published.json'),resolve(fixture,'air-map/published.json'),1);} catch(e) {if(e.code!=='EEXIST')throw e;}
const {ensureContent,contentRecords}=await import('../content-store.mjs');
const {ensureAir,publicAirData}=await import('../air-store.mjs');
const {loadTemplates}=await import('../render.mjs');
const {db}=await import('../cms-db.mjs');
await ensureContent();await ensureAir();
const files=(await loadTemplates()).files;
const map=await publicAirData();
const cookieToken='ab'.repeat(32),id='performance-benchmark-owner';
db.prepare('INSERT OR IGNORE INTO users(id,email,password,created,role) VALUES (?,?,?,?,?)').run(id,'benchmark@example.test','unused', '2026-01-01T00:00:00Z','owner');
db.prepare('INSERT OR REPLACE INTO sessions(token,user_id,csrf,expires) VALUES (?,?,?,?)').run(createHash('sha256').update(cookieToken).digest('hex'),id,'benchmark-csrf',Date.now()+3600000);
const fixtureInfo={publications:(await contentRecords()).length,collections:map.collections.length,readings:map.collections.reduce((n,c)=>n+c.readings.length,0)};
db.close();
const routes=[...files.map(f=>f==='index.html'?'/':'/'+f.slice(0,-5)),'/sitemap.xml','/api/map-settings','/api/air-map',...map.collections.map(c=>'/api/air-map/download/'+c.file),...['content','pages','media','air','site','users','enquiries','email-status','tasks'].map(s=>'/api/admin/'+s)];
const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
// A stable Host keeps absolute sitemap URLs byte-identical across server ports.
const origin='https://benchmark.example';
let logs='';
const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),NODE_ENV:'production',PUBLIC_ORIGIN:origin},stdio:['ignore','pipe','pipe']});
child.stdout.on('data',s=>logs+=s);child.stderr.on('data',s=>logs+=s);
const baseline=args.compare?JSON.parse(await readFile(args.compare,'utf8')):null;
const expected=new Map(baseline?.routes.map(r=>[r.route,r])||[]);
function get(route,method='GET',encoding='identity',conditional){return new Promise((ok,fail)=>{
  const start=performance.now();
  const req=request({host:'127.0.0.1',port,path:route,method,headers:{Host:'benchmark.example','Accept-Encoding':encoding,Cookie:'__Host-psea-admin='+cookieToken,...(conditional?{'If-None-Match':conditional}:{})}},res=>{
    const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>{const elapsed=performance.now()-start,body=Buffer.concat(chunks);ok({ms:elapsed,status:res.statusCode,headers:res.headers,body,bytes:body.length,hash:createHash('sha256').update(body).digest('hex')});});
  });req.setTimeout(30000,()=>req.destroy(Error('Request timeout: '+route)));req.on('error',fail);req.end();
});}
const stats=values=>{const a=[...values].sort((a,b)=>a-b);return {medianMs:a[Math.floor(a.length/2)],p95Ms:a[Math.ceil(a.length*.95)-1],minMs:a[0],samples:a.length};};
const results=[];
try {
  for(let i=0;i<200&&!logs.includes('Public Square EA is open');i++){if(child.exitCode!==null)throw Error(logs);await new Promise(r=>setTimeout(r,50));}
  assert.ok(logs.includes('Public Square EA is open'),logs);
  if(baseline)assert.deepEqual(routes,baseline.routes.map(r=>r.route),'Route set changed; capture a new baseline for the current URL scheme.');
  for(const route of routes){
    const first=await get(route);assert.equal(first.status,200,route);
    const signature={route,status:first.status,bytes:first.bytes,hash:first.hash,type:first.headers['content-type'],cacheControl:first.headers['cache-control'],etag:first.headers.etag};
    if(expected.has(route))for(const key of ['status','bytes','hash','type','cacheControl','etag'])assert.equal(signature[key],expected.get(route)[key],route+' changed '+key);
    for(let i=0;i<2;i++)await get(route);
    const times=[];for(let i=0;i<15;i++){const r=await get(route);assert.equal(r.hash,first.hash);times.push(r.ms);}
    results.push({...signature,coldMs:first.ms,...stats(times)});
  }
  const ranked=kind=>results.filter(r=>kind==='page'?r.route==='/'||r.route.startsWith('/pages/'):r.route.startsWith('/api/')).sort((a,b)=>b.medianMs-a.medianMs);
  const targets=baseline?.targets||[ranked('page')[0].route,ranked('endpoint')[0].route];
  const focus=[];
  for(const route of targets){
    const samples=[];for(let i=0;i<80;i++){const r=await get(route);assert.equal(r.hash,results.find(r=>r.route===route).hash);samples.push(r.ms);}
    const concurrent=[],start=performance.now();let next=0;
    await Promise.all(Array.from({length:8},async()=>{while(next++<160){const r=await get(route);assert.equal(r.hash,results.find(r=>r.route===route).hash);concurrent.push(r.ms);}}));
    const concurrentMs=performance.now()-start;
    const head=await get(route,'HEAD');assert.equal(head.bytes,0);
    if(baseline)assert.equal(head.status,baseline.focus.find(r=>r.route===route).headStatus,route+' changed HEAD status');
    const gz=await get(route,'GET','gzip');
    if(baseline){const old=baseline.focus.find(r=>r.route===route);assert.equal(gz.hash,old.gzipHash,route+' changed gzip response');assert.equal(gz.bytes,old.gzipBytes);}
    focus.push({route,sequential:stats(samples),concurrency8:{...stats(concurrent),requestsPerSecond:160/(concurrentMs/1000)},headStatus:head.status,gzipBytes:gz.bytes,gzipHash:gz.hash});
  }
  const output={node:process.version,platform:process.platform,fixture:fixtureInfo,notes:'Loopback HTTP, complete response bodies, no client cache or 304s in timed requests; all routes 15 samples after 2 warmups, targets 80 sequential + 160 at concurrency 8. Cold is first request per route in a fresh server, not a fresh process per route.',targets,routes:results,focus};
  await mkdir('benchmarks',{recursive:true});await writeFile(args.out||'benchmarks/latest.json',JSON.stringify(output,null,2)+'\n');
  console.log(JSON.stringify({fixture:fixtureInfo,slowestPages:ranked('page').slice(0,5),slowestEndpoints:ranked('endpoint').slice(0,5),focus},null,2));
} finally {child.kill();}
