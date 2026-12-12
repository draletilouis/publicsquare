import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {airVersion,publicAirData} from './air-store.mjs';

let cached;
export async function publishedMap(){
  const version=await airVersion();if(cached?.version===version)return cached;
  const data=await publicAirData(),bytes=Buffer.from(JSON.stringify(data));
  if(data.schema!==1||!Array.isArray(data.collections))throw Error('Unsupported map dataset');
  cached={version,data,bytes,gzip:gzipSync(bytes),etag:'W/"'+createHash('sha256').update(bytes).digest('hex')+'"'};
  return cached;
}
export async function handleAirMap(route,req,res){
  if(route!=='/api/air-map'&&!route.startsWith('/api/air-map/download/'))return false;
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'}).end();return true;}
  try{
    const snapshot=await publishedMap();
    if(route==='/api/air-map'){
      res.setHeader('Cache-Control','public, max-age=60, must-revalidate');res.setHeader('ETag',snapshot.etag);res.setHeader('Vary','Accept-Encoding');
      if(req.headers['if-none-match']===snapshot.etag){res.writeHead(304).end();return true;}
      const useGzip=/(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding']||'');
      const bytes=useGzip?snapshot.gzip:snapshot.bytes;if(useGzip)res.setHeader('Content-Encoding','gzip');
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Content-Length':bytes.length}).end(req.method==='HEAD'?undefined:bytes);return true;
    }
    const file=route.match(/^\/api\/air-map\/download\/([a-z0-9]+\.csv)$/)?.[1],collection=snapshot.data.collections.find(c=>c.file===file);
    if(!collection){res.writeHead(404).end('Dataset not found');return true;}
    const quote=value=>{let text=String(value??'');if(typeof value==='string'&&/^[=+\-@\t\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
    const csv='Latitude,Longitude,PM2.5,Recorded local time (timezone unconfirmed)\r\n'+collection.readings.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
    res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="'+file+'"','Content-Length':Buffer.byteLength(csv),'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:csv);return true;
  }catch(error){
    console.error('Air map dataset unavailable:',error.message);
    res.writeHead(503,{'Content-Type':'application/json','Retry-After':'60'}).end(req.method==='HEAD'?undefined:JSON.stringify({error:'Map readings are temporarily unavailable. Please try again shortly.'}));return true;
  }
}
