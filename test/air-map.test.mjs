import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

test('map import preserves valid high/zero readings, quarantines invalid coordinates and rejects changed originals',async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'psea-air-map-test-'));
  try{
    const source=resolve(dir,'snapshot');await mkdir(source);
    const csv='Latitude,Longitude,PM 2.5,Timestamp\n0,32,10,\n0.3,32.5,700,2026-01-01T10:00:00.000\n300,500,25,\n0.3,32.5,,\n,,,\n';
    await writeFile(resolve(source,'source.csv'),csv);
    await writeFile(resolve(source,'manifest.json'),JSON.stringify({source:{sha256:'fixture'},created:'2026-12-08',entries:[{file:'sample.csv',contributor:'Sample',selected:'archive',archive:{path:'source.csv',sha256:createHash('sha256').update(csv).digest('hex')}}]}));
    const run=()=>spawnSync(process.execPath,['scripts/import-air-map.mjs',source],{cwd:resolve(import.meta.dirname,'..'),env:{...process.env,CMS_DATA_DIR:dir},encoding:'utf8'});
    const imported=run();assert.equal(imported.status,0,imported.stderr);
    const published=await readFile(resolve(dir,'air-map','published.json'),'utf8'),data=JSON.parse(published);
    assert.deepEqual(data.collections[0].readings,[[0,32,10,''],[0.3,32.5,700,'2026-01-01T10:00:00.000']]);
    assert.equal(data.timezone,null);assert.deepEqual(data.quality,{invalidCoordinates:1,missingMeasurements:1,emptyRows:1});
    await writeFile(resolve(source,'source.csv'),csv+'changed');const rejected=run();assert.notEqual(rejected.status,0);assert.match(rejected.stderr,/Checksum mismatch/);
    assert.equal(await readFile(resolve(dir,'air-map','published.json'),'utf8'),published,'failed import preserves the published snapshot');
  }finally{assert.ok(dir.startsWith(resolve(tmpdir())+sep+'psea-air-map-test-'));await rm(dir,{recursive:true,force:true});}
});
