import {randomUUID} from 'node:crypto';
import {db,transaction,audit} from './cms-db.mjs';
import {problem} from './http-utils.mjs';
import {safeUrl} from './rich-text.mjs';
import {reservedSlugs,cleanPublicUrl} from './public-urls.mjs';
import {AsyncLocalStorage} from 'node:async_hooks';
import {topicTerms} from './article-topics.mjs';
const previewContext=new AsyncLocalStorage();
const field=(name,label,type='text',extra={})=>({name,label,type,...extra});
const blockFields=[field('type','Section type','choice',{options:['text','heading','image','gallery','cards','quote','statistic','download','video','cta','related']}),field('title','Heading'),field('text','Text','textarea'),field('image','Image','media'),field('alt','Image description'),field('url','Link / download / video address','url'),field('images','Gallery images','rows',{fields:[field('image','Image','media'),field('alt','Image description')]}),field('items','Selected publications','rows',{fields:[field('contentId','Publication','content')]}),field('hidden','Hide section','boolean')];

export const defaultSocials=[
 {label:'X',url:'https://x.com/PublicSquareEA'},
 {label:'YouTube',url:'https://www.youtube.com/@PublicSquareEastAfrica'}
];
const photoField=(name,label)=>field(name,label,'media',{imagesOnly:true});
const defaultPhotos=[
 ["students.webp","Track the Air, Kampala","Participants in the Track the Air run in Kampala"],
 ["a-speaker-addresses-an-audience-beside-seated-1c5c42689.jpeg","Public debate","A speaker addresses an audience alongside seated panellists"],
 ["field-art.webp","Art & Activism","Visitors discuss a portrait at an art exhibition"],
 ["circle.webp","Community dialogue","An outdoor community discussion"],
 ["field-air.webp","Air is Life","Four Air is Life participants in reflective vests beside a low wall"],
 ["owino-wide.webp","Owino Market, Kampala","Owino Market in central Kampala seen from above"]
].map(([file,caption,alt])=>({image:'/assets/images/'+file,caption,alt}));

