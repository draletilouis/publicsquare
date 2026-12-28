import {db} from './cms-db.mjs';
import {originFor} from './http-utils.mjs';

// Stable record IDs keep the count attached to the article across slug edits.
db.exec(`CREATE TABLE IF NOT EXISTS article_views (
  article_id TEXT PRIMARY KEY REFERENCES content_records(id) ON DELETE CASCADE,
  views INTEGER NOT NULL DEFAULT 0
)`);
const published = `SELECT c.id,c.slug,coalesce(v.views,0) AS views
  FROM content_records c LEFT JOIN article_views v ON v.article_id=c.id
  WHERE c.kind='article' AND c.live IS NOT NULL`;
const all = db.prepare(published);
const one = db.prepare(published+' AND c.slug=?');
const increment = db.prepare(`INSERT INTO article_views(article_id,views) VALUES (?,1)
  ON CONFLICT(article_id) DO UPDATE SET views=views+1 RETURNING views`);

// Counters are fetched independently, so they never change cached page markup.
export let viewWrites = 0;
export function handleViews(route,req,res) {
  const send = data => res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data));
  if (route==='/api/article-views' && req.method==='GET') {
    return send(Object.fromEntries(all.all().map(r=>[r.slug,r.views])));
  }
  const slug=route.match(/^\/api\/article-views\/([a-z0-9-]{1,140})$/)?.[1];
  if (!slug) return res.writeHead(404).end();
  if (!['GET','POST'].includes(req.method)) return res.writeHead(405).end();
  const post=req.method==='POST';
  if (post && (req.headers.origin!==originFor(req) || req.headers['x-article-view']!=='1')) {
    return res.writeHead(403).end();
  }
  const article=one.get(slug);
  if (!article) return res.writeHead(404).end();
  const seen=/(?:^|;\s*)psea_seen=1(?:;|$)/.test(req.headers.cookie||'');
  const bot=/bot|crawler|spider|preview|facebookexternalhit|whatsapp|headless/i.test(req.headers['user-agent']||'');
  if (post && !seen && !bot) {
    article.views=increment.get(article.id).views;
    viewWrites++;
    const secure=originFor(req).startsWith('https:')?'; Secure':'';
    res.setHeader('Set-Cookie','psea_seen=1; Path='+route+'; Max-Age=1800; HttpOnly; SameSite=Lax'+secure);
  }
  return send({views:article.views});
}
