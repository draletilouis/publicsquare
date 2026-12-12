import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

export const dataDirectory = resolve(process.env.CMS_DATA_DIR || './var');
if (process.env.NODE_ENV === 'production' && process.env.RAILWAY_ENVIRONMENT_ID) {
  const mount = process.env.RAILWAY_VOLUME_MOUNT_PATH;
  if (!mount || (dataDirectory !== resolve(mount) && !dataDirectory.startsWith(resolve(mount) + '/'))) {
    throw new Error('Attach a Railway volume and place CMS_DATA_DIR inside its mount path before accepting content.');
  }
}
mkdirSync(dataDirectory, { recursive: true });
export const db = new DatabaseSync(resolve(dataDirectory, 'cms.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
    created TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
    csrf TEXT NOT NULL, expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cms_pages (
    id TEXT PRIMARY KEY, version INTEGER NOT NULL, source_hash TEXT NOT NULL,
    draft TEXT NOT NULL, live TEXT, updated TEXT NOT NULL, published TEXT
  );
  CREATE TABLE IF NOT EXISTS page_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, page_id TEXT NOT NULL,
    version INTEGER NOT NULL, values_json TEXT NOT NULL, action TEXT NOT NULL,
    actor TEXT NOT NULL, created TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL,
    action TEXT NOT NULL, target TEXT NOT NULL, created TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS media (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL,
    bytes INTEGER NOT NULL, created TEXT NOT NULL, actor TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS editorial_records (id TEXT PRIMARY KEY, record TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS migrations (id TEXT PRIMARY KEY, created TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS content_records (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
    source_key TEXT UNIQUE, draft TEXT NOT NULL, live TEXT,
    version INTEGER NOT NULL, updated TEXT NOT NULL, published TEXT
  );
  CREATE TABLE IF NOT EXISTS content_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, content_id TEXT NOT NULL,
    version INTEGER NOT NULL, draft TEXT NOT NULL, action TEXT NOT NULL,
    actor TEXT NOT NULL, created TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS content_redirects (slug TEXT PRIMARY KEY, content_id TEXT NOT NULL REFERENCES content_records(id));
`);
// Import the old local desk once; keep the original JSON as a recovery copy.
if (!db.prepare('SELECT id FROM migrations WHERE id = ?').get('editorial-json-v1')) {
  const path = resolve(dataDirectory, 'editorial.json');
  const records = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
  transaction(() => {
    for (const record of records) db.prepare('INSERT OR IGNORE INTO editorial_records(id,record) VALUES (?,?)').run(record.id, JSON.stringify(record));
    db.prepare('INSERT INTO migrations(id,created) VALUES (?,?)').run('editorial-json-v1', new Date().toISOString());
  });
}
export function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = work(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
export function audit(actor, action, target) {
  db.prepare('INSERT INTO audit(actor, action, target, created) VALUES (?, ?, ?, ?)')
    .run(actor, action, target, new Date().toISOString());
}

if(!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='role')){db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'admin'; UPDATE users SET role='owner' WHERE id=(SELECT id FROM users ORDER BY created LIMIT 1)");}
