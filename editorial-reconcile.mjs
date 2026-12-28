import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { db, transaction, audit } from './cms-db.mjs';
import { siteDocument } from './site-manager.mjs';
import { topicTerms } from './article-topics.mjs';
import { sanitizeHtml } from './rich-text.mjs';

export const articleCategories = JSON.parse(readFileSync(new URL('./content-snapshots/article-categories-2026-12-13.json', import.meta.url), 'utf8'));
const migration = 'article-authors-and-categories-2026-12-13-v1';
const actor = 'editorial-reconciliation';
const categories = [ ['politics','Politics & accountability'], ['economy','Economy'], ['climate','Climate & environment'], ['air','Air quality'], ['society','Society'], ['news','Organisation news'] ].map(([slug,name])=>({slug,name,type:'category'}));

// Patch only author relationships and categories; preserve live and draft text independently.
export function reconcileEditorialMetadata() {
  if (db.prepare('SELECT id FROM migrations WHERE id=?').get(migration)) return;
  const now = new Date().toISOString();
  transaction(() => {
    const rows = db.prepare('SELECT * FROM content_records').all();
    const profiles = rows.filter(r=>r.kind==='author');
    const writingName = row => { const p=JSON.parse(row.live || row.draft); return p.bylineName || p.title; };
    function update(row,draft,live) {
      const version=row.version+1, json=JSON.stringify(draft);
      db.prepare('UPDATE content_records SET draft=?,live=?,version=?,updated=? WHERE id=?').run(json,live?JSON.stringify(live):null,version,now,row.id);
      db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(row.id,version,json,'metadata-reconcile',actor,now);
      audit(actor,'content.metadata-reconcile',row.id);
    }
    const names = new Set(rows.filter(r=>r.kind==='article').flatMap(r=>[JSON.parse(r.draft),r.live&&JSON.parse(r.live)].filter(Boolean).map(d=>d.author?.trim()).filter(Boolean)));
    for (const name of names) {
      if(profiles.some(p=>writingName(p)===name))continue;
      // The existing staff profile uses surname-first order; keep its identity and biography.
      const existing=name==='Herbert Abaho' && profiles.find(p=>writingName(p)==='Abaho Herbert');
      if(existing){
        const draft=JSON.parse(existing.draft),live=existing.live?JSON.parse(existing.live):null;
        draft.bylineName=name;if(live)live.bylineName=name;
        update(existing,draft,live);existing.draft=JSON.stringify(draft);existing.live=live?JSON.stringify(live):null;
        continue;
      }
      const id=randomUUID(),base='author-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'' );
      let slug=base;for(let n=2;db.prepare('SELECT id FROM content_records WHERE slug=?').get(slug);n++)slug=base+'-'+n;
      const data={kind:'author',slug,title:name,bylineName:name,summary:'',bodyHtml:'',role:'',contributorOnly:true};
      const json=JSON.stringify(data);
      db.prepare('INSERT INTO content_records(id,kind,slug,source_key,draft,live,version,updated,published) VALUES (?,?,?,?,?,?,?,?,?)').run(id,'author',slug,null,json,json,1,now,now);
      db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(id,1,json,'metadata-reconcile',actor,now);
      profiles.push({id,draft:json,live:json});audit(actor,'author.created',id);
    }
    for(const row of rows.filter(r=>r.kind==='article')){
      const draft=JSON.parse(row.draft),live=row.live?JSON.parse(row.live):null;
      for(const data of [draft,live].filter(Boolean)){
        if(!data.authorId){const profile=profiles.find(p=>p.live&&writingName(p)===data.author?.trim());if(profile)data.authorId=profile.id;}
        const category=articleCategories[row.slug];
        if(category)data.topic=category;
        else if(!data.topic?.trim()||/^uncategori[sz]ed$/i.test(data.topic))data.topic='society';
      }
      if(JSON.stringify(draft)!==row.draft || JSON.stringify(live)!==row.live)update(row,draft,live);
    }
    const doc=siteDocument('taxonomy');
    const merge=value=>({...value,terms:[...(value.terms||[]).filter(t=>!categories.some(c=>c.type===t.type&&c.slug===t.slug)),...categories]});
    const draft=merge(doc.draft),live=merge(doc.live||doc.draft),version=doc.version+1,json=JSON.stringify(draft);
    db.prepare('INSERT INTO site_documents(key,version,draft,live) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET version=excluded.version,draft=excluded.draft,live=excluded.live').run('taxonomy',version,json,JSON.stringify(live));
    db.prepare('INSERT INTO site_revisions(key,version,data,action,actor,created) VALUES (?,?,?,?,?,?)').run('taxonomy',version,json,'metadata-reconcile',actor,now);
    db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run(migration,now);
  });
}

