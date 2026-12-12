import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { parseFragment } from 'parse5';
import { ricosHtml, sourceText, wixMediaUrl, publicationDate } from '../wix-content.mjs';

const directory = resolve(process.argv[2] || 'var/wix-sync/2026-12-12');
const load = async name => JSON.parse(await readFile(resolve(directory, name + '.json'), 'utf8'));
const [posts, metadata, cms, taxonomy] = await Promise.all(['posts', 'metadata', 'cms', 'blog-taxonomy'].map(load));
if (posts.length !== metadata.metadata.total || new Set(posts.map(p => p.id)).size !== posts.length) throw Error('Incomplete or duplicate source export');
const writers = new Map(metadata.members.map(m => [m.id, m.profile.nickname.trim()]));
const categories = new Map(taxonomy.find(t => t.name === 'categories').data.categories.map(c => [c.id, c.label]));
const tags = new Map(taxonomy.find(t => t.name === 'tags').data.tags.map(t => [t.id, t.label]));
const assets = new Map();
function media(value) {
  const url = wixMediaUrl(value);
  const extension = new URL(url).pathname.match(/\.(jpe?g|png|webp|gif|avif)$/i)?.[1]?.toLowerCase();
  if (!extension) throw Error('Image has no supported extension: ' + url);
  const path = '/assets/wix/' + createHash('sha256').update(url).digest('hex').slice(0,20) + '.' + extension;
  assets.set(url, { url, path });
  return path;
}
const knownSlugs = new Set(posts.map(p => p.slug));
function link(url, label = '') {
  // Repair an exported malformed mailto only from its explicit email label.
  if (url.startsWith('mailto:') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(label.trim())) return 'mailto:' + label.trim();
  try { const u = new URL(url); if (['publicsquareea.org','www.publicsquareea.org'].includes(u.hostname)) {
    if (u.pathname === '/') return '/' + u.search + u.hash;
    if (u.pathname.startsWith('/post/') && knownSlugs.has(u.pathname.slice(6))) return '/' + u.pathname.slice(6) + u.search + u.hash;
  } } catch {}
  return url;
}
const compact = text => text.replace(/[\s\u200b-\u200d\ufeff]/g, '');
function htmlText(html) {
  const visit = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(visit).join('');
  return visit(parseFragment(html));
}
function body(document, name) {
  const html = ricosHtml(document, { media, link });
  // Extra video-link labels may be present, but every source text run must survive.
  if (!compact(htmlText(html)).includes(compact(sourceText(document)))) throw Error('Source text was lost while converting ' + name);
  return html;
}
const records = posts.map(post => {
  const author = writers.get(post.memberId);
  if (!author) throw Error('Unresolved article writer: ' + post.memberId);
  const bodyHtml = body(post.richContent, post.slug);
  const coverImage = post.media?.wixMedia?.image || post.heroImage;
  return {
    sourceId: post.id, memberId: post.memberId, firstPublishedDate: post.firstPublishedDate, lastPublishedDate: post.lastPublishedDate,
    sourceUrl: post.url.base + post.url.path, sourceTextSha256: createHash('sha256').update(sourceText(post.richContent)).digest('hex'),
    draft: { kind: 'article', slug: post.slug, title: post.title.trim(), summary: post.excerpt.trim(), author, authorId: '', date: publicationDate(post.firstPublishedDate), bodyHtml,
      cover: coverImage ? media(coverImage.url || coverImage.id) : '', coverAlt: post.title.trim(),
      topic: (post.categoryIds || []).map(id => { if (!categories.has(id)) throw Error('Unknown category'); return categories.get(id); }).join(', '),
      tags: (post.tagIds || []).map(id => { if (!tags.has(id)) throw Error('Unknown tag'); return tags.get(id); }).join(', ') }
  };
});
const projectSlugs = {
  'fa7922d4-0220-492c-bd66-e66533227be9': 'ucaii', '79b558d0-8388-4aeb-8cfa-d32c4b7c0b6a': 'airtrack-premium-uganda-pilot',
  '2e97d605-912d-46da-8676-320a4ee964f0': 'greenlyf-mubs', 'f85b77ae-37ad-4b83-bc84-625915feb9da': 'kampala-breathes',
  '33d8450d-7006-472f-baaf-0843a6b9e576': 'portable-monitors', 'a87eaa4f-201f-41d8-b0bf-65090dea36e8': 'kampala-airwatch',
  '6e2b1aff-6dc5-45f8-84ce-bc59920d59bb': 'air-is-life', '00000000-0000-0000-0000-000000000002': 'art-and-activism'
};
const projects = cms.find(c => c.dataCollectionId === 'News');
if (projects.items.length !== projects.total) throw Error('Incomplete project export');
for (const item of projects.items) {
  const d = item.data, slug = projectSlugs[item.id];
  if (!slug || !d.reporterName?.trim()) throw Error('Project identity/byline missing');
  records.push({ sourceId: item.id, draft: { kind: 'project', slug, title: d.title.trim(), summary: d.subtitle.trim(), author: d.reporterName.trim(), authorId: '', date: d.date ? publicationDate(d.date.$date) : '', bodyHtml: body(d.articleText, slug), cover: media(d.image), coverAlt: d.title.trim() } });
}
await mkdir('content-snapshots', { recursive: true });
await writeFile('content-snapshots/wix-2026-12-12.json', JSON.stringify({ version: 1, siteId: '39bf5135-4b19-466c-a27f-d1c9c5545166', exportedDate: '2026-12-12', sourceTimezone: 'Africa/Kampala', articleCount: posts.length, projectCount: projects.items.length, records }, null, 2) + '\n');
await writeFile(resolve(directory, 'assets.json'), JSON.stringify([...assets.values()], null, 2) + '\n');
console.log(JSON.stringify({ articles: posts.length, projects: projects.items.length, assets: assets.size, writers: writers.size }));
