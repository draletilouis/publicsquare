import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { db, transaction, audit } from './cms-db.mjs';
import { siteDocument } from './site-manager.mjs';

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
