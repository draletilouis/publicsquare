import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
const require=createRequire(import.meta.url),Papa=require('../assets/vendor/papaparse/papaparse.js');
const root=resolve(process.env.CMS_DATA_DIR||'var');
if(existsSync(resolve(root,'cms.sqlite'))){const database=new DatabaseSync(resolve(root,'cms.sqlite'),{readOnly:true});try{if(database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='air_settings'").get()&&database.prepare('SELECT id FROM air_settings').get())throw Error('Air quality is already managed in the database. Use Admin → Air quality to update collections.');}finally{database.close();}}
const pointer=process.argv[2]?null:JSON.parse(await readFile(resolve(root,'map-migration','latest-snapshot.json'),'utf8'));
const source=resolve(process.argv[2]||pointer.directory),manifest=JSON.parse(await readFile(resolve(source,'manifest.json'),'utf8'));
const collections=[];let invalid=0,missing=0,blank=0;
for(const entry of manifest.entries){
  const original=entry[entry.selected];if(!original?.path)throw Error('Missing original: '+entry.file);
  const path=resolve(source,original.path),rel=relative(source,path);if(rel.startsWith('..')||isAbsolute(rel))throw Error('Invalid original path');
  const bytes=await readFile(path);if(createHash('sha256').update(bytes).digest('hex')!==original.sha256)throw Error('Checksum mismatch: '+entry.file);
  const readings=[];const result=Papa.parse(bytes.toString('utf8'),{header:true,dynamicTyping:true,skipEmptyLines:true,step({data:r,errors}){
    if(errors.length)throw Error('CSV parse error: '+entry.file);
    if(Object.values(r).every(v=>v===null||String(v).trim()==='')){blank++;return;}
    const lat=r.Latitude,lng=r.Longitude,pm=r['PM 2.5'];
    if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){invalid++;return;}
    if(typeof pm!=='number'||!Number.isFinite(pm)||pm<0){missing++;return;}
    readings.push([lat,lng,pm,r.Timestamp==null?'':String(r.Timestamp)]);
  }});
  collections.push({file:entry.file,contributor:entry.contributor,sha256:original.sha256,readings});
}
const dataset={schema:1,version:manifest.source.sha256,source:'Preserved community monitor archive',publishedAt:new Date().toISOString(),sourceAcquired:manifest.acquired||manifest.created,timezone:null,quality:{invalidCoordinates:invalid,missingMeasurements:missing,emptyRows:blank},collections};
const directory=resolve(root,'air-map');await mkdir(directory,{recursive:true});
const destination=resolve(directory,'published.json');
try{const old=await readFile(destination);await writeFile(resolve(directory,'previous-'+Date.now()+'.json'),old);}catch(e){if(e.code!=='ENOENT')throw e;}
const temporary=resolve(directory,'published-'+Date.now()+'.tmp');await writeFile(temporary,JSON.stringify(dataset));await rename(temporary,destination);
console.log(JSON.stringify({collections:collections.length,readings:collections.reduce((n,c)=>n+c.readings.length,0),quality:dataset.quality}));