// 2026-12-15: replace the six imported categories with the eight topics chosen by the editorial team.
export const articleTopics = JSON.parse(readFileSync(new URL('./content-snapshots/article-topics-2026-12-15.json', import.meta.url), 'utf8'));
const topicMigration = 'article-topics-2026-12-15-v1';
const retiredTopics = { politics:'public-accountability', economy:'public-accountability', climate:'climate-environment', air:'air-quality', society:'editorial', news:'editorial' };

// Only articles still carrying a retired category move; anything an editor has since chosen is left alone.
export function reassignArticleTopics() {
  if (db.prepare('SELECT id FROM migrations WHERE id=?').get(topicMigration)) return;
  const now = new Date().toISOString();
  transaction(() => {
    for (const row of db.prepare("SELECT * FROM content_records WHERE kind='article'").all()) {
      const draft=JSON.parse(row.draft),live=row.live?JSON.parse(row.live):null;
      for (const data of [draft,live].filter(Boolean)) {
        const current=data.topic?.trim()||'';
        if (current && !(current in retiredTopics) && !/^uncategori[sz]ed$/i.test(current)) continue;
        data.topic = articleTopics[row.slug] || retiredTopics[current] || 'editorial';
      }
      if (JSON.stringify(draft)===row.draft && JSON.stringify(live)===row.live) continue;
      const version=row.version+1,json=JSON.stringify(draft);
      db.prepare('UPDATE content_records SET draft=?,live=?,version=?,updated=? WHERE id=?').run(json,live?JSON.stringify(live):null,version,now,row.id);
      db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(row.id,version,json,'topic-reassign',actor,now);
      audit(actor,'content.topic-reassign',row.id);
    }
    const doc=siteDocument('taxonomy');
    const swap=value=>({...value,terms:[...(value.terms||[]).filter(t=>t.type!=='category'),...topicTerms]});
    const draft=swap(doc.draft),live=swap(doc.live||doc.draft),version=doc.version+1,json=JSON.stringify(draft);
    db.prepare('INSERT INTO site_documents(key,version,draft,live) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET version=excluded.version,draft=excluded.draft,live=excluded.live').run('taxonomy',version,json,JSON.stringify(live));
    db.prepare('INSERT INTO site_revisions(key,version,data,action,actor,created) VALUES (?,?,?,?,?,?)').run('taxonomy',version,json,'topic-reassign',actor,now);
    db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run(topicMigration,now);
  });
}

