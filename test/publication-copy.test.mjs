import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicationCopy} from '../publication-copy.mjs';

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
