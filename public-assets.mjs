import { createReadStream } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

const variants = await readFile(new URL('./web-images/manifest.json', import.meta.url), 'utf8')
  .then(JSON.parse).catch(error => {
    if (error.code === 'ENOENT') return {};
    throw error;
  });

export function acceptsWebp(headers) {
  return headers['sec-fetch-dest'] === 'image' && (headers.accept || '').split(',').some(
    item => /^\s*image\/webp\s*(?:;\s*q=(?:1(?:\.0+)?|0\.\d*[1-9]\d*))?\s*$/i.test(item)
  );
}

// Called only for allowlisted public assets. Direct downloads and old clients
// receive the original, even when a smaller WebP was generated during build.
export async function serveAsset(route, request, response, type) {
  let file = new URL('.' + route, import.meta.url);
  let info;
  const candidate = variants[route];
  if (candidate) {
    response.setHeader('Vary', 'Accept, Sec-Fetch-Dest');
    if (acceptsWebp(request.headers)) {
      const webp = new URL('./web-images/' + route.slice('/assets/'.length) + '.webp', import.meta.url);
      try {
        info = await stat(webp);
        file = webp;
        type = 'image/webp';
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  }
  info ??= await stat(file);
  if (!info.isFile()) return response.writeHead(404).end();
  const tag = 'W/"' + info.size + '-' + info.mtimeMs + '-' + type.split('/')[1] + '"';
  response.setHeader('ETag', tag);
  response.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  const matches = (request.headers['if-none-match'] || '').split(',').some(value =>
    value.trim() === '*' || value.trim().replace(/^W\//, '') === tag.slice(2));
  if (matches) return response.writeHead(304).end();
  response.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size });
  if (request.method === 'HEAD') return response.end();
  try {
    await pipeline(createReadStream(file), response);
  } catch (error) {
    if (!response.destroyed) response.destroy(error);
  }
}
