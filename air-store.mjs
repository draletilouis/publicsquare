import {randomUUID,createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {db,dataDirectory,transaction,audit} from './cms-db.mjs';
import {problem} from './http-utils.mjs';
const Papa=createRequire(import.meta.url)('./assets/vendor/papaparse/papaparse.js');
db.exec(`CREATE TABLE IF NOT EXISTS air_contributors(id TEXT PRIMARY KEY,name TEXT NOT NULL,version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS air_collections(id TEXT PRIMARY KEY,version INTEGER NOT NULL,draft_id TEXT,live_id TEXT);
CREATE TABLE IF NOT EXISTS air_revisions(id TEXT PRIMARY KEY,collection_id TEXT NOT NULL,metadata TEXT NOT NULL,report TEXT NOT NULL,readings TEXT NOT NULL,actor TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS air_settings(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL,quality TEXT NOT NULL);`);
let initialization;
const text=(value,max)=>String(value||'').trim().slice(0,max);
function getCollection(id){const c=db.prepare('SELECT * FROM air_collections WHERE id=?').get(id);if(!c)throw problem('Collection not found.',404);return c;}
function revision(id){const r=db.prepare('SELECT * FROM air_revisions WHERE id=?').get(id);if(!r)throw problem('Revision not found.',404);return {...r,metadata:JSON.parse(r.metadata),report:JSON.parse(r.report),readings:JSON.parse(r.readings)};}
function addRevision(collectionId,metadata,report,readings,actor){const id=randomUUID();db.prepare('INSERT INTO air_revisions VALUES (?,?,?,?,?,?,?)').run(id,collectionId,JSON.stringify(metadata),JSON.stringify(report),JSON.stringify(readings),actor,new Date().toISOString());return id;}
export function ensureAir(){return initialization||=initialize().catch(e=>{initialization=null;throw e;});}
async function initialize(){
  if(db.prepare('SELECT id FROM air_settings').get())return;
  let seed;try{seed=JSON.parse(await readFile(resolve(dataDirectory,'air-map','published.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  transaction(()=>{
    if(db.prepare('SELECT id FROM air_settings').get())return;
    db.prepare('INSERT INTO air_settings VALUES (1,1,?)').run(JSON.stringify(seed?.quality||{}));
    for(const c of seed?.collections||[]){const contributor=randomUUID(),id=randomUUID();db.prepare('INSERT INTO air_contributors VALUES (?,?,1)').run(contributor,c.contributor);db.prepare('INSERT INTO air_collections VALUES (?,1,NULL,NULL)').run(id);const rev=addRevision(id,{title:c.file,contributorId:contributor,file:c.file,timezone:'unconfirmed',note:'Imported preserved archive',originals:[],acknowledged:true},{accepted:c.readings.length,rejected:0,duplicates:0,issues:[],seed:true},c.readings,'migration');db.prepare('UPDATE air_collections SET draft_id=?,live_id=? WHERE id=?').run(rev,rev,id);}
  });
}
export async function airLibrary(){await ensureAir();const contributors=db.prepare('SELECT * FROM air_contributors ORDER BY name').all();const collections=db.prepare('SELECT * FROM air_collections').all().map(c=>{const d=revision(c.draft_id),live=c.live_id?revision(c.live_id):null;return {id:c.id,version:c.version,title:d.metadata.title,contributorId:d.metadata.contributorId,count:d.readings.length,state:!live?'Draft':c.live_id===c.draft_id?'Published':'Unpublished changes'};});return {contributors,collections};}
export async function airDetail(id){await ensureAir();const c=getCollection(id),d=revision(c.draft_id);const history=db.prepare('SELECT id,metadata,report,actor,created FROM air_revisions WHERE collection_id=? ORDER BY rowid DESC').all(id).map(r=>({...r,metadata:JSON.parse(r.metadata),report:JSON.parse(r.report)}));return {...c,draft:{id:d.id,metadata:d.metadata,report:d.report},history};}
export async function saveContributor(input,actor){await ensureAir();const name=text(input.name,160);if(!name)throw problem('Enter a contributor name.');const id=input.id||randomUUID();transaction(()=>{const old=db.prepare('SELECT version FROM air_contributors WHERE id=?').get(id);if(input.id&&!old)throw problem('Contributor not found.',404);if((old?.version||0)!==Number(input.version||0))throw problem('Contributor changed. Refresh and try again.',409);db.prepare('INSERT INTO air_contributors VALUES (?,?,1) ON CONFLICT(id) DO UPDATE SET name=excluded.name,version=air_contributors.version+1').run(id,name);db.prepare('UPDATE air_settings SET version=version+1').run();audit(actor,'air.contributor',id);});return {...await airLibrary(),savedId:id};}
const aliases={lat:['Latitude','latitude','lat','LAT'],lng:['Longitude','longitude','lng','lon','LON','LONG'],pm:['PM 2.5','PM2.5','PM_2_5','pm2_5','pm25','PM25','pm_2_5'],time:['Timestamp','timestamp','Time','time','DateTime','datetime','Date','date','Recorded local time (timezone unconfirmed)']};
export function parseAirCsv(csv,mapping={}){
  let readings=[],rejected=0,empty=0,duplicates=0,total=0,missingTime=0,over500=0;const issues=[],seen=new Set();let columns;
  Papa.parse(csv.replace(/^\uFEFF/,''),{header:true,dynamicTyping:false,skipEmptyLines:true,step(result){
    total++;if(total>1200000)throw problem('The CSV has too many rows. Split it into smaller files.');
    if(!columns){columns={};for(const [key,names]of Object.entries(aliases))columns[key]=mapping[key]!==undefined?mapping[key]:result.meta.fields.find(h=>names.includes(h));if(!columns.lat||!columns.lng||!columns.pm)throw problem('Columns not recognized. Choose latitude, longitude and PM2.5 columns.');}
    const row=result.data;if(Object.values(row).every(v=>!String(v??'').trim())){empty++;return;}
    let reason=result.errors.length?'Malformed CSV row':'';const values=['lat','lng','pm'].map(k=>String(row[columns[k]]??'').trim());const [lat,lng,pm]=values.map(Number);
    if(values.some(v=>!v)||![lat,lng,pm].every(Number.isFinite))reason='Missing or nonnumeric coordinate/concentration';else if(Math.abs(lat)>90||Math.abs(lng)>180)reason='Coordinate outside valid bounds';else if(pm<0)reason='Negative PM2.5';
    if(reason){rejected++;if(issues.length<20)issues.push({row:total+1,reason});return;}
    if(readings.length>=200000)throw problem('Limit each upload to 200,000 valid readings.');
    const time=text(columns.time?row[columns.time]:'',120);if(!time)missingTime++;if(pm>500)over500++;
    const value=[lat,lng,pm,time],key=JSON.stringify(value);if(seen.has(key))duplicates++;seen.add(key);readings.push(value);
  }});
  if(!columns)throw problem('The CSV contains no data rows.');
  return {readings,report:{accepted:readings.length,rejected,empty,duplicates,missingTime,over500,issues,columns}};
}
export async function saveAirDraft(input,actor){
  await ensureAir();const old=input.id?getCollection(input.id):null;
  if(input.units!=='ug/m3')throw problem('Confirm that PM2.5 values are in µg/m³. Convert other units before uploading.');
  if(old&&old.version!==Number(input.version))throw problem('This collection changed. Reload before uploading.',409);
  if(!['new','append','replace','metadata'].includes(input.mode)||(!old&&input.mode!=='new'))throw problem('Choose a new collection, append or replacement.');
  if(old&&input.mode==='new')throw problem('Use New collection for a separate collection.');
  const base=old?revision(old.draft_id):null;
  const metadata={title:text(input.title,200),contributorId:input.contributorId,timezone:'unconfirmed',note:text(input.note,1000),file:base?.metadata.file||'dataset'+randomUUID().replaceAll('-','')+'.csv',originals:base?.metadata.originals||[],acknowledged:false};
  if(!metadata.title||!db.prepare('SELECT id FROM air_contributors WHERE id=?').get(metadata.contributorId))throw problem('Add a collection title and choose a contributor.');
  let readings=base?.readings||[],report=base?.report||{},original;
  if(input.mode!=='metadata'){
    if(input.base64!==undefined&&(typeof input.base64!=='string'||input.base64.length>33333336||input.base64.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(input.base64)))throw problem('Choose a valid CSV upload.');
    const bytes=input.base64!==undefined?Buffer.from(input.base64,'base64'):typeof input.content==='string'?Buffer.from(input.content):Buffer.alloc(0);
    if(!bytes.length||bytes.length>25000000)throw problem('Upload a CSV of up to 25 MB.');
    const parsed=parseAirCsv(bytes.toString('utf8'),input.mapping);if(!parsed.readings.length)throw problem('No valid readings found. Correct the CSV before saving.');
    readings=input.mode==='append'?[...readings,...parsed.readings]:parsed.readings;if(readings.length>300000)throw problem('Limit a collection to 300,000 readings. Create another collection.');
    let overlap=0;if(input.mode==='append'){const prior=new Set(base.readings.map(r=>JSON.stringify(r)));overlap=parsed.readings.filter(r=>prior.has(JSON.stringify(r))).length;}
    report={...parsed.report,overlap,total:readings.length,mode:input.mode};
    const id=randomUUID()+'.csv';original={id,name:text(input.filename,200),sha256:createHash('sha256').update(bytes).digest('hex')};
    metadata.originals=input.mode==='append'?[...metadata.originals,original]:[original];
    await mkdir(resolve(dataDirectory,'air-map','originals'),{recursive:true});await writeFile(resolve(dataDirectory,'air-map','originals',id),bytes,{flag:'wx'});
  }
  const id=old?.id||randomUUID();transaction(()=>{const fresh=old?getCollection(id):null;if((fresh?.version||0)!==Number(input.version||0))throw problem('This collection changed. Reload before saving.',409);if(!old)db.prepare('INSERT INTO air_collections VALUES (?,0,NULL,NULL)').run(id);const rev=addRevision(id,metadata,report,readings,actor);db.prepare('UPDATE air_collections SET version=version+1,draft_id=? WHERE id=?').run(rev,id);audit(actor,'air.draft',id);});return airDetail(id);
}
export async function airAction(input,actor){await ensureAir();transaction(()=>{
  const c=getCollection(input.id);if(c.version!==Number(input.version))throw problem('This collection changed. Reload before continuing.',409);
  if(input.action==='publish'){
    const d=revision(c.draft_id);if(!d.readings.length)throw problem('This collection has no validated readings.');
    if(!input.reviewed)throw problem('Confirm that you reviewed validation, attribution and public locations.');
    db.prepare('UPDATE air_collections SET live_id=draft_id,version=version+1 WHERE id=?').run(c.id);
  }else if(input.action==='unpublish')db.prepare('UPDATE air_collections SET live_id=NULL,version=version+1 WHERE id=?').run(c.id);
  else if(input.action==='restore'){
    const r=revision(input.revisionId);if(r.collection_id!==c.id)throw problem('Revision belongs to another collection.');
    const id=addRevision(c.id,{...r.metadata,note:'Restored: '+r.metadata.note},r.report,r.readings,actor);db.prepare('UPDATE air_collections SET draft_id=?,version=version+1 WHERE id=?').run(id,c.id);
  }else throw problem('Unknown dataset action.');
  db.prepare('UPDATE air_settings SET version=version+1').run();audit(actor,'air.'+input.action,c.id);
});return airDetail(input.id);}
export async function publicAirData(previewId){await ensureAir();const settings=db.prepare('SELECT * FROM air_settings').get();const rows=db.prepare('SELECT * FROM air_collections').all(),preview=previewId?revision(previewId):null;const contributors=new Map(db.prepare('SELECT * FROM air_contributors').all().map(c=>[c.id,c.name]));const collections=[];
  for(const c of rows){const id=preview?.collection_id===c.id?preview.id:c.live_id;if(!id)continue;const r=revision(id);collections.push({file:r.metadata.file,title:r.metadata.title,contributorId:r.metadata.contributorId,contributor:contributors.get(r.metadata.contributorId)||'Community contributor',readings:r.readings});}
  return {schema:1,version:settings.version,preview:!!preview,source:'Published community monitoring collections',timezone:null,quality:JSON.parse(settings.quality),collections};
}
export async function airVersion(){await ensureAir();return db.prepare('SELECT version FROM air_settings').get().version;}
