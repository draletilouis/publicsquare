import { backup } from 'node:sqlite';
import { mkdir, cp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { db, dataDirectory } from '../cms-db.mjs';

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = resolve(process.argv[2] || resolve(dataDirectory, 'backups'), stamp);
await mkdir(target, { recursive: true });
await backup(db, resolve(target, 'cms.sqlite'));
for (const name of ['uploads', 'inquiries', 'map-migration', 'air-map']) {
  try { await cp(resolve(dataDirectory, name), resolve(target, name), { recursive: true }); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
await writeFile(resolve(target, 'manifest.json'), JSON.stringify({ created: new Date().toISOString(), database: 'cms.sqlite', directories: ['uploads', 'inquiries', 'map-migration', 'air-map'], note: 'Keep the matching application source revision with this backup. Files uploaded after the database snapshot may be included; database references remain consistent.' }, null, 2));
console.log('Backup written to ' + target);
db.close();
