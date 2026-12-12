import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

// Parse the published source as text; never execute downloaded JavaScript.
const require=createRequire(import.meta.url),Papa=require('../assets/vendor/papaparse/papaparse.js');
const sourceUrl='https://www-publicsquareea-org.filesusr.com/html/9ca46a_b1db3382ebc2ac7c24ee341049b6786d.html';
const root=resolve(process.env.CMS_DATA_DIR||'var','map-migration'),resume=process.argv[2],directory=resume?resolve(resume):resolve(root,new Date().toISOString().replace(/[:.]/g,'-'));
const relativeDirectory=relative(root,directory);
if(resume&&(!relativeDirectory||relativeDirectory.startsWith('..')||isAbsolute(relativeDirectory)))throw Error('Resume directory must be inside the map-migration data directory');
await mkdir(directory,{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function download(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(resume?60000:20000)});
  if(!response.ok)return {status:response.status,url};
  let length=0;const chunks=[];
  for await(const chunk of response.body){length+=chunk.length;if(length>25000000)throw Error('Source exceeds 25 MB limit');chunks.push(chunk);}
  return {url,status:response.status,contentType:response.headers.get('content-type'),bytes:Buffer.concat(chunks)};
}
const previous=resume?JSON.parse(await readFile(resolve(directory,'manifest.json'),'utf8')):null;
const fetched=resume?{bytes:await readFile(resolve(directory,'wix-map-original.html'))}:await download(sourceUrl);
if(!fetched.bytes)throw Error('Map source download failed: '+fetched.status);
const source=fetched.bytes.toString('utf8');
const filesBlock=source.match(/const dataFiles\s*=\s*\[([\s\S]*?)\];/)?.[1];
const files=[...(filesBlock||'').matchAll(/\{\s*file:\s*"([a-z0-9]+\.csv)",\s*contributor:\s*"([^"]+)"\s*\}/g)].map(m=>({file:m[1],contributor:m[2]}));
const mirrors=JSON.parse(source.match(/const mirrors\s*=\s*(\{[\s\S]*?\});/)?.[1]||'{}');
const version=source.match(/const DATA_VERSION\s*=\s*"([^"]+)"/)?.[1];
if(!files.length||files.some(f=>!mirrors[f.file]))throw Error('Incomplete source mapping; inspect downloaded embed');
for(const url of Object.values(mirrors)){const parsed=new URL(url);if(parsed.protocol!=='https:'||!parsed.hostname.endsWith('.usrfiles.com'))throw Error('Unexpected archive host');}
await writeFile(resolve(directory,'wix-map-original.html'),fetched.bytes);
const pick=(row,keys)=>{for(const key of keys)if(row[key]!==undefined&&row[key]!==null&&row[key]!=='')return row[key];return null;};
const keys={lat:['Latitude','latitude','lat','LAT'],lng:['Longitude','longitude','lng','lon','LON','LONG'],pm:['PM 2.5','PM2.5','PM_2_5','pm2_5','pm25','PM25','pm_2_5'],ts:['Timestamp','timestamp','Time','time','DateTime','datetime','Datetime','Date','date','Recorded At','recorded_at','Created At','created_at']};
function inspect(bytes){
  const parsed=Papa.parse(bytes.toString('utf8'),{header:true,dynamicTyping:true,skipEmptyLines:true});
  const headers=parsed.meta.fields||[];
  if(!['lat','lng','pm'].every(k=>keys[k].some(h=>headers.includes(h))))throw Error('Required coordinate/PM columns missing');
  let legacyAccepted=0,valid=0,missingTime=0,outsideUganda=0,defaultCount=0,sum=0,max=null,over500=0,blankRows=0;const fingerprints=new Set();let repeatedRows=0;
  const flags={missingCoordinates:0,invalidCoordinates:0,missingPM:0,invalidPM:0,negativePM:0,zeroCoordinates:0};
  for(const row of parsed.data){
    if(Object.values(row).every(v=>v===null||v===undefined||String(v).trim()==='')){blankRows++;continue;}
    const lat=pick(row,keys.lat),lng=pick(row,keys.lng),pm=pick(row,keys.pm);
    if(lat&&lng&&pm!==null){legacyAccepted++;const value=Number(pm);if(value>=0&&value<=500){defaultCount++;sum+=value;max=max===null?value:Math.max(max,value);}if(value>500)over500++;}
    const a=Number(lat),b=Number(lng),c=Number(pm),ts=pick(row,keys.ts);
    if(ts===null)missingTime++;
    if(lat===null||lng===null)flags.missingCoordinates++;
    else if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a)>90||Math.abs(b)>180)flags.invalidCoordinates++;
    if(a===0||b===0)flags.zeroCoordinates++;
    if(pm===null)flags.missingPM++;else if(!Number.isFinite(c))flags.invalidPM++;else if(c<0)flags.negativePM++;
    if(lat===null||lng===null||pm===null||![a,b,c].every(Number.isFinite)||Math.abs(a)>90||Math.abs(b)>180||c<0)continue;
    valid++;if(a< -2||a>5||b<29||b>36)outsideUganda++;
    const fingerprint=JSON.stringify([a,b,c,ts]);if(fingerprints.has(fingerprint))repeatedRows++;fingerprints.add(fingerprint);
  }
  return {headers,rows:parsed.data.length,blankRows,nonblankRows:parsed.data.length-blankRows,flags,parseErrors:parsed.errors.length,parseErrorTypes:[...new Set(parsed.errors.map(e=>e.code))],legacyAccepted,valid,missingTime,outsideUganda,repeatedRows,over500,defaultCount,defaultSum:sum,defaultMax:max};
}
async function snapshot(item,type,url){
  try{const result=await download(url);if(!result.bytes)return result;const stats=inspect(result.bytes),relative=type+'/'+item.file;await mkdir(resolve(directory,type),{recursive:true});await writeFile(resolve(directory,relative),result.bytes);return {url,status:result.status,contentType:result.contentType,path:relative,bytes:result.bytes.length,sha256:hash(result.bytes),...stats};}
  catch(error){return {url,error:error.message,cause:error.cause?.code};}
}
const entries=new Array(files.length);let cursor=0;
async function worker(){while(cursor<files.length){const index=cursor++,item=files[index],old=previous?.entries.find(e=>e.file===item.file);const urls=['https://portable-motoring.vercel.app/'+item.file+'?v='+encodeURIComponent(version),mirrors[item.file]];const results=await Promise.allSettled(urls.map(async(url,i)=>{const saved=i?old?.archive:old?.primary;if(saved?.path){const bytes=await readFile(resolve(directory,saved.path));if(hash(bytes)!==saved.sha256)throw Error('Saved checksum mismatch');return {...saved,...inspect(bytes)};}if(old&&i===0)return saved;return snapshot(item,i?'archive':'primary',url);}));const [primary,archive]=results.map(r=>r.status==='fulfilled'?r.value:{error:String(r.reason)});entries[index]={...item,primary,archive,selected:primary.path?'primary':archive.path?'archive':null};console.log(item.file+': primary '+(primary.status||primary.error)+', archive '+(archive.status||archive.error));}}
await Promise.all(Array.from({length:4},worker));
const selected=entries.filter(e=>e.selected).map(e=>e[e.selected]);
const count=selected.reduce((n,e)=>n+e.defaultCount,0),sum=selected.reduce((n,e)=>n+e.defaultSum,0);
const manifest={created:new Date().toISOString(),source:{url:sourceUrl,path:'wix-map-original.html',sha256:hash(fetched.bytes),bytes:fetched.bytes.length,dataVersion:version},summary:{files:files.length,available:selected.length,primary:entries.filter(e=>e.selected==='primary').length,archive:entries.filter(e=>e.selected==='archive').length,rawRows:selected.reduce((n,e)=>n+e.rows,0),validRows:selected.reduce((n,e)=>n+e.valid,0),legacyAccepted:selected.reduce((n,e)=>n+e.legacyAccepted,0),defaultFilter:{pmMin:0,pmMax:500,readings:count,average:count?sum/count:null,max:count?Math.max(...selected.filter(e=>e.defaultMax!==null).map(e=>e.defaultMax)):null},missingTime:selected.reduce((n,e)=>n+e.missingTime,0),parseErrors:selected.reduce((n,e)=>n+e.parseErrors,0),outsideUganda:selected.reduce((n,e)=>n+e.outsideUganda,0),possibleRepeatedRowsWithinFiles:selected.reduce((n,e)=>n+e.repeatedRows,0)},entries};
manifest.summary.blankRows=selected.reduce((n,e)=>n+e.blankRows,0);
manifest.summary.nonblankRows=selected.reduce((n,e)=>n+e.nonblankRows,0);
manifest.summary.overDefaultMaximum=selected.reduce((n,e)=>n+e.over500,0);
manifest.summary.validationFlags=selected.reduce((totals,e)=>{for(const [key,value]of Object.entries(e.flags))totals[key]=(totals[key]||0)+value;return totals;},{});
manifest.acquired=previous?.acquired||previous?.created||manifest.created;
await writeFile(resolve(directory,'manifest.json'),JSON.stringify(manifest,null,2));
await writeFile(resolve(root,'latest-snapshot.json'),JSON.stringify({directory,manifest:'manifest.json'},null,2));
console.log(JSON.stringify({directory,summary:manifest.summary},null,2));
if(selected.length!==files.length)process.exitCode=1;
