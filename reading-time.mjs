import { parseFragment } from 'parse5';

// Estimate from readable body text only: 250 words/minute, rounded up.
// Block boundaries separate words; markup, image alt text and URLs do not count.
export function readingMinutes(html) {
  const blocks=new Set('p div h1 h2 h3 h4 h5 h6 li blockquote figure figcaption table tr td th pre br hr'.split(' '));
  function text(node){
    if(node.nodeName==='#text')return node.value;
    if(['script','style','template','noscript'].includes(node.tagName))return '';
    const value=(node.childNodes||[]).map(text).join('');
    return blocks.has(node.tagName)?' '+value+' ':value;
  }
  const words=text(parseFragment(html||'')).match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[];
  return Math.max(1,Math.ceil(words.length/250));
}
export const readingLabel=html=>readingMinutes(html)+' min read';
