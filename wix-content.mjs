import { htmlEscape as esc, safeUrl, sanitizeHtml } from './rich-text.mjs';

// Convert the exported document, never execute source HTML or embedded scripts.
export function wixMediaUrl(value) {
  const source = typeof value === 'string' ? value : value?.url || value?.id || '';
  if (/^https:\/\//.test(source) && safeUrl(source, true)) return source;
  const id = source.startsWith('wix:image://v1/') ? source.slice(15).split('/')[0] : source;
  if (!/^[a-z0-9_%~.-]+\.(?:jpe?g|png|webp|gif|avif)$/i.test(id)) throw Error('Unrecognized Wix image source: ' + source);
  return 'https://static.wixstatic.com/media/' + id;
}

export function ricosHtml(document, { media = wixMediaUrl, link = url => url } = {}) {
  function render(node) {
    const children = () => (node.nodes || []).map(render).join('');
    switch (node.type) {
      case 'TEXT': {
        let text = esc(node.textData?.text || '').replace(/\n/g, '<br>');
        for (const decoration of node.textData?.decorations || []) {
          const tag = { BOLD: 'strong', ITALIC: 'em', UNDERLINE: 'u', STRIKETHROUGH: 's' }[decoration.type];
          if (tag) text = `<${tag}>${text}</${tag}>`;
          if (decoration.type === 'LINK') {
            const destination = link(decoration.linkData?.link?.url || '', node.textData?.text || '');
            if (!safeUrl(destination)) throw Error('Invalid source link: ' + destination);
            text = `<a href="${esc(destination)}">${text}</a>`;
          }
          if (!['BOLD', 'ITALIC', 'UNDERLINE', 'STRIKETHROUGH', 'LINK', 'COLOR', 'FONT_SIZE'].includes(decoration.type)) throw Error('Unsupported text decoration: ' + decoration.type);
        }
        return text;
      }
      case 'PARAGRAPH': return children() ? '<p>' + children() + '</p>' : '';
      case 'HEADING': {
        const level = Math.min(4, Math.max(2, Number(node.headingData?.level) || 2));
        return `<h${level}>${children()}</h${level}>`;
      }
      case 'BULLETED_LIST': return '<ul>' + children() + '</ul>';
      case 'ORDERED_LIST': return '<ol>' + children() + '</ol>';
      case 'LIST_ITEM': return '<li>' + children() + '</li>';
      case 'BLOCKQUOTE': return '<blockquote>' + children() + '</blockquote>';
      case 'LAYOUT': case 'LAYOUT_CELL': return children();
      case 'CAPTION': return '<figcaption>' + children() + '</figcaption>';
      case 'IMAGE': {
        const data = node.imageData, src = media(data.image.src);
        const caption = node.nodes?.some(n => n.type === 'CAPTION') ? children() : data.caption ? '<figcaption>' + esc(data.caption) + '</figcaption>' : '';
        return `<figure><img src="${esc(src)}" alt="${esc(data.altText || data.caption || '')}">${caption}</figure>`;
      }
      case 'GALLERY': return (node.galleryData.items || []).map(item => {
        if (!item.image) throw Error('Unsupported non-image gallery item');
        const image = item.image;
        return `<figure><img src="${esc(media(image.media.src))}" alt="${esc(image.altText || image.title || '')}">${image.title ? '<figcaption>' + esc(image.title) + '</figcaption>' : ''}</figure>`;
      }).join('');
      case 'VIDEO': {
        const data = node.videoData, destination = data.video.src.url;
        if (!safeUrl(destination, true)) throw Error('Invalid video source');
        return '<p><a href="' + esc(destination) + '">' + esc(data.title || 'Watch video') + '</a></p>';
      }
      default: throw Error('Unsupported Wix content node: ' + node.type);
    }
  }
  if (!document?.nodes) throw Error('Source rich-content document is missing');
  return sanitizeHtml(document.nodes.map(render).join('\n'));
}

export function sourceText(document) {
  function text(node) {
    if (node.type === 'TEXT') return node.textData?.text || '';
    const children = (node.nodes || []).map(text).join('');
    return children || (node.type === 'IMAGE' ? node.imageData?.caption || '' : '');
  }
  return document.nodes.map(text).join('');
}

export function publicationDate(timestamp) {
  if (!timestamp || !Number.isFinite(Date.parse(timestamp))) throw Error('Source publication timestamp is missing or invalid');
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(timestamp));
}
