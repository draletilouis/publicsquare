import { parseFragment, serialize } from 'parse5';

export const htmlEscape = value => String(value ?? '').replace(/[&<>"'{}]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','{':'&#123;','}':'&#125;'}[c]));
export function safeUrl(value, media = false) {
  if (typeof value !== 'string' || value.length > 2000 || /[\u0000-\u0020\\{}]/.test(value) || value.startsWith('//')) return false;
  if (/^https?:\/\//i.test(value)) { try { const u = new URL(value); return !u.username && !u.password; } catch { return false; } }
  if (!media && /^(mailto:|tel:|#)/i.test(value)) return true;
  return value === '/' || /^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:[?#][^\s<>]*)?$/i.test(value) || /^\/(?:assets|media|pages|post|projects)\/[a-z0-9/_.%-]+(?:#[a-z0-9-]+)?$/i.test(value) && !value.includes('..');
}
const tags = new Set('p h2 h3 h4 ul ol li blockquote strong b em i u s br a img figure figcaption table thead tbody tr td th hr pre code'.split(' '));
const discard = new Set('script style iframe object embed template form input button textarea select svg math'.split(' '));
export function sanitizeHtml(input) {
  const tree = parseFragment(String(input || ''));
  function render(node) {
    if (node.nodeName === '#text') return htmlEscape(node.value);
    const tag = node.tagName;
    if (discard.has(tag)) return '';
    const children = (node.childNodes || []).map(render).join('');
    if (!tags.has(tag)) return children;
    const attrs = Object.fromEntries((node.attrs || []).map(a => [a.name, a.value]));
    let attr = '';
    if (tag === 'a') {
      if (!safeUrl(attrs.href)) return children;
      attr = ` href="${htmlEscape(attrs.href)}" rel="noopener"`;
    }
    if (tag === 'img') {
      if (!safeUrl(attrs.src, true)) return '';
      attr = ` src="${htmlEscape(attrs.src)}" alt="${htmlEscape(attrs.alt || '')}" loading="lazy"`;
    }
    if (tag === 'figure') {
      const allowed = (attrs.class || '').split(/\s+/).filter(name => ['image-wide','image-full'].includes(name));
      if (allowed.length) attr = ` class="${allowed.join(' ')}"`;
    }
    if (['td','th'].includes(tag)) for (const key of ['colspan','rowspan']) if (/^[1-9]\d?$/.test(attrs[key])) attr += ` ${key}="${attrs[key]}"`;
    return `<${tag}${attr}>` + (['img','br','hr'].includes(tag) ? '' : children + `</${tag}>`);
  }
  return tree.childNodes.map(render).join('');
}
export function plainText(html) {
  const tree = parseFragment(String(html || ''));
  function text(n) { return n.nodeName === '#text' ? n.value : (n.childNodes || []).map(text).join(' '); }
  return text(tree).replace(/\s+/g, ' ').trim();
}
export function summaryRepeatsOpening(summary,html) {
  const normalize=value=>String(value||'').normalize('NFC').replace(/[\u200b-\u200d\ufeff]/g,'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/gu,' ').trim();
  const text=node=>node.nodeName==='#text'?node.value:node.tagName==='br'?' ':(node.childNodes||[]).map(text).join('');
  function opening(node){
    // Media captions, tables and quotations are not the article's opening copy.
    if(['figure','figcaption','table','blockquote','ul','ol'].includes(node.tagName))return '';
    if(node.tagName==='p'){const value=normalize(text(node));if(value)return value;}
    for(const child of node.childNodes||[]){const value=opening(child);if(value)return value;}
    return '';
  }
  const intro=normalize(summary),first=opening(parseFragment(html||''));
  if(!intro||!first)return false;
  if(intro===first)return true;
  const unquoted=intro.replace(/^["']|["']$/g,'').trim().replace(/[.!?]$/,'');
  if(unquoted.length>=40&&first.includes(unquoted))return true;
  const prefix=intro.replace(/(?:\.{3}|…)$/u,'').trimEnd();
  return prefix!==intro&&prefix.length>=40&&first.startsWith(prefix);
}
export function findNode(tree, predicate) {
  if (predicate(tree)) return tree;
  for (const child of tree.childNodes || []) { const match = findNode(child, predicate); if (match) return match; }
}
export const attr = (n, name) => n?.attrs?.find(a => a.name === name)?.value || '';
export const hasClass = (n, name) => attr(n, 'class').split(/\s+/).includes(name);
export function importedBody(source) {
  const tree = parseFragment(source);
  const node = findNode(tree, n => hasClass(n,'prose')) || findNode(tree, n => n.tagName === 'main') || tree;
  function remove(n) {
    n.childNodes = (n.childNodes || []).filter(c => c.tagName !== 'h1' && !['intro','interior-intro','byline','related','article-tools','reader-note','story-end'].some(cls => hasClass(c,cls)));
    n.childNodes.forEach(remove);
  }
  remove(node);
  const local = serialize(node).replaceAll('{{root}}', '/').replace(/\{\{page:([a-z0-9-]+)\}\}/g, (_, slug) => slug === 'index' ? '/' : '/pages/' + slug + '.html');
  return sanitizeHtml(local);
}
