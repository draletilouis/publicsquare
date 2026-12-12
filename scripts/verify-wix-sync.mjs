import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { contentRecords } from '../content-store.mjs';
import { db } from '../cms-db.mjs';
import { wixSnapshot } from '../wix-reconcile.mjs';
import { authorName, contentPage } from '../content-render.mjs';
import { plainText } from '../rich-text.mjs';

const records = await contentRecords(), checks = [], assets = new Set();
for (const source of wixSnapshot.records) {
  const record = records.find(r => r.slug === source.draft.slug);
  const expected = source.draft;
  if (!record?.live) throw Error('Publication missing: ' + expected.slug);
  const name = authorName(record.live, records);
  const html = contentPage(record.live, records).main;
  const byline = plainText(html.match(/<p class="byline">([\s\S]*?)<\/p>/)?.[1] || '');
  const match = name === expected.author && byline.startsWith(expected.author) && record.live.title === expected.title && record.live.bodyHtml === expected.bodyHtml && record.live.date === expected.date;
  checks.push({ kind: expected.kind, slug: expected.slug, sourceId: source.sourceId, memberId: source.memberId || '', expectedAuthor: expected.author, displayedAuthor: name, sourceDate: expected.date, displayedDate: record.live.date, match });
  if (record.live.cover) assets.add(record.live.cover);
  for (const m of record.live.bodyHtml.matchAll(/src="(\/assets\/wix\/[^"?]+)"/g)) assets.add(m[1]);
}
const media = [];
for (const path of assets) {
  const bytes = await readFile(new URL('..' + path, import.meta.url));
  media.push({ path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
}
const directory = new URL('../research/wix-audit-2026-12-12/', import.meta.url);
await mkdir(directory, { recursive: true });
const columns = ['kind','slug','sourceId','memberId','expectedAuthor','displayedAuthor','sourceDate','displayedDate','match'];
const csv = value => '"' + String(value ?? '').replaceAll('"','""') + '"';
await writeFile(new URL('author-and-content-checks.csv',directory), columns.join(',') + '\n' + checks.map(row => columns.map(c => csv(row[c])).join(',')).join('\n') + '\n');
await writeFile(new URL('media-checks.json',directory), JSON.stringify(media,null,2) + '\n');
const failures = checks.filter(c => !c.match);
const report = { snapshot: '2026-12-12', articles: checks.filter(c => c.kind === 'article').length, projects: checks.filter(c => c.kind === 'project').length, exactMatches: checks.length - failures.length, mediaFiles: media.length, failures };
await writeFile(new URL('verification.json',directory), JSON.stringify(report,null,2) + '\n');
console.log(JSON.stringify(report));
db.close();
if (failures.length) process.exitCode = 1;
