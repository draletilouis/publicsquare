import { handleEditor } from "./editorial-routes.mjs";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { gzip } from "node:zlib";
import { promisify } from "node:util";
import { loadTemplates, project } from "./render.mjs";

const port = Number(process.env.PORT || 4173);
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".webp": "image/webp", ".pdf": "application/pdf",
};
const inbox = new URL("var/inquiries/", project);
const compress = promisify(gzip);

async function saveInquiry(request, response) {
  const reply = (status, message) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ message }));
  };
  if (request.headers.origin !== "http://" + request.headers.host) return reply(403, "Open the local contact page and try again.");
  if (request.headers["content-type"] !== "application/json") return reply(415, "Send the form as JSON.");
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 32768) return reply(413, "Please shorten your message.");
    chunks.push(chunk);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { return reply(400, "Check the form and try again."); }
  const field = key => typeof data?.[key] === "string" ? data[key].trim() : "";
  const name = field("name"), email = field("email"), message = field("message");
  if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || email.length > 254 || !message || message.length > 5000) {
    return reply(400, "Enter your name, a valid email address and a message of up to 5,000 characters.");
  }
  await mkdir(inbox, { recursive: true });
  await writeFile(new URL(randomUUID() + ".json", inbox), JSON.stringify({
    receivedAt: new Date().toISOString(), name, email, message
  }, null, 2), { flag: "wx" });
  return reply(201, "Your enquiry was saved to this project’s local inbox.");
}

const server = createServer(async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  try {
    const host = request.headers.host;
    if (!["127.0.0.1:" + port, "localhost:" + port].includes(host)) {
      response.writeHead(403).end();
      return;
    }
    const route = new URL(request.url, "http://" + host).pathname;
    if (await handleEditor(route, request, response)) return;
    if (request.method === "POST" && route === "/api/inquiries") {
      await saveInquiry(request, response);
      return;
    }
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405).end();
      return;
    }
    const page = route === "/" || route === "/index.html"
      ? "index.html" : route.match(/^\/pages\/([a-z0-9-]+\.html)$/)?.[1];
    let body, type;
    if (page) {
      body = await (await loadTemplates()).render(page);
      type = types[".html"];
    } else if (route === "/map/index.html" || /^\/assets\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.[a-z0-9]+$/i.test(route)) {
      body = await readFile(new URL(route.slice(1), project));
      type = types[extname(route)];
    }
    if (body == null || !type) {
      response.writeHead(404).end("Page not found");
      return;
    }
    if (type.startsWith("text/")) {
      response.setHeader("Vary", "Accept-Encoding");
      const encodings = (request.headers["accept-encoding"] || "").split(",");
      const gzipAllowed = encodings.some(value => /^\s*gzip\s*(?:;\s*q=(?:1(?:\.0+)?|0\.\d*[1-9]\d*))?\s*$/i.test(value));
      if (gzipAllowed) {
        body = await compress(body);
        response.setHeader("Content-Encoding", "gzip");
      }
    }
    response.writeHead(200, { "Content-Type": type, "Content-Length": Buffer.byteLength(body) });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch (error) {
    if (error.code === "ENOENT") response.writeHead(404).end("Page not found");
    else {
      console.error(error.message);
      response.writeHead(500).end("The local server could not complete this request.");
    }
  }
});
server.listen(port, "127.0.0.1", () => console.log("Public Square EA is open at http://127.0.0.1:" + port));
