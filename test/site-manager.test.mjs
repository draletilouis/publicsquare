import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';
const dir=await mkdtemp(resolve(tmpdir(),'psea-site-test-'));process.env.CMS_DATA_DIR=dir;
const {siteDocument,saveSite,previewSite}=await import('../site-manager.mjs');
const {loadTemplates}=await import('../render.mjs');
const {contentRecords,saveContent}=await import('../content-store.mjs');
const {accountAction,acceptAccess,usersList,enquiries,saveEnquiry,queueContent,runOperations,taskList,queueEnquiryMail,mailStatus}=await import('../admin-operations.mjs');
const {db}=await import('../cms-db.mjs');
const {htmlEscape}=await import('../rich-text.mjs');
test('newest projects and library entries use live dates, then publication time',async()=>{
 const {contentListing}=await import('../content-render.mjs');
 const {libraryMarkup}=await import('../catalogue.mjs');
 const {listingDates}=await import('../site-manager.mjs');
 const rows=['Alpha','Bravo','Zulu'].map((title,i)=>({
   id:title,slug:title.toLowerCase(),published:'2026-12-15T0'+i+':00:00Z',
   live:{kind:'project',title,summary:'',date:i===0?'2025-01-01':i===1?'2026-12-15':'',sortOrder:i}
 }));
 const projects=contentListing('project',rows);
 const library=await libraryMarkup([],null,rows.map(r=>({...listingDates(r),key:r.slug,title:r.live.title,kind:'Project'})));
 for(const html of [projects,library.records]){
   assert.deepEqual(html.match(/Zulu|Bravo|Alpha/g),['Zulu','Bravo','Alpha']);
 }
 assert.equal(listingDates({...rows[2],sourceKey:'legacy'}).date,'');
});
after(async()=>{db.close();assert.ok(dir.startsWith(resolve(tmpdir())+sep+'psea-site-test-'));await rm(dir,{recursive:true,force:true});});
function publish(key,value){return saveSite({key,version:siteDocument(key).version,action:'publish',value},'owner@example.test');}
test('settings drafts, previews, publishing and revisions update the rendered site safely',async()=>{
 await contentRecords();const original=siteDocument('site'),value={...original.draft,name:'Updated organisation',description:'A new footer description',menu:[{label:'About us',url:'/pages/about.html'}]};
 const draft=saveSite({key:'site',version:0,action:'save',value},'test');assert.ok(!(await (await loadTemplates()).render('about.html')).includes('Updated organisation'));
 const preview=await previewSite('site',value,async()=>(await loadTemplates()).render('about.html'));assert.ok(preview.includes('Updated organisation'));
 publish('site',value);assert.equal(JSON.stringify(siteDocument('site').draft),JSON.stringify(siteDocument('site').live),'unchanged settings retain a correct Published state');const html=await (await loadTemplates()).render('about.html');assert.ok(html.includes('A new footer description'));assert.ok(html.includes('About us'));
 assert.throws(()=>saveSite({key:'site',version:0,action:'save',value},'test'),{status:409});
 saveSite({key:'site',version:siteDocument('site').version,action:'restore',revisionId:draft.revisions[0].id},'test');assert.ok(siteDocument('site').live);
 assert.throws(()=>publish('site',{...value,logo:'javascript:bad()'}),/valid address/);
});
test('homepage, reusable terms, partners, sections, related content and metadata drive public pages',async()=>{
 const records=await contentRecords(),stories=records.filter(r=>r.kind==='article'&&r.live),lead=stories[0],related=stories[1],author=records.find(r=>r.kind==='author');
 publish('home',{...siteDocument('home').draft,enabled:true,latest:false,lead:lead.id,sections:[{type:'lead'},{type:'stories'},{type:'partners'}],stories:[{contentId:related.id}]});
 publish('people',{team:[{contentId:author.id}],partners:[{name:'Example partner',image:'/assets/images/public-square-logo.webp',text:'Working together',url:'https://example.org/'}]});
 publish('taxonomy',{terms:[{slug:lead.live.topic||'politics',name:'Updated category',type:'category'}],relations:[{source:lead.id,target:related.id}]});
 publish('pages',{pages:[{slug:'community-test',title:'Community <page>',blocks:[{type:'text',title:'Introduction',text:'<script>unsafe</script>'},{type:'gallery',images:[{image:'/assets/images/public-square-logo.webp',alt:'Logo'}]},{type:'cards',items:[{contentId:lead.id}]}]}]});
 publish('seo',{...siteDocument('seo').draft,pages:[{path:'/pages/community-test.html',title:'Search title',description:'Custom search description',image:'/assets/images/public-square-logo.webp',canonical:'https://example.org/community',noindex:true}]});
 const templates=await loadTemplates(),home=await templates.render('index.html'),page=await templates.render('community-test.html');
 assert.ok(home.includes(htmlEscape(lead.live.title)));assert.ok(home.includes('Example partner'));assert.ok((await templates.render('partners.html')).includes('Working together'));
 assert.ok(page.includes('&lt;script&gt;unsafe&lt;/script&gt;'));assert.ok(!page.includes('<script>unsafe'));assert.ok(page.includes('Custom search description'));assert.ok(page.includes('noindex, nofollow'));assert.ok((await templates.render(lead.slug+'.html')).includes('Related publications'));
 assert.throws(()=>publish('seo',{redirects:[{from:'/pages/old.html',to:'/pages/old.html#again'}]}),/different destination/);
 assert.throws(()=>publish('pages',{pages:[{slug:lead.slug,title:'Collision',blocks:[]}]}),/Content library/);
});
test('inbox supports versioned handling and notification delivery remains disabled by default',async()=>{
 await mkdir(resolve(dir,'inquiries'));const id='11111111-1111-4111-8111-111111111111.json';await writeFile(resolve(dir,'inquiries',id),JSON.stringify({name:'Example',email:'sender@example.test',message:'Private enquiry',receivedAt:new Date().toISOString()}));
 const messages=await enquiries();assert.equal(messages.length,1);const updated=await saveEnquiry({id,version:0,status:'handled',assignee:'owner',note:'Done'},'test');assert.equal(updated[0].status,'handled');await assert.rejects(saveEnquiry({id,version:0,status:'new'},'test'),{status:409});queueEnquiryMail(messages[0]);assert.equal(mailStatus().queue.length,0);
 assert.throws(()=>publish('email',{enabled:true,recipient:'owner@example.test',sender:'site@example.test'}),/MAIL_WEBHOOK_URL/);
});
test('legend changes require reviewed sources and previews remain isolated',async()=>{
 const map=siteDocument('map').draft,legend=map.legend.map((item,index)=>index===1?{...item,minimum:15,label:'Reviewed category'}:item);
 assert.throws(()=>publish('map',{...map,legend}),/Review legend changes/);
 publish('map',{...map,legend,legendReviewed:true});assert.equal(siteDocument('map').live.legend[1].minimum,15);
 assert.throws(()=>publish('map',{...map,legend:[{minimum:0,label:'Invalid colour',color:'red'}]}),/hex colours/);
 const [a,b]=await Promise.all(['Preview A','Preview B'].map(name=>previewSite('site',{...siteDocument('site').draft,name},async()=>(await loadTemplates()).render('index.html'))));
 assert.ok(a.includes('Preview A')&&!a.includes('Preview B'));assert.ok(b.includes('Preview B')&&!b.includes('Preview A'));assert.ok(!(await (await loadTemplates()).render('index.html')).includes('Preview A'));
});
test('one-use account invitations/recovery and frozen-version publishing schedules',async()=>{
 db.prepare('INSERT INTO users(id,email,password,created,role) VALUES (?,?,?,?,?)').run('owner','owner@example.test','unused',new Date().toISOString(),'owner');const owner={id:'owner',email:'owner@example.test',role:'owner'};
 const invite=accountAction({action:'invite',email:'editor@example.test',role:'editor'},owner);assert.equal(db.prepare('SELECT token FROM account_access').get().token.length,64);assert.notEqual(db.prepare('SELECT token FROM account_access').get().token,invite.token);
 acceptAccess({token:invite.token,password:'long-editor-password'});assert.throws(()=>acceptAccess({token:invite.token,password:'long-editor-password'}),/expired|already used/);const editor=usersList().find(u=>u.email==='editor@example.test');assert.equal(editor.role,'editor');
 const recovery=accountAction({action:'recover',email:editor.email},owner);acceptAccess({token:recovery.token,password:'another-long-password'});
 const draft={kind:'article',slug:'scheduled-test',title:'Scheduled story',summary:'Scheduled summary',bodyHtml:'<p>Scheduled body</p>',author:'Owner',date:'2026-12-09'};let item=await saveContent({action:'save',draft},owner.email);
 await assert.rejects(queueContent({id:item.id,version:item.version,kind:'schedule',due:new Date(Date.now()+60000).toISOString()},editor),{status:403});
 await queueContent({id:item.id,version:item.version,kind:'schedule',due:new Date(Date.now()+60000).toISOString()},owner);db.prepare("UPDATE content_tasks SET due=? WHERE content_id=?").run(new Date(Date.now()-1000).toISOString(),item.id);await runOperations();assert.equal(taskList()[0].status,'completed');assert.ok((await contentRecords()).find(r=>r.id===item.id).live);
 item=(await contentRecords()).find(r=>r.id===item.id);await queueContent({id:item.id,version:item.version,kind:'schedule',due:new Date(Date.now()+60000).toISOString()},owner);await saveContent({id:item.id,version:item.version,action:'save',draft:{...item.draft,title:'Changed after scheduling'}},owner.email);db.prepare("UPDATE content_tasks SET due=? WHERE content_id=? AND status='pending'").run(new Date(Date.now()-1000).toISOString(),item.id);await runOperations();assert.equal(taskList().find(t=>t.status==='needs-attention').content_id,item.id);
});
test('notification delivery uses configured recipients, idempotency and stops when disabled',async()=>{
 const originalFetch=globalThis.fetch,originalEndpoint=process.env.MAIL_WEBHOOK_URL;let calls=0;
 try{process.env.MAIL_WEBHOOK_URL='https://delivery.example.test/notify';publish('email',{enabled:true,recipient:'inbox@example.test',sender:'site@example.test'});
 globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,process.env.MAIL_WEBHOOK_URL);assert.ok(options.headers['Idempotency-Key']);assert.equal(JSON.parse(options.body).to,'inbox@example.test');return new Response('{}',{status:200});};
 queueEnquiryMail({name:'Sender',email:'sender@example.test',message:'An enquiry'});await runOperations();assert.equal(calls,1);assert.ok(mailStatus().queue.some(q=>q.status==='sent'));
 queueEnquiryMail({name:'Sender',email:'sender@example.test',message:'Another enquiry'});publish('email',{enabled:false,recipient:'inbox@example.test',sender:'site@example.test'});await runOperations();assert.equal(calls,1);assert.ok(mailStatus().queue.some(q=>q.status==='pending'));
 }finally{globalThis.fetch=originalFetch;if(originalEndpoint===undefined)delete process.env.MAIL_WEBHOOK_URL;else process.env.MAIL_WEBHOOK_URL=originalEndpoint;}
});

