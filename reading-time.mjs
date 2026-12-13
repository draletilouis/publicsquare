import {parseFragment} from 'parse5';

const blocks = new Set('p div section article h1 h2 h3 h4 h5 h6 ul ol li blockquote figure figcaption table tr td th pre br hr'.split(' '));
const ignored = new Set(['script','style','template','noscript','svg','audio','video']);

// Medium Help Center, "Read time" (265 WPM), and Medium's "Read Time and You"
// for the diminishing image allowance. Round to the nearest minute for display.
export function readingStats(html) {
  let images=0;
  function text(node) {
    if(node.nodeName==='#text')return node.value;
    if(ignored.has(node.tagName)||node.attrs?.some(a=>a.name==='hidden'||(a.name==='aria-hidden'&&a.value==='true')))return '';
    if(node.tagName==='img'){ images++; return ' '; }
    const value=(node.childNodes||[]).map(text).join('');
    return blocks.has(node.tagName)?' '+value+' ':value;
  }
  const prose=text(parseFragment(html||'')).replace(/(?:https?:\/\/|www\.)[^\s]+/giu,' ');
  // A number, contraction, hyphenated word or email is a single reading unit.
  const words=prose.split(/\s+/u).filter(token=>/[\p{L}\p{N}]/u.test(token)).length;
  const first=Math.min(images,10);
  const imageSeconds=first*(25-first)/2+(images-first)*3;
  const seconds=words*60/265+imageSeconds;
  return {words,images,imageSeconds,minutes:Math.max(1,Math.round(seconds/60))};
}
export const readingMinutes=html=>readingStats(html).minutes;
export const readingLabel=html=>readingMinutes(html)+' min read';
