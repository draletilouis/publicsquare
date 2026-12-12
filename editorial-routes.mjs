import { requireAdmin, session } from './admin-auth.mjs';
import { json, problem } from './http-utils.mjs';

// Keep old bookmarks working. The old write API is intentionally retired so
// publications cannot diverge between the legacy JSON model and the CMS.
export async function handleEditor(route, req, res) {
  if (!['/editor','/editor/','/api/editorial','/api/editorial/preview'].includes(route)) return false;
  try {
    if (route.startsWith('/editor') && !session(req)) { res.writeHead(303,{Location:'/admin/'}).end(); return true; }
    requireAdmin(req, req.method === 'POST');
    if (route.startsWith('/editor')) {
      if (!['GET','HEAD'].includes(req.method)) throw problem('Method not allowed.',405);
      res.writeHead(303,{Location:'/admin/content/'}).end();
    } else json(res,410,{error:'Publication editing has moved to /admin/content/ and /api/admin/content.'});
  } catch(error) {
    if (!error.status) throw error;
    json(res,error.status,{error:error.message});
  }
  return true;
}
