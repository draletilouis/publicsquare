import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicationCopy} from '../publication-copy.mjs';

test('both interviews credit Trevor Mukholi in descriptions, captions and image text',()=>{
  for(const slug of ['video-activism-or-career','video-the-ship-is-sinking']){
    const source=Object.freeze({slug,kind:'video',summary:'Trevor Moli discusses organising.',bodyHtml:'<p>With Trevor Moli</p>',coverAlt:'Still from Trevor Moli'});
    const copy=publicationCopy(source);
    assert.equal(copy.summary,'Trevor Mukholi discusses organising.');
    assert.equal(copy.bodyHtml,'<p>With Trevor Mukholi</p>');
    assert.equal(copy.coverAlt,'Still from Trevor Mukholi');
  }
});

test('reviewed paragraph repairs leave stored HTML and later editorial changes intact',()=>{
  const source=Object.freeze({slug:'better-days-at-uganda-telecom',bodyHtml:'<p>They revealed a glaring</p>\n<p>vulnerability.</p>'});
  assert.equal(publicationCopy(source).bodyHtml,'<p>They revealed a glaring vulnerability.</p>');
  const edited={...source,bodyHtml:'<p>A different opening.</p>\n<p>New evidence.</p>',summary:'Updated summary.'};
  assert.deepEqual(publicationCopy(edited),edited);
  assert.equal(publicationCopy({...source,slug:'other'}).bodyHtml,source.bodyHtml);
});

test('imported video metadata follows the introduction without a duplicated play control',()=>{
  const video={kind:'video',videoUrl:'https://youtu.be/example',bodyHtml:'<a href="video"><img src="still">&#123;&#123;icon:play&#125;&#125;</a>Episode 2<h3><a href="video">Title</a></h3>\n<p>Introduction.</p>'};
  assert.equal(publicationCopy(video).bodyHtml,'<p>Introduction.</p>\n<p><em>Episode 2</em></p>');
});
