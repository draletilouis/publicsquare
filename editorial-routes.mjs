import { readFile } from "node:fs/promises";
import { clean, problem, records, save } from "./editorial-store.mjs";
import { loadTemplates } from "./render.mjs";
import { icon } from "./icons.mjs";

export async function handleEditor(route, req, res) {
  if (!["/editor","/editor/","/api/editorial","/api/editorial/preview"].includes(route)) return false;
  const reply=(status,value,type="application/json; charset=utf-8")=>{
    res.writeHead(status,{"Content-Type":type});
    res.end(req.method==="HEAD" ? undefined : type.startsWith("application/json") ? JSON.stringify(value) : value);
  };
  try {
    if (route.startsWith("/editor")) {
      if (!["GET","HEAD"].includes(req.method)) throw problem("Use the editorial desk to edit publications.",405);
      const page = await readFile(new URL("./editor.html",import.meta.url),"utf8");
      reply(200,page.replace(/\{\{icon:([a-z]+)\}\}/g,(_,name)=>icon(name)),"text/html; charset=utf-8");
    } else if (route==="/api/editorial" && req.method==="GET") {
      reply(200,await records());
    } else {
      if (req.method!=="POST") throw problem("Use POST to save or preview.",405);
      if (req.headers.origin!=="http://"+req.headers.host) throw problem("Open the local editorial desk and try again.",403);
      if (req.headers["content-type"]?.split(";")[0]!=="application/json") throw problem("Send an editorial form.",415);
      const chunks=[]; let size=0;
      for await (const chunk of req) {
        size+=chunk.length;
        if (size>320000) throw problem("This draft exceeds the editor size limit.",413);
        chunks.push(chunk);
      }
      let data;
      try { data=JSON.parse(Buffer.concat(chunks).toString()); } catch {throw problem("The draft could not be read.");}
      if (!data || typeof data !== "object") throw problem("The draft could not be read.");
      if (route.endsWith("/preview")) reply(200,{html:(await loadTemplates()).preview(clean(data.draft))});
      else {
        if (!["save","publish"].includes(data.action)) throw problem("Choose Save draft or Publish.");
        reply(200,await save(data));
      }
    }
  } catch(error) {
    if (!error.status) throw error;
    reply(error.status,{error:error.message,field:error.field});
  }
  return true;
}

