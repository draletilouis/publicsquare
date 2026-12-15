const $=selector=>document.querySelector(selector),form=$('#content-form'),fields=form.elements;
let records=[],current=null,csrf='',dirty=false,busy=false,selection=null,mediaTarget='cover',slugEdited=false;
let isEditor=false;
let autosaveTimer, saving=null, saveBlocked=false;
const loginUrl='/admin/?next='+encodeURIComponent(location.pathname+location.hash);
const labels={article:'Article',project:'Project',bulletin:'Bulletin',report:'Report',video:'Video',event:'Event',author:'Author profile'};
const names='kind title slug summary author authorId date topic tags cover coverAlt sortOrder status role bylineName start end average source sourceUrl attachment videoUrl eventStart eventEnd location'.split(' ');
function el(tag,text,cls){const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;}
let noticeTimer;
function say(text,error=false){clearTimeout(noticeTimer);$('#status').textContent=text;$('#status').dataset.error=error;if(!error)noticeTimer=setTimeout(()=>$('#status').textContent='',4500);}
async function api(path,body){
  if(body!==undefined&&!$('#reauthenticate').hidden){
    const response=await fetch('/api/admin/session'),state=await response.json();
    if(state.user){csrf=state.user.csrf;$('#reauthenticate').hidden=true;}
  }
  const response=await fetch('/api/admin/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(body)});const result=await response.json();if(!response.ok){if(response.status===401){$('#reauthenticate').hidden=false;throw Error('Your session expired. Sign in again in another tab, then save this draft.');}throw Error(result.error||'The request failed.');}return result;}
function canLeave(){return !dirty||confirm('Discard unsaved changes?');}
const slugify=text=>text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,140).replace(/-$/,'');
function authorOptions(selected=''){
  fields.authorId.replaceChildren(new Option('Type an author name',''),...records.filter(r=>r.kind==='author').sort((a,b)=>(a.writingName||a.title).localeCompare(b.writingName||b.title)).map(r=>new Option((r.writingName||r.title)+(r.state==='Draft'?' (draft — publish before use)':''),r.id)));
  fields.authorId.value=selected;updateAuthor();
}
async function refresh(){records=await api('content');drawList();}
function drawList(){
  const query=$('#content-search').value.toLowerCase(),kind=$('#type-filter').value;
  $('#new-content').textContent=kind&&kind!=='article'?'New '+labels[kind].toLowerCase():'Write an article';
  const shown=records.filter(r=>(!kind||r.kind===kind)&&(r.title+' '+r.summary).toLowerCase().includes(query));
  $('#content-count').textContent=shown.length+' of '+records.length+' items';
  $('#empty-library').hidden=!!shown.length;
  $('#content-list').replaceChildren(...shown.map(r=>{const row=el('button','','page-row'),copy=el('span');row.type='button';copy.append(el('strong',r.title),el('small',labels[r.kind]));row.append(copy,el('span',r.state,'badge'));row.onclick=async()=>{if(busy||saving||!canLeave())return;try{open(await api('content/'+r.id));}catch(e){say(e.message,true);}};return row;}));
}
function updateKind(){const kind=fields.kind.value;document.querySelectorAll('[data-kinds]').forEach(node=>node.hidden=!node.dataset.kinds.split(' ').includes(kind));fields.kind.disabled=!!current;$('#composer-title').textContent=(current?'Edit ':'New ')+labels[kind].toLowerCase();}
function updateCover(){ $('#remove-cover').hidden=!fields.cover.value;const value=fields.cover.value;$('#cover-preview').hidden=!value||!validUrl(value);if(!$('#cover-preview').hidden)$('#cover-preview').src=value;}
function open(record=null){
  clearTimeout(autosaveTimer);saveBlocked=false;
  current=record;history.replaceState(null,'',record?'#edit='+encodeURIComponent(record.id):'#new');form.reset();authorOptions(record?.draft.authorId);
  // Keep a topic that has since been removed from the list visible, so saving does not silently clear it.
  for(const o of [...fields.topic.options])if(o.dataset.stale)o.remove();
  const topic=record?.draft.topic;if(topic&&![...fields.topic.options].some(o=>o.value===topic)){const o=new Option(topic+' (no longer in the list)',topic);o.dataset.stale='1';fields.topic.add(o);}
  for(const name of names)if(record?.draft[name]!==undefined)fields[name].value=record.draft[name];
  if(record?.draft.summaryAuto)fields.summary.value='';
  if(!record){fields.kind.value=$('#type-filter').value||'article';fields.date.value=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Nairobi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
  $('#body-editor').innerHTML=record?.draft.bodyHtml||'';showImageInspector(null);
  dirty=false;slugEdited=!!record;$('#library-panel').hidden=true;$('#composer-panel').hidden=false;
  $('#content-state').textContent=!record?'New draft':!record.live?'Draft':JSON.stringify(record.draft)===JSON.stringify(record.live)?'Published':'Unpublished changes';
  $('#public-link').hidden=!record?.live;if(record?.live)$('#public-link').href=record.url;
  $('#unpublish').hidden=!record?.live||isEditor;
  $('#save-state').textContent=record?'All changes saved.':'Drafts save automatically once you add a title.';
  $('#schedule-controls').hidden=true;$('#more-actions').hidden=isEditor;
  $('#submit-review').hidden=!isEditor;
  form.querySelector('[value=publish]').textContent=record?.live?'Update article':'Publish';
  $('#revisions').replaceChildren(...(record?.revisions||[]).map(revision=>{const row=el('div','','revision-row'),copy=el('div','Version '+revision.version+' · '+revision.action);copy.append(el('small',revision.actor+' · '+new Date(revision.created).toLocaleString()));const restore=el('button','Restore as draft');restore.type='button';restore.onclick=()=>{if(canLeave())save('restore',revision.id);};row.append(copy,restore);return row;}));
  updateKind();updateAuthor();updateCover();window.scrollTo({top:0});
}
function data(){
  const d=Object.fromEntries(names.map(name=>[name,fields[name].value])),body=$('#body-editor').cloneNode(true);
  body.querySelectorAll('figure.is-selected').forEach(figure=>figure.classList.remove('is-selected'));
  // Browsers can create bare text at the start of a contenteditable. Give it a
  // paragraph so previews and published pages treat the opening consistently.
  let paragraph=null;
  for(const node of [...body.childNodes]){
    if(node.nodeType===1&&/^(P|DIV|H[1-6]|BLOCKQUOTE|UL|OL|FIGURE|HR)$/.test(node.tagName)){paragraph=null;continue;}
    if(!paragraph){paragraph=el('p');body.insertBefore(paragraph,node);}paragraph.append(node);
  }
  d.bodyHtml=body.innerHTML;
  if(current?.draft.contributorOnly)d.contributorOnly=true;
  d.summaryAuto=!d.summary.trim();
  if(d.summaryAuto){
    body.querySelectorAll('figcaption').forEach(node=>node.remove());
    const opening=([...body.querySelectorAll('p')].find(p=>p.textContent.trim())||body).textContent.replace(/\s+/g,' ').trim();
    d.summary=opening;
    if(opening.length>280 && typeof Intl.Segmenter==='function'){
      const sentences=new Intl.Segmenter('en',{granularity:'sentence'}).segment(opening);
      d.summary=sentences[Symbol.iterator]().next().value.segment.trim();
    }
  }
  return d;
}
function scheduleAutosave(){clearTimeout(autosaveTimer);if(!saveBlocked)autosaveTimer=setTimeout(autosave,1800);}
async function autosave(){
  if(!dirty||saveBlocked||$('#composer-panel').hidden||!fields.title.value.trim()||!fields.slug.value.trim())return;
  if(busy||saving){scheduleAutosave();return;}
  const draft=data(),snapshot=JSON.stringify(draft);
  $('#save-state').textContent='Saving…';
  fields.kind.disabled=true;
  saving=(async()=>{try{
    const record=await api('content',{id:current?.id,version:current?.version||0,action:'save',draft});
    current=record;history.replaceState(null,'','#edit='+encodeURIComponent(record.id));fields.kind.disabled=true;
    dirty=JSON.stringify(data())!==snapshot;
    $('#save-state').textContent=dirty?'Saving changes…':'All changes saved.';
    $('#content-state').textContent=record.live?'Unpublished changes':'Draft';
    records=records.filter(r=>r.id!==record.id);records.unshift({...record,title:record.draft.title,summary:record.draft.summary,state:record.live?'Unpublished changes':'Draft'});drawList();
  }catch(error){saveBlocked=true;$('#save-state').textContent='Couldn’t save. Your changes are still here.';say(error.message,true);}
  finally{saving=null;fields.kind.disabled=!!current;if(dirty&&!saveBlocked)scheduleAutosave();}})();
  await saving;
}
async function save(action,revisionId){
  clearTimeout(autosaveTimer);if(saving)await saving;
  if(busy)return;if(action==='unpublish'&&!confirm('Unpublish this item? Its draft and revision history will remain available.'))return;
  if(action==='publish'&&!validatePublication())return;
  busy=true;form.inert=true;
  try{const record=await api('content',{id:current?.id,version:current?.version||0,action,revisionId,draft:data()});await refresh();open(record);say(action==='publish'?'Published. The page and listings have been updated.':action==='unpublish'?'Content unpublished.':'Draft saved.');}
  catch(e){saveBlocked=true;say(e.message,true);$('#save-state').textContent='Couldn’t save. Your changes are still here.';}finally{busy=false;form.inert=false;}
}
function validatePublication(){const d=data();let target,message;if(!d.title.trim()){target=fields.title;message='Give your story a title.';}else if(!$('#body-editor').textContent.trim()&&!d.videoUrl){target=$('#body-editor');message='Write your story before publishing.';}else if(d.kind==='article'&&!d.authorId&&!d.author.trim()){target=fields.author;message='Add the author’s name or choose an author.';}if(target){say(message,true);target.focus();return false;}return true;}
function automaticSlug(){const base=slugify(fields.title.value)||'article';let slug=base,index=2;while(records.some(r=>r.id!==current?.id&&r.slug===slug))slug=base.slice(0,130)+'-'+index++;return slug;}
function changed(){dirty=true;$('#status').textContent='';$('#content-state').textContent='Unsaved changes';$('#save-state').textContent=saveBlocked?'Automatic saving paused. Choose Save draft to retry.':'Saving changes…';scheduleAutosave();}
form.addEventListener('input',event=>{if(event.target===fields.slug)slugEdited=true;if(event.target===fields.title&&!slugEdited)fields.slug.value=automaticSlug();if(event.target===fields.cover)updateCover();changed();});
fields.kind.addEventListener('change',updateKind);
$('#body-editor').addEventListener('input',changed);
$('#body-editor').addEventListener('paste',event=>{event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));changed();});
document.querySelectorAll('[data-command]').forEach(button=>{button.onmousedown=e=>e.preventDefault();button.onclick=()=>{$('#body-editor').focus();document.execCommand(button.dataset.command,false,button.dataset.value||null);changed();};});
function rememberSelection(){const selected=window.getSelection();selection=selected.rangeCount&&$('#body-editor').contains(selected.anchorNode)?selected.getRangeAt(0).cloneRange():null;}
function insertHtml(html){const editor=$('#body-editor'),before=new Set(editor.querySelectorAll('figure'));editor.focus();if(selection){const selected=window.getSelection();selected.removeAllRanges();selected.addRange(selection);}document.execCommand('insertHTML',false,html);const inserted=[...editor.querySelectorAll('figure')].find(figure=>!before.has(figure));if(inserted)showImageInspector(inserted.querySelector('img'));changed();}
function validUrl(url){return /^(https?:\/\/|\/(?!\/))/.test(url)&&!/[\u0000-\u0020\\{}]/.test(url);}
async function uploadFile(file){
  if(!file)throw Error('Choose a file first.');
  if(file.size>10000000)throw Error('Files must be smaller than 10 MB.');
  const content=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error('The file could not be read.'));reader.readAsDataURL(file);});
  return api('media',{name:file.name,content});
}
function useMedia(m,description='',caption=''){
  if(mediaTarget==='body'){const figure=el('figure'),image=el('img');image.src=m.url;image.alt=description||m.name;figure.append(image);if(caption)figure.append(el('figcaption',caption));insertHtml(figure.outerHTML);}
  else{fields[mediaTarget].value=m.url;if(mediaTarget==='cover')fields.coverAlt.value=description||fields.coverAlt.value||m.name;updateCover();changed();}
  if($('#media-dialog').open)$('#media-dialog').close();
}
let selectedFigure=null;const imageSizeLabel=el('label','Image size'),imageSizeSelect=el('select');imageSizeSelect.setAttribute('aria-label','Image size');imageSizeSelect.append(new Option('Regular','regular'),new Option('Wide','wide'),new Option('Full width','full'));imageSizeLabel.append(imageSizeSelect);$('#image-inspector').insertBefore(imageSizeLabel,$('#remove-inline-image'));
function showImageInspector(image){selectedFigure?.classList.remove('is-selected');selectedFigure=image?.closest('figure')||null;const panel=$('#image-inspector');if(!selectedFigure){panel.hidden=true;return;}selectedFigure.classList.add('is-selected');$('#inline-image-alt').value=image.alt||'';$('#inline-image-caption').value=selectedFigure.querySelector('figcaption')?.textContent||'';imageSizeSelect.value=selectedFigure.classList.contains('image-full')?'full':selectedFigure.classList.contains('image-wide')?'wide':'regular';panel.hidden=false;const rect=image.getBoundingClientRect();panel.style.top=Math.min(window.innerHeight-160,Math.max(12,rect.bottom+8))+'px';panel.style.left=Math.min(window.innerWidth-360,Math.max(12,rect.left))+'px';}
function syncImageInspector(){if(!selectedFigure?.isConnected){showImageInspector(null);return;}const image=selectedFigure.querySelector('img');if(!image){showImageInspector(null);return;}image.alt=$('#inline-image-alt').value;selectedFigure.classList.toggle('image-wide',imageSizeSelect.value==='wide');selectedFigure.classList.toggle('image-full',imageSizeSelect.value==='full');let caption=selectedFigure.querySelector('figcaption');const text=$('#inline-image-caption').value;if(text&&!caption){caption=el('figcaption');selectedFigure.append(caption);}if(caption){caption.textContent=text;if(!text)caption.remove();}changed();}
function updateBlockInsert(){const button=$('#block-insert'),selected=window.getSelection();if(!selected?.rangeCount||!$('#body-editor').contains(selected.anchorNode)){button.hidden=true;return;}const range=selected.getRangeAt(0),node=range.startContainer,block=(node.nodeType===1?node:node.parentElement).closest('p,div,h2,h3,blockquote,li');if(!block||!$('#body-editor').contains(block)||block.textContent.trim()||block.querySelector('img')){button.hidden=true;return;}const stage=$('.editor-stage').getBoundingClientRect(),rect=block.getBoundingClientRect();button.style.top=Math.max(0,rect.top-stage.top+(rect.height-34)/2)+'px';button.hidden=false;}
document.addEventListener('selectionchange',updateBlockInsert);
$('#body-editor').addEventListener('keyup',updateBlockInsert);$('#body-editor').addEventListener('click',event=>{const image=event.target.closest('img');showImageInspector(image);updateBlockInsert();});
$('#inline-image-alt').addEventListener('input',syncImageInspector);$('#inline-image-caption').addEventListener('input',syncImageInspector);
imageSizeSelect.addEventListener('change',syncImageInspector);
$('#remove-inline-image').onclick=()=>{if(selectedFigure){selectedFigure.remove();showImageInspector(null);changed();$('#body-editor').focus();}};
$('#block-insert').onmousedown=event=>event.preventDefault();$('#block-insert').onclick=()=>{rememberSelection();$('#inline-image-file').click();};
$('#inline-image-file').onchange=async event=>{const files=[...event.target.files];event.target.value='';if(!files.length||busy)return;mediaTarget='body';rememberSelection();busy=true;form.inert=true;say(files.length>1?'Adding images…':'Adding image…');try{for(const file of files){if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP image.');const media=await uploadFile(file);useMedia(media);rememberSelection();}say('Image added to the story. Save or publish to keep this change.');}catch(e){say(e.message,true);}finally{busy=false;form.inert=false;}};
$('#body-editor').addEventListener('dragover',event=>{if([...event.dataTransfer.types].includes('Files')){event.preventDefault();event.dataTransfer.dropEffect='copy';}});
$('#body-editor').addEventListener('drop',async event=>{const files=[...event.dataTransfer.files].filter(file=>file.type.startsWith('image/'));if(!files.length)return;event.preventDefault();const range=document.caretRangeFromPoint?.(event.clientX,event.clientY);if(range&&$('#body-editor').contains(range.startContainer)){const selected=window.getSelection();selected.removeAllRanges();selected.addRange(range);}mediaTarget='body';rememberSelection();busy=true;form.inert=true;say(files.length>1?'Adding images…':'Adding image…');try{for(const file of files){if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP image.');const media=await uploadFile(file);useMedia(media);rememberSelection();}say('Image added to the story. Save or publish to keep this change.');}catch(e){say(e.message,true);}finally{busy=false;form.inert=false;}});
async function chooseMedia(target){
  if(busy)return;mediaTarget=target;rememberSelection();$('#media-upload-form').reset();$('#media-status').textContent='';$('#media-picker').replaceChildren();
  $('#media-file').accept=target==='attachment'?'application/pdf':'image/jpeg,image/png,image/webp';
  $('#media-description-label').hidden=target==='attachment';$('#media-caption-label').hidden=target!=='body';$('#media-title').textContent=target==='attachment'?'Choose a PDF':'Choose an image';$('#media-dialog').showModal();
  try{const media=await api('media');const shown=media.filter(m=>target==='attachment'?m.mime==='application/pdf':m.mime.startsWith('image/'));
  $('#media-picker').replaceChildren(...shown.map(m=>{const card=el('article','','media-card');if(m.mime.startsWith('image/')){const img=el('img');img.src=m.url;img.alt=m.name;card.append(img);}card.append(el('p',m.name));const choose=el('button','Use this file');choose.type='button';choose.onclick=()=>{if(!busy)useMedia(m,$('#media-description').value,$('#media-caption').value);};card.append(choose);return card;}));if(!shown.length)$('#media-picker').append(el('p','No matching files yet. Upload one above.'));
  }catch(e){$('#media-status').textContent=e.message;}
}
$('#media-upload-form').onsubmit=async event=>{event.preventDefault();if(busy)return;busy=true;form.inert=true;const uploadForm=event.currentTarget;uploadForm.inert=true;$('#media-status').textContent='Uploading…';
  try{const file=$('#media-file').files[0];if(mediaTarget!=='attachment'&&!['image/jpeg','image/png','image/webp'].includes(file?.type))throw Error('Choose a JPG, PNG or WebP image.');if(mediaTarget==='attachment'&&file?.type!=='application/pdf')throw Error('Choose a PDF.');const uploaded=await uploadFile(file);useMedia(uploaded,$('#media-description').value,$('#media-caption').value);say('File uploaded and added. Save or publish to keep this content change.');}
  catch(e){$('#media-status').textContent=e.message;}finally{busy=false;form.inert=false;uploadForm.inert=false;}
};
$('#upload-cover').onclick=()=>{if(!busy)$('#cover-file').click();};
$('#cover-file').onchange=async()=>{const file=$('#cover-file').files[0];if(!file||busy)return;busy=true;form.inert=true;say('Uploading image…');try{if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP image.');const uploaded=await uploadFile(file);mediaTarget='cover';useMedia(uploaded);say('Image uploaded. Save or publish to keep this content change.');}catch(e){say(e.message,true);}finally{busy=false;form.inert=false;$('#cover-file').value='';}};
$('#remove-cover').onclick=()=>{fields.cover.value='';fields.coverAlt.value='';updateCover();changed();};
$('#choose-cover').onclick=()=>chooseMedia('cover');$('#choose-document').onclick=()=>chooseMedia('attachment');const libraryImageButton=el('button','Media library');libraryImageButton.type='button';libraryImageButton.onclick=()=>chooseMedia('body');$('#insert-image').after(libraryImageButton);$('#insert-image').setAttribute('aria-label','Upload image into story');$('#insert-image').onmousedown=event=>event.preventDefault();$('#insert-image').onclick=()=>{rememberSelection();$('#inline-image-file').click();};
$('#insert-link').onclick=()=>{rememberSelection();$('#link-label').value=window.getSelection().toString();$('#link-url').value='';$('#link-dialog').showModal();};
$('#link-form').onsubmit=event=>{event.preventDefault();const url=$('#link-url').value.trim();if(!validUrl(url)&&!/^mailto:/.test(url)){say('Use a web address or a local page path.',true);return;}const link=el('a',$('#link-label').value);link.href=url;insertHtml(link.outerHTML);$('#link-dialog').close();};
document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>{if(!busy)$('#'+button.dataset.close).close();});
form.onsubmit=event=>{event.preventDefault();save(event.submitter.value);};
$('#preview').onclick=async()=>{if(busy)return;busy=true;try{const result=await api('content-preview',{draft:data()});$('#preview-dialog iframe').srcdoc=result.html;$('#preview-dialog').showModal();}catch(e){say(e.message,true);}finally{busy=false;}};
$('#new-content').onclick=()=>{if(!busy&&!saving&&canLeave())open();};
$('#back').onclick=()=>{if(!busy&&!saving&&canLeave()){dirty=false;clearTimeout(autosaveTimer);history.replaceState(null,'','/admin/content/');$('#library-panel').hidden=false;$('#composer-panel').hidden=true;}};
$('#content-search').oninput=drawList;$('#type-filter').onchange=drawList;
$('#logout').onclick=async()=>{if(!canLeave())return;try{await api('logout',{});dirty=false;location.href='/admin/';}catch(e){say(e.message,true);}};
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
document.querySelectorAll('a').forEach(link=>link.addEventListener('click',event=>{if(link.target==='_blank')return;if(saving||!canLeave())event.preventDefault();else{dirty=false;clearTimeout(autosaveTimer);}}));

function updateAuthor(){
  const author=records.find(r=>r.id===fields.authorId.value);$('#byline-field').hidden=!!author;$('#edit-author').hidden=!author;
  if(author){$('#edit-author').href='/admin/content/#edit='+encodeURIComponent(author.id);const count=records.filter(r=>r.authorId===author.id).length;$('#author-help').textContent=author.state==='Draft'?'Publish this author profile before publishing content that uses it.':(author.writingName||author.title)+' · Used by '+count+' item(s). Published profile updates appear across linked content.';}
  else $('#author-help').textContent='Type a name, or choose a saved author.';
}
fields.authorId.onchange=()=>{updateAuthor();changed();};
$('#refresh-authors').onclick=async()=>{if(busy)return;const selected=fields.authorId.value;try{await refresh();authorOptions(selected);say('Author profiles refreshed. Your unsaved content is preserved.');}catch(e){say(e.message,true);}};
$('#authors-nav').onclick=()=>{if(busy||saving||!canLeave())return;dirty=false;clearTimeout(autosaveTimer);history.replaceState(null,'','/admin/content/');$('#composer-panel').hidden=true;$('#library-panel').hidden=false;$('#type-filter').value='author';$('#content-search').value='';drawList();};
let authorPhoto=null,authorPhotoFile=null;
const authorForm=$('#author-form'),af=authorForm.elements;
$('#create-author').onclick=()=>{if(busy)return;authorForm.reset();authorPhoto=null;authorPhotoFile=null;$('#author-status').textContent='';$('#author-dialog').showModal();};
af.namedItem('name').oninput=()=>{af.slug.value=slugify('author-'+af.namedItem('name').value);};
authorForm.onsubmit=async event=>{
  event.preventDefault();if(busy)return;const action=event.submitter.value;busy=true;authorForm.inert=true;form.inert=true;$('#author-status').textContent='Saving author…';
  try{const photo=af.photo.files[0];if(photo&&photo!==authorPhotoFile){if(!['image/jpeg','image/png','image/webp'].includes(photo.type))throw Error('Choose a JPG, PNG or WebP portrait.');authorPhoto=await uploadFile(photo);authorPhotoFile=photo;}
  const bio=af.bio.value.trim();const draft={kind:'author',slug:af.slug.value,title:af.namedItem('name').value,bylineName:af.writingName.value,role:af.role.value,summary:bio,bodyHtml:bio?el('p',bio).outerHTML:'',cover:authorPhoto?.url||'',coverAlt:af.photoAlt.value||af.namedItem('name').value};
  const record=await api('content',{action,draft});await refresh();authorOptions(record.id);changed();$('#author-dialog').close();say(action==='publish'?'Author created and selected. Save or publish this content to keep the selection.':'Author draft created and selected. Publish the author before publishing this content.');
  }catch(e){$('#author-status').textContent=e.message;}finally{busy=false;authorForm.inert=false;form.inert=false;}
};
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();}));
(async()=>{try{const state=await api('session');if(!state.user){location.replace(loginUrl);return;}csrf=state.user.csrf;if(state.user.role==='editor'){isEditor=true;form.querySelector('[value=publish]').hidden=true;$('#unpublish').hidden=true;$('#schedule-controls').hidden=true;}$('#account').textContent=state.user.email;await refresh();const taxonomy=await api('site/taxonomy');const terms=(taxonomy.live||taxonomy.draft).terms;$('#topic-options').replaceChildren(new Option('No topic',''),...terms.filter(t=>t.type==='category').map(t=>new Option(t.name,t.slug)));$('#tag-options').replaceChildren(...terms.filter(t=>t.type==='tag').map(t=>new Option(t.name,t.slug)));const id=new URLSearchParams(location.hash.slice(1)).get('edit');if(id)open(await api('content/'+encodeURIComponent(id)));if(location.hash==='#new')open();}catch(e){say(e.message,true);}})();

async function queueCurrent(kind){if(busy)return;const localDate=$('#schedule-date').value;if(dirty||!current){await save('save');if(dirty||!current)return;}if(kind==='schedule'&&!localDate){say('Choose a date and time to schedule this publication.',true);$('#schedule-date').focus();return;}const due=kind==='schedule'?new Date(localDate).toISOString():undefined;busy=true;try{await api('tasks',{id:current.id,version:current.version,kind,due});say(kind==='review'?'Submitted for review.':'Scheduled. Changes to this draft will require rescheduling.');if(kind==='schedule')$('#schedule-controls').open=false;}catch(e){say(e.message,true);}finally{busy=false;}}
$('#submit-review').onclick=()=>queueCurrent('review');$('#schedule-content').onclick=()=>queueCurrent('schedule');

$('#reauthenticate').href=loginUrl;
$('#schedule-toggle').onclick=()=>{$('#more-actions').open=false;$('#schedule-controls').hidden=false;$('#schedule-controls').open=true;$('#schedule-date').focus();};
document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'&&!$('#composer-panel').hidden){event.preventDefault();save('save');}});
window.addEventListener('focus',async()=>{if($('#reauthenticate').hidden)return;try{const state=await api('session');if(state.user){csrf=state.user.csrf;$('#reauthenticate').hidden=true;saveBlocked=false;changed();}}catch{}});
