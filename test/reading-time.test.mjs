import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readingMinutes, readingLabel, readingStats } from '../reading-time.mjs';
import { contentPage } from '../content-render.mjs';

test('reading estimates count full readable text with a one-minute minimum',()=>{
  assert.equal(readingLabel(''),'1 min read');
  assert.equal(readingMinutes('<p>'+'word '.repeat(250)+'</p>'),1);
  assert.equal(readingMinutes('<p>'+'word '.repeat(251)+'</p>'),1);
  assert.equal(readingMinutes('<p>'+'word '.repeat(500)+'</p>'),2);
  assert.equal(readingMinutes('<p>'+'word '.repeat(250)+'</p><p>Next</p>'),1);
  assert.equal(readingMinutes('<p>'+'<strong>word</strong> '.repeat(250)+'</p><script>'+'ignored '.repeat(500)+'</script><img alt="'+'ignored '.repeat(500)+'">'),1);
  assert.equal(readingMinutes('<p>'+'<em>wo</em>rd '.repeat(250)+'</p>'),1);
});

test('article reading time follows author/date and changes when the full story changes',()=>{
  const data={kind:'article',title:'Story',author:'Writer',date:'2026-12-13',summary:'word '.repeat(1000),bodyHtml:'<p>Short story.</p>'};
  const page=contentPage(data).main;
  assert.match(page,/Writer · 13 December 2026 · <span class="reading-time"[^>]*>1 min read/);
  assert.ok(!page.includes('class="deck"'));
  assert.ok(contentPage({...data,bodyHtml:'<p>'+'word '.repeat(501)+'</p>'}).main.includes('>2 min read</span>'));
  assert.ok(!contentPage({...data,kind:'project'}).main.includes('reading-time'));
});

test('reading time uses complete minutes with a 265 WPM baseline and declining image times',()=>{
  const prose=n=>'<p>'+'word '.repeat(n)+'</p>';
  assert.equal(readingMinutes(prose(397)),1);
  assert.equal(readingMinutes(prose(398)),2);
  assert.equal(readingMinutes(prose(350)+'<img src="picture.jpg">'),2);
  assert.equal(readingStats('<img>'.repeat(2)).imageSeconds,23);
  assert.equal(readingStats('<img>'.repeat(10)).imageSeconds,75);
  assert.equal(readingStats('<img>'.repeat(12)).imageSeconds,81);
  assert.equal(readingStats('<p>20,000 air-quality PM2.5 <em>cit</em>izens</p><a href="/x">report</a> https://x.org/a-very-long-url <div hidden>skip me</div>').words,5);
});

test('only articles of five minutes or more repeat Share after the body',()=>{
  const article={kind:'article',title:'Story',date:'2026-12-13',author:'Writer',bodyHtml:'<p>'+'word '.repeat(1200)+'</p>'};
  const long=contentPage(article).main;
  assert.equal(long.match(/data-publication-share/g).length,2);
  assert.ok(long.indexOf('data-publication-share')>long.indexOf('class="byline"'));
  assert.ok(long.lastIndexOf('data-publication-share')>long.lastIndexOf('word '));
  for(const item of [{...article,bodyHtml:'word '.repeat(1100)},{...article,kind:'report'}]){
    assert.equal(contentPage(item).main.match(/data-publication-share/g).length,1);
  }
});
