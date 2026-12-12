import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
const directory=await mkdtemp(resolve(tmpdir(),'psea-cache-test-'));
process.env.CMS_DATA_DIR=directory;
const {db}=await import('../cms-db.mjs');
const {databaseCache}=await import('../database-cache.mjs');
after(async()=>{db.close();await rm(directory,{recursive:true,force:true});});
const change=()=>db.prepare('INSERT INTO audit(actor,action,target,created) VALUES (?,?,?,?)').run('test','changed','cache','now');

test('cache coalesces work and observes both same-process and external database commits',async()=>{
  const cached=databaseCache({enabled:true});let calls=0;
  const build=async()=>String(++calls);
  assert.deepEqual(await Promise.all([cached('page',build),cached('page',build)]),['1','1']);
  change();assert.equal(await cached('page',build),'2');
  const other=new DatabaseSync(resolve(directory,'cms.sqlite'));
  try{other.prepare('INSERT INTO audit(actor,action,target,created) VALUES (?,?,?,?)').run('external','publish','page','now');}finally{other.close();}
  assert.equal(await cached('page',build),'3');
});

test('in-flight renders cannot repopulate invalidated entries; failures are retried',async()=>{
  const cached=databaseCache({enabled:true});let release;
  const old=cached('page',()=>new Promise(r=>{release=r;}));
  await Promise.resolve();change();
  assert.equal(await cached('page',()=>'new'),'new');release('old');
  assert.equal(await old,'old');assert.equal(await cached('page',()=>assert.fail('stale entry')),'new');
  await assert.rejects(cached('bad',()=>{throw Error('render failed');}),/render failed/);
  assert.equal(await cached('bad',()=>'recovered'),'recovered');
});

test('cache bounds memory and disables reuse for development',async()=>{
  const cached=databaseCache({enabled:true,maxEntries:2,maxBytes:5});let calls=0;
  const build=()=>{calls++;return '123';};
  await cached('a',build);await cached('b',build);await cached('a',build);assert.equal(calls,3);
  const dev=databaseCache({enabled:false});await dev('a',build);await dev('a',build);assert.equal(calls,5);
});