test('site email updates visible addresses and query links; site name updates publication titles',async()=>{
 const before=siteDocument('site').draft;
 const value={...before,email:'news+desk@example.test',name:'Community & Research'};
 const html=await previewSite('site',value,async()=>(await loadTemplates()).render('contact.html'));
 assert.ok(html.includes('>news+desk@example.test</a>'));
 assert.ok(html.includes('mailto:news%2Bdesk@example.test?subject=Media%20enquiry'));
 assert.ok(!html.includes('info@publicsquareea.org'));
 const article=(await contentRecords()).find(r=>r.kind==='article'&&r.live);
 const page=await previewSite('site',value,async()=>(await loadTemplates()).render(article.slug+'.html'));
 assert.match(page,/<title>[^<]*\| Community &amp; Research<\/title>/);
 assert.deepEqual(siteDocument('site').draft,before,'private preview does not save changes');
});

test('homepage labels work with both layouts and remain escaped and private until published',async()=>{
 const value={...siteDocument('home').draft,enabled:false,intro:'Welcome <friends>',leadButton:'Explore & learn',leadCaption:'Our community',storiesHeading:'Latest <research>',storiesButton:'Browse stories',bulletinEyebrow:'Community air',bulletinButton:'Read measurements',mapButton:'Explore readings',bulletinCaption:'Monitoring together'};
 const render=async()=>(await loadTemplates()).render('index.html');
 const legacy=await previewSite('home',value,render);
 for(const text of ['Welcome &lt;friends&gt;','Explore &amp; learn','Our community','Latest &lt;research&gt;','Browse stories','Read measurements','Explore readings','Monitoring together'])assert.ok(legacy.includes(text),text);
 assert.ok(!(await render()).includes('Welcome &lt;friends&gt;'));
 const managed=await previewSite('home',{...value,enabled:true},render);
 assert.ok(managed.includes('Explore &amp; learn'));assert.ok(managed.includes('Latest &lt;research&gt;'));
});

