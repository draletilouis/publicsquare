import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { resolve, dirname, sep } from 'node:path';
import { createHash } from 'node:crypto';

const directory = resolve(process.argv[2] || 'var/wix-sync/2026-12-12');
const assets = JSON.parse(await readFile(resolve(directory, 'assets.json'), 'utf8'));
const root = resolve('assets/wix'), outcomes = [];
await mkdir(root, { recursive: true });
let cursor = 0;
async function worker() {
  while (cursor < assets.length) {
    const asset = assets[cursor++], target = resolve('.' + asset.path);
    if (!target.startsWith(root + sep) || new URL(asset.url).hostname !== 'static.wixstatic.com') throw Error('Unexpected asset target/source');
    try {
      let bytes;
      try { await stat(target); bytes = await readFile(target); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        const response = await fetch(asset.url, { signal: AbortSignal.timeout(45000) });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw Error('Image download failed: ' + response.status);
        bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length > 25000000 || !bytes.length) throw Error('Invalid image size');
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, bytes);
      }
      outcomes.push({ ...asset, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    } catch (error) { outcomes.push({ ...asset, error: String(error) }); }
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
await writeFile(resolve(directory, 'asset-downloads.json'), JSON.stringify(outcomes, null, 2) + '\n');
console.log(JSON.stringify({ total: outcomes.length, downloaded: outcomes.filter(r => !r.error).length, bytes: outcomes.reduce((n,r) => n + (r.bytes || 0), 0), failures: outcomes.filter(r => r.error) }));
if (outcomes.some(r => r.error)) process.exitCode = 1;