export const modules={
 photos:{
  label:'Homepage images',
  fields:[
   field('gallery','Homepage gallery','rows',{fields:[photoField('image','Photograph'),field('caption','Caption'),field('alt','Image description')]}),
   photoField('feature','Air is Life photograph'),field('featureAlt','Air is Life image description')
  ],
  defaults:{gallery:defaultPhotos,feature:'/assets/images/research.webp',featureAlt:'Participants in the AirTrack field project'}
 },
 listings:{label:'Listing pages',fields:[field('articlePageSize','Articles per page (1–100)','number',{min:1,max:100,step:1}),field('lists','Listing settings','rows',{fields:[field('kind','Listing','choice',{options:['article','project','report','video','event','author','bulletin','library']}),field('heading','Page heading (blank keeps existing)'),field('intro','Introduction','textarea'),field('emptyText','Empty / no matching results message'),field('sort','Order','choice',{options:['default','newest','oldest','title','manual']})]})],defaults:{articlePageSize:6,lists:[]}},
 site:{label:'Site settings',fields:[field('name','Site name'),field('logo','Logo','media'),field('description','Footer description','textarea'),field('email','Contact email','email'),field('phone','Phone'),field('address','Address','textarea'),field('copyright','Copyright'),field('menu','Navigation','rows',{fields:[field('label','Label'),field('url','Destination','url'),field('group','Dropdown group (optional)')]}),field('socials','Social links','rows',{fields:[field('label','Label'),field('url','Address','url')]})],defaults:{name:'Public Square EA',logo:'/assets/images/public-square-logo.webp',description:'Ideas, Organizing, People',address:'Kampala, Uganda',email:'info@publicsquareea.org',menu:[{label:'Articles & analysis',url:'/articles',group:'Publications'},{label:'Reports & briefs',url:'/reports',group:'Publications'},{label:'Bulletins',url:'/bulletins',group:'Publications'},{label:'Videos',url:'/videos',group:'Publications'},{label:'Research library',url:'/library',group:'Publications'},{label:'Public Accountability',url:'/work-public-accountability',group:'Our work'},{label:'Climate Justice & Energy Transition',url:'/work-climate-justice',group:'Our work'},{label:'Civic Education',url:'/work-civic-education',group:'Our work'},{label:'Entrepreneurship & Innovation',url:'/work-entrepreneurship',group:'Our work'},{label:'Air quality map',url:'/air-quality-map',group:'Air quality'},{label:'Air quality projects',url:'/air-quality',group:'Air quality'},{label:'Weekly air bulletins',url:'/air-archive',group:'Air quality'},{label:'About Public Square',url:'/about',group:'About'},{label:'Our team',url:'/team',group:'About'},{label:'Contact',url:'/contact',group:'About'}],socials:defaultSocials}},
 home:{label:'Homepage',fields:[field('enabled','Use managed homepage','boolean'),field('latest','Automatically select latest article as lead','boolean'),field('lead','Lead story','content'),field('leadSnippet','Lead story snippet (blank uses article summary)','textarea'),field('leadImage','Override lead image','media'),field('leadAlt','Lead image description'),field('intro','Homepage introduction','textarea'),field('leadEyebrow','Lead topic label'),field('leadButton','Lead button label'),field('leadCaption','Lead image caption'),field('storiesHeading','Featured stories heading'),field('storiesButton','All articles link label'),field('bulletinEyebrow','Bulletin topic label'),field('bulletinButton','Bulletin button label'),field('mapButton','Air map link label'),field('bulletinCaption','Bulletin image caption'),field('partnersHeading','Partners heading'),field('bulletin','Featured bulletin','content'),field('project','Featured project','content'),field('sections','Homepage sections (move to reorder)','rows',{fields:[field('type','Section','choice',{options:['lead','bulletin','project','stories','partners']}),field('hidden','Hide section','boolean')]}),field('stories','Featured stories','rows',{fields:[field('contentId','Publication','content')]})],defaults:{enabled:false,latest:true,sections:[{type:'lead'},{type:'bulletin'},{type:'stories'},{type:'partners'}],stories:[]}},
 pages:{label:'Page sections',fields:[field('pages','Pages','rows',{fields:[field('slug','Page address'),field('title','Page title'),field('blocks','Sections','rows',{fields:blockFields})]})],defaults:{pages:[]}},
 taxonomy:{label:'Categories & tags',fields:[field('terms','Reusable terms','rows',{fields:[field('slug','Stable identifier'),field('name','Display name'),field('type','Type','choice',{options:['category','tag']})]}),field('relations','Related publications','rows',{fields:[field('source','Publication','content'),field('target','Related publication','content')]})],defaults:{terms:[...topicTerms],relations:[]}},
 people:{label:'Team & partners',fields:[field('team','Featured team profiles (order shown)','rows',{fields:[field('contentId','Author profile','content')]}),field('partners','Partners','rows',{fields:[field('name','Partner name'),field('image','Logo','media'),field('alt','Logo description'),field('text','Description','textarea'),field('url','Website','url')]})],defaults:{team:[],partners:[]}},
 map:{label:'Map settings',fields:[field('title','Map title'),field('methodology','Methodology','textarea'),field('intro','Introduction','textarea'),field('guidance','Public guidance','textarea'),field('latitude','Default latitude','number'),field('longitude','Default longitude','number'),field('zoom','Default zoom','number'),field('legend','PM2.5 legend (µg/m³)','rows',{fields:[field('minimum','Lower concentration threshold','number'),field('label','Label'),field('color','Colour (hex, e.g. #ff0000)')]}),field('legendSource','Legend source page','url'),field('legendReviewed','I reviewed the legend, units and source before publishing','boolean')],defaults:{title:'Kampala community air quality map',intro:'Community portable-monitor observations describe sampled journeys rather than continuous citywide monitoring.',methodology:'Statistics use all published readings matching the filters; dense views sample displayed points. Invalid coordinates are withheld. Recording timezones are unconfirmed.',guidance:'Read the data guide for context, limitations and how to interpret these observations.',latitude:.3136,longitude:32.5811,zoom:12,legend:[{minimum:0,label:'0–12.0',color:'#00ff00'},{minimum:12.1,label:'12.1–35.4',color:'#ffff00'},{minimum:35.5,label:'35.5–55.4',color:'#ffa500'},{minimum:55.5,label:'55.5–150.4',color:'#ff0000'},{minimum:150.5,label:'150.5–250.4',color:'#800080'},{minimum:250.5,label:'250.5+',color:'#800000'}],legendSource:'https://www.publicsquareea.org/air-quality-map',legendReviewed:false}},
 seo:{label:'SEO, sharing & redirects',fields:[field('description','Default description','textarea'),field('image','Default sharing image','media'),field('pages','Page metadata','rows',{fields:[field('path','Page path, e.g. /about'),field('title','Search title'),field('description','Description','textarea'),field('image','Sharing image','media'),field('canonical','Canonical HTTPS address','url'),field('noindex','Exclude from indexing','boolean')]}),field('redirects','Redirects','rows',{fields:[field('from','Old path'),field('to','Destination','url')]})],defaults:{description:'Ideas, organizing and people from Public Square EA.',image:'/assets/images/public-square-logo.webp',pages:[],redirects:[]}},
 email:{label:'Enquiry notifications',fields:[field('enabled','Enable enquiry email notifications','boolean'),field('recipient','Notification recipient','email'),field('sender','Sender email','email')],defaults:{enabled:false,recipient:'',sender:''}}
};
db.exec(`CREATE TABLE IF NOT EXISTS site_documents(key TEXT PRIMARY KEY,version INTEGER NOT NULL,draft TEXT NOT NULL,live TEXT);
CREATE TABLE IF NOT EXISTS site_revisions(id INTEGER PRIMARY KEY,key TEXT NOT NULL,version INTEGER NOT NULL,data TEXT NOT NULL,action TEXT NOT NULL,actor TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS enquiry_state(id TEXT PRIMARY KEY,status TEXT NOT NULL,assignee TEXT NOT NULL,note TEXT NOT NULL,version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS content_tasks(id TEXT PRIMARY KEY,content_id TEXT NOT NULL,version INTEGER NOT NULL,kind TEXT NOT NULL,due TEXT,status TEXT NOT NULL,actor TEXT NOT NULL,created TEXT NOT NULL);`);
function clean(fields,input){const result={};for(const f of fields){const value=input?.[f.name];if(f.type==='rows'){if(value!==undefined&&!Array.isArray(value))throw problem('Check '+f.label);if((value||[]).length>100)throw problem('Limit '+f.label+' to 100 entries.');result[f.name]=(value||[]).map(row=>clean(f.fields,row));}else if(f.type==='boolean')result[f.name]=value===true;else if(f.type==='number'){result[f.name]=Number(value||0);if(!Number.isFinite(result[f.name])||(f.min!==undefined&&result[f.name]<f.min)||(f.max!==undefined&&result[f.name]>f.max)||(f.step===1&&!Number.isInteger(result[f.name])))throw problem('Check '+f.label);}else{result[f.name]=String(value||'').trim();if(result[f.name].length>(f.type==='textarea'?10000:2000))throw problem(f.label+' is too long.');if(['url','media'].includes(f.type)&&result[f.name]&&!safeUrl(result[f.name],f.type==='media'))throw problem('Enter a valid address for '+f.label);if(f.type==='email'&&result[f.name]&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result[f.name]))throw problem('Enter a valid email.');if(f.type==='choice'&&!f.options.includes(result[f.name]))throw problem('Choose '+f.label);}}return result;}
export function siteDocument(key){
 const schema=modules[key];if(!schema)throw problem('Settings not found.',404);
 const row=db.prepare('SELECT * FROM site_documents WHERE key=?').get(key),draft=row?JSON.parse(row.draft):structuredClone(schema.defaults);
 for(const [name,value]of Object.entries(schema.defaults))if(draft[name]===undefined)draft[name]=structuredClone(value);
 return {key,label:schema.label,fields:schema.fields,version:row?.version||0,draft,live:row?.live?JSON.parse(row.live):null,revisions:db.prepare('SELECT id,version,action,actor,created FROM site_revisions WHERE key=? ORDER BY id DESC LIMIT 30').all(key)};
}
export function liveSite(key){const preview=previewContext.getStore();if(preview?.key===key)return preview.value;if(!modules[key])throw problem('Settings not found.',404);const row=db.prepare('SELECT live FROM site_documents WHERE key=?').get(key);return row?.live?JSON.parse(row.live):null;}
function cleanDocument(key,value){
 const data=clean(modules[key].fields,value);
 if(key==='photos'){
  const validImage=url=>/^\/(assets|media)\/[^?#]+\.(jpe?g|png|webp)$/i.test(url);
  if(!data.gallery.length)throw problem('Keep at least one gallery photograph.');
  for(const [i,item] of data.gallery.entries()){
   if(!validImage(item.image)||!item.alt)throw problem('Choose an image and enter a description for photograph '+(i+1)+'.');
  }
  if(!validImage(data.feature)||!data.featureAlt)throw problem('Choose an Air is Life photograph and enter its description.');
 }
 return data;
}
export function previewSite(key,value,work){if(!modules[key])throw problem('Settings not found.');return previewContext.run({key,value:cleanDocument(key,value)},work);}
export function saveSite(input,actor){const old=siteDocument(input.key);if(!['save','publish','restore','unpublish'].includes(input.action))throw problem('Choose a save action.');let value=input.value;if(input.action==='restore'){const r=db.prepare('SELECT data FROM site_revisions WHERE id=? AND key=?').get(input.revisionId,input.key);if(!r)throw problem('Revision not found.');value=JSON.parse(r.data);}const data=cleanDocument(input.key,value);
 if(input.key==='listings'&&data.lists.some(l=>l.kind==='library'&&!['default','title'].includes(l.sort)))throw problem('Use default or title order for the research library.');
 if(input.key==='listings'&&new Set(data.lists.map(l=>l.kind)).size!==data.lists.length)throw problem('Use one settings entry per listing.');
 if(input.key==='pages'){const seen=new Set();for(const p of data.pages){if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)||!p.title||seen.has(p.slug))throw problem('Each page needs a unique lowercase address and title.');if(reservedSlugs.has(p.slug)||['index','site-layout'].includes(p.slug))throw problem('Manage the homepage separately.');if(db.prepare('SELECT id FROM content_records WHERE slug=? OR source_key=?').get(p.slug,p.slug))throw problem('Edit publication pages in the Content library.');seen.add(p.slug);}}
 if(input.key==='taxonomy'){const seen=new Set();for(const term of data.terms){if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(term.slug)||!term.name||seen.has(term.type+term.slug))throw problem('Terms need a unique stable identifier and display name.');seen.add(term.type+term.slug);}}
 if(input.key==='map'&&(Math.abs(data.latitude)>90||Math.abs(data.longitude)>180||data.zoom<3||data.zoom>19))throw problem('Check the default map location and zoom (3–19).');
 if(input.key==='map'){if(!data.legend.length||data.legend.length>12||data.legend[0].minimum!==0||data.legend.some((item,i)=>!item.label||!/^#[a-f0-9]{6}$/i.test(item.color)||(i>0&&item.minimum<=data.legend[i-1].minimum)))throw problem('Use 1–12 ascending legend thresholds starting at zero, with labels and six-digit hex colours.');const changed=JSON.stringify(data.legend)!==JSON.stringify(old.live?.legend||modules.map.defaults.legend);if(input.action==='publish'&&changed&&(!data.legendReviewed||!data.legendSource.startsWith('https://')))throw problem('Review legend changes and provide an HTTPS source before publishing.');}
 if(input.key==='seo'){for(const page of data.pages){if(!page.path.startsWith('/')||page.path.startsWith('//')||/[\s<>]/.test(page.path))throw problem('Use a public page path for metadata.');if(page.canonical&&!page.canonical.startsWith('https://'))throw problem('Canonical addresses must use HTTPS.');}for(const r of data.redirects){if(!/^\/[a-z0-9/_-]+(?:\.html)?$/.test(r.from)||r.from.startsWith('/admin')||r.from.startsWith('/api')||!/^https?:\/\/|^\//.test(r.to)||r.from===r.to.split(/[?#]/)[0])throw problem('Choose a public old path and a different destination.');}const redirects=new Map(data.redirects.map(r=>[cleanPublicUrl(r.from),cleanPublicUrl(r.to).split(/[?#]/)[0]]));for(const start of redirects.keys()){const seen=new Set();let p=start;while(redirects.has(p)){if(seen.has(p))throw problem('Redirects contain a loop.');seen.add(p);p=redirects.get(p);}}}
 if(input.key==='email'&&data.enabled&&(!data.recipient||!data.sender||!process.env.MAIL_WEBHOOK_URL?.startsWith('https://')))throw problem('Configure an HTTPS MAIL_WEBHOOK_URL on the server and enter sender/recipient before enabling email.');
 transaction(()=>{const fresh=siteDocument(input.key);if(fresh.version!==Number(input.version||0))throw problem('Settings changed. Reload before saving.',409);const version=fresh.version+1,json=JSON.stringify(data),live=input.action==='publish'?json:input.action==='unpublish'?null:fresh.live?JSON.stringify(fresh.live):null;db.prepare('INSERT INTO site_documents VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET version=excluded.version,draft=excluded.draft,live=excluded.live').run(input.key,version,json,live);db.prepare('INSERT INTO site_revisions(key,version,data,action,actor,created) VALUES (?,?,?,?,?,?)').run(input.key,version,json,input.action,actor,new Date().toISOString());audit(actor,'settings.'+input.action,input.key);});return siteDocument(input.key);
}
export function siteLibrary(){return Object.keys(modules).map(key=>{const d=siteDocument(key);return {key,label:d.label,state:!d.live?'Not published':JSON.stringify(d.live)===JSON.stringify(d.draft)?'Published':'Draft changes'};});}

export function listingSettings(kind){const config=liveSite('listings');return {...(config?.lists||[]).find(l=>l.kind===kind),pageSize:config?.articlePageSize||6};}
// Imported records share a migration timestamp, not a publication date.
export function listingDates(record) {
  const d = record.live;
  const published = record.sourceKey ? '' : record.published || '';
  return {date: d.date || d.eventStart || d.end || d.start || published.slice(0,10), published};
}

export function newestFirst(a,b) {
  return (b.date || b.eventStart || '').localeCompare(a.date || a.eventStart || '')
    || (b.published || '').localeCompare(a.published || '')
    || (a.sortOrder || 0) - (b.sortOrder || 0);
}

export function sortListing(items,order='default',fallback='newest'){
  const mode=order==='default'?fallback:order;
  return [...items].sort((a,b)=>{
    if(mode==='title') return (a.title||'').localeCompare(b.title||'','en');
    if(mode==='manual') return (a.sortOrder||0)-(b.sortOrder||0);
    if(mode==='oldest') return (a.date||a.eventStart||'').localeCompare(b.date||b.eventStart||'') || newestFirst(a,b);
    return newestFirst(a,b);
  });
}