test('listing drafts, ordering, pagination, empty messages and rollback preserve public defaults',async()=>{
 const before=await (await loadTemplates()).render('articles.html');
 const value={articlePageSize:3,lists:[{kind:'article',heading:'Our <analysis>',intro:'From the community',emptyText:'Nothing matches yet',sort:'oldest'},{kind:'project',heading:'Community projects',intro:'Our work together',emptyText:'More projects soon',sort:'title'},{kind:'library',heading:'Browse research',emptyText:'Try another search',sort:'title'}]};
 saveSite({key:'listings',version:0,action:'save',value},'test');
 assert.equal(await (await loadTemplates()).render('articles.html'),before);
 const preview=await previewSite('listings',value,async()=>(await loadTemplates()).render('articles.html'));
 assert.ok(preview.includes('data-page-size="3"'));assert.ok(preview.includes('Our &lt;analysis&gt;'));assert.ok(preview.includes('Oldest first'));assert.ok(preview.includes('data-empty-text="Nothing matches yet"'));
 const {parseFragment}=await import('parse5');
 function links(html){const out=[];function visit(n){if(n.tagName==='article'&&n.attrs?.some(a=>a.name==='class'&&a.value==='feed-item')){const match=html.slice(n.sourceCodeLocation.startOffset,n.sourceCodeLocation.endOffset).match(/<h2><a href="([^"]+)"/);out.push(match[1]);}for(const c of n.childNodes||[])visit(c);}visit(parseFragment(html,{sourceCodeLocationInfo:true}));return out;}
 const dates=new Map((await contentRecords()).filter(r=>r.live?.kind==='article').map(r=>['/'+r.slug,r.live.date]));
 assert.deepEqual(links(preview),links(before).sort((a,b)=>dates.get(a).localeCompare(dates.get(b))));
 publish('listings',value);
 const templates=await loadTemplates();assert.ok((await templates.render('articles.html')).includes('data-page-size="3"'));assert.ok((await templates.render('projects.html')).includes('Our work together'));assert.ok((await templates.render('library.html')).includes('Try another search'));
 const {contentListing}=await import('../content-render.mjs');assert.ok(contentListing('project',[]).includes('More projects soon'));
 for(const n of [0,101,2.5])assert.throws(()=>publish('listings',{...value,articlePageSize:n}),/Articles per page/);
 assert.throws(()=>publish('listings',{...value,lists:[value.lists[0],value.lists[0]]}),/one settings entry/);
 saveSite({key:'listings',version:siteDocument('listings').version,action:'unpublish',value},'test');
 assert.equal(await (await loadTemplates()).render('articles.html'),before);
});

test('admin lead snippets display in full on either homepage without altering the article summary',async()=>{
 const records=await contentRecords(),lead=records.find(r=>r.live?.kind==='article');
 const summary=lead.live.summary,original=siteDocument('home').draft;
 const snippet='The admin chooses this introduction & its ending. '.repeat(5)+'<Keep this exact ending>';
 const render=async()=>(await loadTemplates()).render('index.html');
 const deck=html=>html.match(/<section class="lead[^>]*>[\s\S]*?<p class="deck">([\s\S]*?)<\/p>/)?.[1];
 for(const enabled of [false,true]){
  const value={...original,enabled,latest:false,lead:lead.id,leadSnippet:snippet};
  const baseline=await previewSite('home',{...value,leadSnippet:''},render);
  const saved=saveSite({key:'home',version:siteDocument('home').version,action:'save',value},'test');
  assert.notEqual(deck(await render()),htmlEscape(snippet),'draft is private');
  assert.equal(deck(await previewSite('home',value,render)),htmlEscape(snippet));
  publish('home',saved.draft);assert.equal(deck(await render()),htmlEscape(snippet));
  assert.equal((await contentRecords()).find(r=>r.id===lead.id).live.summary,summary);
  publish('home',{...value,leadSnippet:''});assert.equal(deck(await render()),deck(baseline));
 }
 publish('home',original);
});

test('homepage images have independent drafts, previews, publication and rollback',async()=>{
 const render=async()=> (await loadTemplates()).render('index.html');
 const original=siteDocument('photos').draft;
 const initial=await render();
 assert.ok(initial.includes('students.webp'));
 assert.ok(!initial.includes('Join the work'));
 assert.match(initial,/footer-links/);
 const value={...original,gallery:[{...original.gallery[2],image:'/assets/images/campus.webp',caption:'Test <caption> & text'},original.gallery[0]],feature:'/assets/images/circle.webp',featureAlt:'Example feature'};
 saveSite({key:'photos',action:'save',version:0,value},'test');
 assert.equal(await render(),initial);
 const preview=await previewSite('photos',value,render);
 assert.match(preview,/src="\/assets\/images\/campus.webp"/);
 assert.match(preview,/Test &lt;caption&gt; &amp; text/);
 assert.match(preview,/circle.webp" alt="Example feature"/);
 publish('photos',value);
 assert.equal(await render(),preview);
 assert.throws(()=>publish('photos',{...value,gallery:[]}),/at least one/);
 assert.throws(()=>publish('photos',{...value,feature:'/media/test.pdf'}),/Air is Life/);
 assert.throws(()=>publish('photos',{...value,gallery:[{...value.gallery[0],alt:''}]}),/description/);
 saveSite({key:'photos',action:'unpublish',version:siteDocument('photos').version,value},'test');
 assert.equal(await render(),initial);
});

test('homepage Our work groups live projects under the About focus areas, in both layouts',async()=>{
 const {homepage}=await import('../homepage.mjs');
 const rows=[1,2,3].map(i=>({slug:'air-'+i,live:{kind:'project',title:'Air '+i,topic:'air-quality',summary:''}}));
 rows.push({slug:'utlheist',live:{kind:'project',title:'#UTLHeist & co',topic:'corporate-accountability',status:'Campaign won',summary:'',date:'2026-12-12'}});
 rows.push({slug:'justice-for-pensioners',live:null});
 for(const configured of [true,false]){
   const html=homepage('',rows,configured);
   const area=slug=>html.match(new RegExp('<details class="sq-area" id="work-'+slug+'">[\\s\\S]*?</details>'))[0];
   assert.equal(html.match(/<details class="sq-area"/g).length,4,'one panel per About focus area');
   assert.ok(area('climate-justice').includes('href="/air-2"'));
   assert.ok(!/\d+ projects?|Coming soon/.test(html),'no project counts');
   assert.ok(area('public-accountability').includes('#UTLHeist &amp; co')&&area('public-accountability').includes('Campaign won'));
   assert.ok(area('entrepreneurship').includes('class="sq-empty"'));
   assert.ok(!html.includes('justice-for-pensioners'),'unpublished campaigns are left out');
   for(const old of ['Our achievements','Latest projects','<h2>Projects</h2>','All our work'])assert.ok(!html.includes(old),old);
 }
});

