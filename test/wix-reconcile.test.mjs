import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { ricosHtml, sourceText, publicationDate, wixMediaUrl } from '../wix-content.mjs';

const directory = await mkdtemp(resolve(tmpdir(), 'psea-wix-test-'));
process.env.CMS_DATA_DIR = directory;
const { contentRecords, saveContent, cleanContent } = await import('../content-store.mjs');
const { db } = await import('../cms-db.mjs');
const { wixSnapshot, reconcileWixSnapshot } = await import('../wix-reconcile.mjs');
const { authorName, contentPage } = await import('../content-render.mjs');
const { plainText } = await import('../rich-text.mjs');
after(async () => { db.close(); assert.ok(directory.startsWith(resolve(tmpdir()) + sep + 'psea-wix-test-')); await rm(directory, { recursive: true, force: true }); });

test('all 43 Wix article bylines and all project texts match the preserved source snapshot', async () => {
  const records = await contentRecords();
  assert.equal(wixSnapshot.records.filter(r => r.draft.kind === 'article').length, 43);
  for (const source of wixSnapshot.records) {
    const record = records.find(r => r.slug === source.draft.slug);
    assert.ok(record?.live, source.draft.slug);
    cleanContent(record.live, true);
    assert.equal(authorName(record.live, records), source.draft.author, source.draft.slug);
    assert.equal(record.live.bodyHtml, source.draft.bodyHtml, source.draft.slug);
    assert.equal(record.live.title, source.draft.title);
    assert.equal(record.live.date, source.draft.date);
    const rendered = contentPage(record.live, records).main;
    const byline = plainText(rendered.match(/<p class="byline">([\s\S]*?)<\/p>/)?.[1] || '');
    assert.ok(byline.startsWith(source.draft.author), source.draft.slug + ': rendered byline');
    const paths = new Set([record.live.cover, ...[...record.live.bodyHtml.matchAll(/src="(\/assets\/wix\/[^"?]+)"/g)].map(m => m[1])].filter(Boolean));
    for (const path of paths) assert.ok((await stat(new URL('..' + path, import.meta.url))).size > 0, path);
  }
  assert.equal(records.find(r => r.slug === 'uganda-s-economic-house-of-cards-how-stable-is-it-really').live.author, 'Herbert Abaho');
  assert.equal(records.find(r => r.slug === 'better-days-at-uganda-telecom').live.author, 'Pamoja Public Square EA');
  assert.equal(records.find(r => r.slug === 'we-should-all-defend-tiktoker-pressure-24-7-even-if-we-abhor-his-words').live.author, 'Pamoja Public Square EA');
});

test('snapshot migration is idempotent and does not replace later editorial changes', async () => {
  const records = await contentRecords(), item = records.find(r => r.slug === 'ucaii');
  const edited = await saveContent({ id: item.id, version: item.version, action: 'save', draft: { ...item.draft, title: 'An editor’s later draft' } }, 'test');
  reconcileWixSnapshot();
  const after = (await contentRecords()).find(r => r.id === item.id);
  assert.equal(after.version, edited.version);
  assert.equal(after.draft.title, 'An editor’s later draft');
  assert.equal(after.live.title, item.live.title);
  assert.equal((await contentRecords()).length, records.length);
});

test('source timestamps use Kampala dates, including late UTC publications', () => {
  assert.equal(publicationDate('2026-03-23T23:33:46.656Z'), '2026-03-24');
  assert.throws(() => publicationDate('not-a-date'));
  assert.equal(wixMediaUrl('wix:image://v1/test~mv2.jpg/photo.jpg'), 'https://static.wixstatic.com/media/test~mv2.jpg');
});

test('rich-content conversion preserves captions, links and list text, and rejects unknown nodes', () => {
  const text = value => ({ type: 'TEXT', textData: { text: value, decorations: [] } });
  const doc = { nodes: [
    { type: 'IMAGE', imageData: { image: { src: { id: 'test.jpg' } }, caption: 'Caption' }, nodes: [{ type: 'CAPTION', nodes: [text('Caption')] }] },
    { type: 'BULLETED_LIST', nodes: [{ type: 'LIST_ITEM', nodes: [{ type: 'PARAGRAPH', nodes: [text('List text')] }] }] }
  ] };
  const html = ricosHtml(doc);
  assert.equal((html.match(/Caption/g) || []).length, 2, 'once as image alt and once as caption');
  assert.ok(html.includes('<ul><li><p>List text</p></li></ul>'));
  assert.equal(sourceText(doc), 'CaptionList text');
  assert.throws(() => ricosHtml({ nodes: [{ type: 'UNSUPPORTED' }] }), /Unsupported/);
});
