export const publicOrigin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : '';
export const production = process.env.NODE_ENV === 'production';
if (production && !publicOrigin) throw new Error('Set PUBLIC_ORIGIN to the HTTPS Railway domain before starting production.');
if (production && !publicOrigin.startsWith('https://')) throw new Error('Production PUBLIC_ORIGIN must use HTTPS.');
export const problem = (message, status = 400) => Object.assign(new Error(message), { status });
export function originFor(req) { return publicOrigin || 'http://' + req.headers.host; }
export function requireOrigin(req) {
  if (req.headers.origin !== originFor(req)) throw problem('Open this site’s admin dashboard and try again.', 403);
}
export async function readJson(req, limit = 500000) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw problem('Send JSON.', 415);
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw problem('The request is too large.', 413);
    chunks.push(chunk);
  }
  let result;
  try { result = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw problem('The request could not be read.'); }
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw problem('Send a JSON object.');
  return result;
}
export function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}
