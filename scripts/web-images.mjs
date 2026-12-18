import sharp from 'sharp';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';

const manifest = {};
let before = 0, after = 0;
sharp.cache(false);
for (const relative of await readdir('assets', { recursive: true })) {
  const name = relative.replaceAll('\\', '/');
  if (!/^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:jpe?g|png)$/i.test(name)) continue;
  const input = await readFile(join('assets', name));
  if (input.length < 96 * 1024) continue;
  const image = sharp(input);
  const meta = await image.metadata();
  if (meta.pages > 1 || meta.width > 16383 || meta.height > 16383) continue;
  const encoded = await image.rotate().webp({ quality: 86, effort: 4, lossless: meta.format === 'png' }).toBuffer();
  if (encoded.length >= input.length * 0.9) continue;
  const file = join('web-images', name + '.webp');
  await mkdir(dirname(file), {recursive: true});
  await writeFile(file, encoded);
  manifest['/assets/' + name] = createHash('sha256').update(input).digest('hex');
  before += input.length;
  after += encoded.length;
}
await mkdir('web-images', {recursive:true});
await writeFile('web-images/manifest.json', JSON.stringify(manifest));
console.log({ variants: Object.keys(manifest).length, before, after });
