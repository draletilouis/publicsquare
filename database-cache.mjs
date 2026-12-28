import {viewWrites} from './article-views.mjs';
import {db} from './cms-db.mjs';
import {production} from './http-utils.mjs';

// total_changes observes this connection; data_version observes commits from other
// connections (including server-side recovery tools). No stale-content time window.
const localChanges=db.prepare('SELECT total_changes() AS value');
const externalChanges=db.prepare('PRAGMA data_version');
const stamp=()=>(localChanges.get().value-viewWrites)+':'+externalChanges.get().data_version;

export function databaseCache({enabled=production,maxEntries=128,maxBytes=32*1024*1024}={}) {
  let version,bytes=0;
  const entries=new Map();
  return async (key,build) => {
    if(!enabled)return build();
    const current=stamp();
    if(version!==current){entries.clear();bytes=0;version=current;}
    const hit=entries.get(key);
    if(hit){entries.delete(key);entries.set(key,hit);return hit.promise;}
    const entry={size:0};
    entry.promise=Promise.resolve().then(build).then(value=>{
      // A publish may have happened while asynchronous rendering was in flight.
      if(version!==current||stamp()!==current||entries.get(key)!==entry){if(entries.get(key)===entry)entries.delete(key);return value;}
      entry.size=value==null?0:Buffer.byteLength(value);
      bytes+=entry.size;
      while(entries.size>maxEntries||bytes>maxBytes){const oldest=entries.keys().next().value;bytes-=entries.get(oldest).size;entries.delete(oldest);}
      return value;
    },error=>{if(entries.get(key)===entry)entries.delete(key);throw error;});
    entries.set(key,entry);
    return entry.promise;
  };
}