// 2026-12-15: projects are grouped on the Projects page by topic (air quality first), and the two won campaigns
// become projects of their own, so readers find the campaign under Projects and its statements under Publications.
const projectMigration = 'project-groups-2026-12-15-v1';
const airProjects = ['air-is-life','kampala-airwatch','portable-monitors','kampala-breathes','ucaii','airtrack-premium-uganda-pilot','greenlyf-mubs'];
const otherProjects = {'art-and-activism':'political-civil-rights'};
const list = items => '<ul>'+items.map(([slug,title])=>'<li><a href="{{page:'+slug+'}}">'+title+'</a></li>').join('')+'</ul>';
export const campaignProjects = [
  {kind:'project',slug:'utlheist',title:'#UTLHeist: the Uganda Telecom transaction',topic:'corporate-accountability',status:'Campaign won',date:'2026-12-12',
   summary:'Public Square closed #UTLHeist following a directive to terminate the transaction with Rowad Capital.',
   cover:'/assets/wix/5f03bd12b002a42ebaf5.jpeg',coverAlt:'Letter from the President on the status of the Uganda Telecom capitalisation, received by the Ministry of ICT on 11 December 2026',
   bodyHtml:'<p>Public Square closed #UTLHeist following a directive to terminate the transaction with Rowad Capital.</p><h2>Statements and analysis</h2>'+list([['public-square-ea-statement-closing-the-utlheist-campaign','Statement: closing the #UTLHeist campaign'],['better-days-at-uganda-telecom','Better days at Uganda Telecom?']])},
  {kind:'project',slug:'justice-for-pensioners',title:'#JusticeForPensioners',topic:'economic-social-cultural-rights',status:'Campaign won',date:'2026-12-05',
   summary:'The Court of Appeal dismissed a bid for 20% of awards due to more than 1,600 former employees.',
   cover:'/assets/wix/6dff7752e36033a0d0a0.jpeg',coverAlt:'The first pages of the Court of Appeal ruling in Civil Application No. 562 of 2022',
   bodyHtml:'<p>The Court of Appeal dismissed a bid for 20% of awards due to more than 1,600 former employees.</p><h2>Statements and analysis</h2>'+list([['justiceforpensioners-concludes-in-success-for-more-than-1-600-pensioners','#JusticeForPensioners concludes in success for more than 1,600 pensioners'],['court-of-appeal-dismisses-bid-to-divert-20-percent-of-pensioners-awards',"Court of Appeal dismisses bid to divert 20 percent of pensioners' awards"]])}
];

export function groupProjects() {
  if (db.prepare('SELECT id FROM migrations WHERE id=?').get(projectMigration)) return;
  const now = new Date().toISOString();
  transaction(() => {
    const topicFor = slug => airProjects.includes(slug) ? 'air-quality' : otherProjects[slug];
    for (const row of db.prepare("SELECT * FROM content_records WHERE kind='project'").all()) {
      const topic = topicFor(row.slug); if (!topic) continue;
      const draft=JSON.parse(row.draft),live=row.live?JSON.parse(row.live):null;
      for (const data of [draft,live].filter(Boolean)) if (!data.topic) data.topic = topic;
      if (JSON.stringify(draft)===row.draft && JSON.stringify(live)===row.live) continue;
      const version=row.version+1,json=JSON.stringify(draft);
      db.prepare('UPDATE content_records SET draft=?,live=?,version=?,updated=? WHERE id=?').run(json,live?JSON.stringify(live):null,version,now,row.id);
      db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(row.id,version,json,'project-group',actor,now);
      audit(actor,'content.project-group',row.id);
    }
    for (const data of campaignProjects) {
      if (db.prepare('SELECT id FROM content_records WHERE slug=?').get(data.slug)) continue;
      const id=randomUUID(),json=JSON.stringify(data);
      db.prepare('INSERT INTO content_records(id,kind,slug,source_key,draft,live,version,updated,published) VALUES (?,?,?,?,?,?,?,?,?)').run(id,'project',data.slug,null,json,json,1,now,now);
      db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(id,1,json,'project-group',actor,now);
      audit(actor,'project.created',id);
    }
    db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run(projectMigration,now);
  });
}

export function publishCourtFeesEditorial() {
  publishEditorial('court-fees-editorial-2026-12-26', {
    slug:'justice-at-a-premium-why-raising-court-fees-in-a-clogged-system-shuts-out-the-poor',
    title:'Justice at a Premium: Why Raising Court Fees in a Clogged System Shuts Out the Poor',
    summary:'New court fees took effect on 4 December 2026. What they cost ordinary Ugandans, and three reforms to keep justice within reach.',
    date:'2026-12-26'
  });
}

