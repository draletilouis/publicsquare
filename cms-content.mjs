import { parse, parseFragment } from 'parse5';
import { generatedPages } from './focus-areas.mjs';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { db, transaction, audit } from './cms-db.mjs';
import { problem } from './http-utils.mjs';

const root = new URL('./', import.meta.url);
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const fingerprint = source => createHash('sha256').update(source).digest('hex');
const excluded = new Set(['script', 'style', 'svg', 'form', 'button', 'select', 'textarea', 'iframe']);
export async function pageIds() {
  return ['site-layout', ...(await readdir(new URL('content/', root))).filter(f => /^[a-z0-9-]+\.html$/.test(f)).map(f => f.slice(0, -5))];
}
async function sourceFor(id) {
  if (!(await pageIds()).includes(id)) throw problem('Page not found.', 404);
  return readFile(new URL(id === 'site-layout' ? 'layout.html' : `content/${id}.html`, root), 'utf8');
}
export function extract(source, shared = false) {
  const tree = shared ? parse(source, { sourceCodeLocationInfo: true }) : parseFragment(source, { sourceCodeLocationInfo: true });
  const fields = [];
  const title = !shared && source.match(/^<!-- (.*?) -->/);
  if (title) fields.push({ id: 'page-title', kind: 'title', label: 'Browser title', value: title[1], start: 0, end: title[0].length });
  function visit(node, path, context = '', blocked = false) {
    const tag = node.tagName;
    blocked ||= excluded.has(tag) || (shared && tag === 'head');
    if (blocked) return;
    if (tag && /^h[1-6]$/.test(tag)) context = tag.toUpperCase();
    const location = node.sourceCodeLocation;
    if (node.nodeName === '#text' && location && node.value.trim() && !/\{\{/.test(node.value)) {
      fields.push({ id: path + ':text', kind: 'text', label: context || node.parentNode?.tagName || 'Text', value: node.value, start: location.startOffset, end: location.endOffset });
    }
    for (const attr of node.attrs || []) {
      if (!['href', 'src', 'alt'].includes(attr.name) || !['a', 'img'].includes(tag)) continue;
      const loc = location?.attrs?.[attr.name];
      if (loc) fields.push({ id: path + ':' + attr.name, kind: attr.name, label: attr.name === 'alt' ? 'Image description' : attr.name === 'src' ? 'Image' : 'Link destination', value: attr.value, start: loc.startOffset, end: loc.endOffset, attribute: attr.name });
    }
    (node.childNodes || []).forEach((child, i) => visit(child, path + '.' + i, context, blocked));
  }
  visit(tree, 'n');
  return fields;
}
export function applyFields(source, values = {}, shared = false) {
  const edits = extract(source, shared).filter(f => Object.hasOwn(values, f.id)).sort((a, b) => b.start - a.start);
  for (const field of edits) {
    const value = escape(values[field.id]);
    const replacement = field.attribute ? `${field.attribute}="${value}"` : field.kind === 'title' ? `<!-- ${value} -->` : value;
    source = source.slice(0, field.start) + replacement + source.slice(field.end);
  }
  return source;
}
export async function effectiveSource(id, source) {
  const record = db.prepare('SELECT live, source_hash FROM cms_pages WHERE id = ?').get(id);
  if (!record?.live) return source;
  // A template change must be reviewed in the editor before old field offsets are reused.
  if (record.source_hash !== fingerprint(source)) return source;
  return applyFields(source, JSON.parse(record.live), id === 'site-layout');
}
export async function pageDetail(id) {
  const source = await sourceFor(id);
  const record = db.prepare('SELECT * FROM cms_pages WHERE id = ?').get(id);
  const sourceHash = fingerprint(source);
  const stale = !!record && record.source_hash !== sourceHash;
  const draft = record && !stale ? JSON.parse(record.draft) : {};
  const live = record && !stale && record.live ? JSON.parse(record.live) : null;
  return {
    id, version: record?.version || 0, sourceHash, stale,
    title: id === 'site-layout' ? 'Header, navigation and footer' : source.match(/^<!-- (.*?) -->/)?.[1] || id,
    fields: extract(source, id === 'site-layout').map(({ start, end, attribute, ...field }) => ({ ...field, value: draft[field.id] ?? field.value })),
    state: !record ? 'Original' : stale ? 'Template changed — review required' : !live ? 'Draft' : JSON.stringify(draft) === JSON.stringify(live) ? 'Published' : 'Unpublished changes',
    revisions: db.prepare('SELECT id, version, action, actor, created FROM page_revisions WHERE page_id = ? ORDER BY id DESC LIMIT 30').all(id)
  };
}
function validUrl(value, image, names) {
  if (/[\u0000-\u001f\\]/.test(value) || value.startsWith('//')) return false;
  // A page link may point at a section of that page or carry a filter: {{page:projects}}#civic-education,
  // {{page:articles}}?topic=air-quality.
  const page = value.match(/^\{\{page:([a-z0-9-]+)\}\}(?:\?[a-z0-9-]+=[a-z0-9-]+)?(?:#[a-z0-9-]+)?$/);
  if (page) return !image && names.includes(page[1]);
  if (value.startsWith('{{root}}')) return /^\{\{root\}\}assets\/[a-z0-9/_.-]+$/i.test(value) && !value.includes('..');
  if (/\{\{|\}\}/.test(value)) return false;
  if (/^https?:\/\//i.test(value)) { try { const url = new URL(value); return !url.username && !url.password; } catch { return false; } }
  if (!image && /^(mailto:|tel:|#)/i.test(value)) return true;
  return /^\/(?:assets|media|pages)\/[a-z0-9/_.-]+(?:#[a-z0-9-]+)?$/i.test(value) && !value.includes('..') || !image && (value === '/' || /^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:[?#][^\s<>]*)?$/i.test(value));
}
export async function savePage(id, input, actor) {
  if(db.prepare('SELECT id FROM content_records WHERE source_key = ?').get(id)) throw problem('Edit this publication in the Content library.',409);
  const source = await sourceFor(id), hash = fingerprint(source);
  if (input.sourceHash !== hash) throw problem('The template changed. Reload before saving.', 409);
  if (!['save', 'publish', 'unpublish', 'restore'].includes(input.action)) throw problem('Choose a valid editing action.');
  const fields = extract(source, id === 'site-layout'), allowed = new Map(fields.map(f => [f.id, f]));
  let values = input.values;
  if (input.action === 'restore') {
    const revision = db.prepare('SELECT values_json FROM page_revisions WHERE id = ? AND page_id = ?').get(input.revisionId, id);
    if (!revision) throw problem('Revision not found.', 404);
    values = JSON.parse(revision.values_json);
  }
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw problem('Page fields are required.');
  const names = [...await pageIds(), ...generatedPages];
  const clean = {};
  for (const [key, value] of Object.entries(values)) {
    const field = allowed.get(key);
    if (!field || typeof value !== 'string' || value.length > (field.kind === 'text' ? 20000 : 2000)) throw problem('An editable field is invalid. Reload the page.');
    if (/\{\{|\}\}/.test(value) && !['href', 'src'].includes(field.kind)) throw problem('Template markers cannot be entered as page text.');
    if (field.kind === 'title' && (!value.trim() || value.includes('--'))) throw problem('Enter a valid browser title.');
    if (['href', 'src'].includes(field.kind) && !validUrl(value, field.kind === 'src', names)) throw problem('Use an existing page, a media path, or a valid web address.');
    clean[key] = value;
  }
  transaction(() => {
    const old = db.prepare('SELECT * FROM cms_pages WHERE id = ?').get(id);
    if ((old?.version || 0) !== input.version) throw problem('Another editor saved this page. Reload before saving.', 409);
    const version = (old?.version || 0) + 1, now = new Date().toISOString();
    const draft = JSON.stringify(clean);
    const live = input.action === 'publish' ? draft : input.action === 'unpublish' || old?.source_hash !== hash ? null : old?.live || null;
    const published = input.action === 'publish' ? now : old?.published || null;
    db.prepare('INSERT INTO cms_pages(id,version,source_hash,draft,live,updated,published) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,source_hash=excluded.source_hash,draft=excluded.draft,live=excluded.live,updated=excluded.updated,published=excluded.published')
      .run(id, version, hash, draft, live, now, published);
    db.prepare('INSERT INTO page_revisions(page_id,version,values_json,action,actor,created) VALUES (?,?,?,?,?,?)').run(id, version, draft, input.action, actor, now);
    audit(actor, 'page.' + input.action, id);
  });
  return pageDetail(id);
}
export async function previewSource(id, values) {
  const source = await sourceFor(id);
  // Validation is also performed for previews, without touching the database.
  const fields = extract(source, id === 'site-layout');
  const clean = {};
  const names = [...await pageIds(), ...generatedPages];
  for (const f of fields) if (Object.hasOwn(values || {}, f.id)) {
    const v = values[f.id];
    if (typeof v !== 'string' || v.length > 20000 || /\{\{|\}\}/.test(v) && !['href', 'src'].includes(f.kind)) throw problem('Invalid preview content.');
    if (['href', 'src'].includes(f.kind) && !validUrl(v, f.kind === 'src', names)) throw problem('Invalid link or image address.');
    clean[f.id] = v;
  }
  return applyFields(source, clean, id === 'site-layout');
}
