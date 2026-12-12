import { readFileSync, readdirSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { db, transaction, audit } from './cms-db.mjs';
import { sanitizeHtml } from './rich-text.mjs';

export const wixSnapshot = JSON.parse(readFileSync(new URL('./content-snapshots/wix-2026-12-12.json', import.meta.url), 'utf8'));
const migrationId = 'wix-published-reconciliation-2026-12-12-v1';

// One complete, versioned source snapshot. Never overwrite subsequent CMS work.
export function reconcileWixSnapshot() {
  if (db.prepare('SELECT id FROM migrations WHERE id=?').get(migrationId)) return;
  const files = new Set(readdirSync(new URL('./content/', import.meta.url)).map(f => f.replace(/\.html$/, '')));
  const now = new Date().toISOString();
  transaction(() => {
    for (const source of wixSnapshot.records) {
      const old = db.prepare('SELECT * FROM content_records WHERE slug=?').get(source.draft.slug);
      if (old && old.version !== 1) {
        audit('wix-reconciliation', 'wix.conflict-preserved', old.id);
        continue;
      }
      const previous = old ? JSON.parse(old.draft) : {};
      const draft = { ...previous, ...source.draft, bodyHtml: sanitizeHtml(source.draft.bodyHtml) };
      // Linking by a similar name can silently replace the exact source byline.
      // Only reuse a profile whose published writing name matches exactly.
      const profile = db.prepare("SELECT id,live FROM content_records WHERE kind='author' AND live IS NOT NULL").all().find(r => {
        const p = JSON.parse(r.live); return (p.bylineName || p.title) === draft.author;
      });
      draft.authorId = profile?.id || '';
      const id = old?.id || randomUUID(), version = (old?.version || 0) + 1;
      const json = JSON.stringify(draft);
      const sourceKey = old?.source_key || (files.has(draft.slug) ? draft.slug : null);
      db.prepare('INSERT INTO content_records(id,kind,slug,source_key,draft,live,version,updated,published) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET draft=excluded.draft,live=excluded.live,version=excluded.version,updated=excluded.updated,published=excluded.published')
        .run(id,draft.kind,draft.slug,sourceKey,json,json,version,now,source.firstPublishedDate || now);
      db.prepare('INSERT INTO content_revisions(content_id,version,draft,action,actor,created) VALUES (?,?,?,?,?,?)')
        .run(id,version,json,'wix-reconcile','wix-reconciliation',now);
      audit('wix-reconciliation','wix.reconciled',id);
    }
    db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run(migrationId,now);
    audit('wix-reconciliation','wix.snapshot',createHash('sha256').update(JSON.stringify(wixSnapshot)).digest('hex'));
  });
}