export function publishSifunaEditorial() {
  const slug='would-an-edwin-sifuna-presidency-cause-meaningful-change-for-kampala';
  publishEditorial('sifuna-kampala-2026-12-28', {
    slug,
    title:'Would an Edwin Sifuna Presidency Cause Meaningful Change for Kampala?',
    summary:"Long before Nairobi Senator Edwin Sifuna began drawing crowds ahead of Kenya's August 2027 election his story began in Western Kenya.",
    date:'2026-12-28',
    cover:'/assets/images/edwin-sifuna-2024.jpg',
    coverAlt:'Edwin Sifuna speaking into a handheld microphone at an outdoor event in 2024.'
  });
  // Apply the revised introduction once, retaining the record ID, views and publication date.
  const migrationId='sifuna-kampala-2026-12-28-v2';
  if (db.prepare('SELECT id FROM migrations WHERE id=?').get(migrationId)) return;
  const summary="Nairobi Senator Edwin Sifuna, the leading opposition presidential contender in Kenya's August 2027 election, represents a sharp break from the politics of tribal kingpins and political dynasties.";
  const second="That positioning gives him a strong platform to rally younger Kenyans angry with their country\u2019s tribal and dynastic politics. Even against incumbent President William Ruto, who rose to the presidency in 2022 on a hustler narrative without a political family backing, Sifuna emerges looking more statesmanly.";
  const original=readFileSync(new URL('./content-snapshots/sifuna-kampala-2026-12-28.html',import.meta.url),'utf8');
  const bodyHtml=sanitizeHtml(original.trim()
    .replace(/<p>Long before[^<]+<\/p>/, '<p>'+summary+'</p>\n\n<p>'+second+'</p>')
    .replace('Kakamega and William Ruto','Kakamega and Ruto')
    .replace('TheWhat Coalition','The Coalition'));
  const now=new Date().toISOString();
  transaction(()=>{
    const row=db.prepare("SELECT id,version,live,draft FROM content_records WHERE kind='article' AND slug=? AND live IS NOT NULL").get(slug);
    if (row) {
      const live=JSON.stringify({...JSON.parse(row.live),summary,bodyHtml});
      if (live!==row.live) {
        const draft=row.draft===row.live ? live : row.draft;
        const version=row.version+1;
        db.prepare('UPDATE content_records SET draft=?,live=?,version=?,updated=? WHERE id=?').run(draft,live,version,now,row.id);
        db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(row.id,version,live,'publish',actor,now);
        audit(actor,'content.publish',row.id);
      }
    }
    db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run(migrationId,now);
  });
}

// Publish each snapshot once. Respect existing slugs and later CMS edits or unpublishing.
function publishEditorial(snapshot, {slug,title,summary,date,cover='',coverAlt=''}) {
  const migrationId=snapshot+'-v1', author='Public Square';
  if (db.prepare('SELECT id FROM migrations WHERE id=?').get(migrationId)) return;
  const bodyHtml=sanitizeHtml(readFileSync(new URL('./content-snapshots/'+snapshot+'.html', import.meta.url), 'utf8').trim());
  const now = new Date().toISOString();
  transaction(() => {
    if (!db.prepare('SELECT id FROM content_records WHERE slug=?').get(slug)) {
      const profile=db.prepare("SELECT id,live FROM content_records WHERE kind='author' AND live IS NOT NULL").all().find(r=>{const p=JSON.parse(r.live);return (p.bylineName||p.title)===author;});
      const id=randomUUID(),json=JSON.stringify({kind:'article',slug,title,summary,
        bodyHtml,author,authorId:profile?.id||'',date,topic:'editorial',tags:'',cover,coverAlt,sortOrder:0});
      db.prepare('INSERT INTO content_records(id,kind,slug,source_key,draft,live,version,updated,published) VALUES (?,?,?,?,?,?,?,?,?)').run(id,'article',slug,null,json,json,1,now,now);
      db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)').run(id,1,json,'publish',actor,now);
      audit(actor,'content.publish',id);
    }
    db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run(migrationId,now);
  });
}
