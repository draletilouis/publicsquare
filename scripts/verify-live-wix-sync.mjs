import {publicationCopy} from '../publication-copy.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { parse, parseFragment } from 'parse5';
import { readingLabel } from '../reading-time.mjs';

const origin = new URL(process.argv[2]);
if (origin.protocol !== 'https:' && origin.hostname !== '127.0.0.1') throw Error('HTTPS required');
const snapshot = JSON.parse(await readFile(new URL('../content-snapshots/wix-2026-12-12.json', import.meta.url), 'utf8'));
const text = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(text).join('');
const find = (node, predicate) => predicate(node) ? node : (node.childNodes || []).map(n => find(n, predicate)).find(Boolean);
const hasClass = (node, cls) => node.attrs?.some(a => a.name === 'class' && a.value.split(/\s+/).includes(cls));
const normalize = value => value.replace(/\s+/g, ' ').trim();
const rows = [];
for (let offset = 0; offset < snapshot.records.length; offset += 4) {
  rows.push(...await Promise.all(snapshot.records.slice(offset, offset + 4).map(async source => {
    const expected = publicationCopy(source.draft);
    const response = await fetch(new URL('/' + expected.slug, origin), { signal: AbortSignal.timeout(30000) });
    const document = parse(await response.text());
    const title = normalize(text(find(document, n => n.tagName === 'h1') || {}));
    const byline = normalize(text(find(document, n => hasClass(n, 'byline')) || {}));
    const body = normalize(text(find(document, n => hasClass(n, 'prose')) || {}));
    const date = expected.date ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(expected.date + 'T12:00:00Z')) : '';
    const expectedByline = [expected.author, date, expected.kind==='article'?readingLabel(expected.bodyHtml):''].filter(Boolean).join(' · ');
    return { slug: expected.slug, status: response.status, title: title === expected.title, byline, expectedByline, authorAndDateMatch: byline === expectedByline, fullTextMatch: body === normalize(text(parseFragment(expected.bodyHtml))) };
  })));
}
const failures = rows.filter(r => r.status !== 200 || !r.title || !r.authorAndDateMatch || !r.fullTextMatch);
const media = JSON.parse(await readFile(new URL('../research/wix-audit-2026-12-12/media-checks.json', import.meta.url), 'utf8'));
const mediaRows = [];
for (let offset = 0; offset < media.length; offset += 4) {
  mediaRows.push(...await Promise.all(media.slice(offset, offset + 4).map(async expected => {
    const response = await fetch(new URL(expected.path, origin), { method: 'HEAD', signal: AbortSignal.timeout(30000) });
    return { path: expected.path, status: response.status, expectedBytes: expected.bytes, bytes: Number(response.headers.get('content-length')) };
  })));
}
const mediaFailures = mediaRows.filter(r => r.status !== 200 || r.bytes !== r.expectedBytes);
const result = { origin: origin.origin, checkedAt: new Date().toISOString(), publications: rows.length, passed: rows.length - failures.length, failures, rows, mediaFiles: media.length, mediaFailures, mediaRows };
await writeFile(new URL('../research/wix-audit-2026-12-12/live-verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ publications: rows.length, passed: result.passed, failures, mediaFiles: media.length, mediaFailures }));
if (failures.length || mediaFailures.length) process.exitCode = 1;
