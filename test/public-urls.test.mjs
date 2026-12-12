import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanPublicUrl,rewritePublicLinks} from '../public-urls.mjs';

test('public URLs normalize local page files while preserving queries and external destinations',()=>{
  for(const input of ['/index.html','../index.html','index.html','/pages/index.html'])assert.equal(cleanPublicUrl(input),'/');
  for(const input of ['/pages/contact.html','pages/contact.html','contact.html','../contact.html','/contact.html'])assert.equal(cleanPublicUrl(input+'?a=1#team'),'/contact?a=1#team');
  assert.equal(cleanPublicUrl('/map/index.html?preview=abc'),'/map?preview=abc');
  assert.equal(cleanPublicUrl('https://site.example/pages/about.html','https://site.example'),'https://site.example/about');
  for(const input of ['https://other.example/pages/about.html','/assets/reports/report.pdf','/assets/site.css','#main','mailto:team@example.org','/api/admin/pages','/admin/access/#token=abc'])assert.equal(cleanPublicUrl(input,'https://site.example'),input);
});

test('link normalization edits attributes without changing article text or embedded code',()=>{
  const html='<p>The filename is contact.html.</p><a href="/pages/contact.html?a=1&amp;b=2#team">Contact</a><iframe src="../map/index.html"></iframe><script>const sample=\'<a href="/pages/example.html">\';</script>';
  const rewritten=rewritePublicLinks(html);
  assert.ok(rewritten.includes('href="/contact?a=1&amp;b=2#team"'));
  assert.ok(rewritten.includes('src="/map"'));
  assert.ok(rewritten.includes('The filename is contact.html.'));
  assert.ok(rewritten.includes('const sample=\'<a href="/pages/example.html">\''));
});
