// Build the local site with Node.js. No packages or network access required.
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";

const root = new URL("./", import.meta.url);
const layout = await readFile(new URL("layout.html", root), "utf8");
const content = new URL("content/", root);
const files = (await readdir(content)).filter(name => name.endsWith(".html"));
const names = new Set(files.map(name => name.slice(0, -5)));
await mkdir(new URL("pages/", root), { recursive: true });

for (const file of files) {
  const source = await readFile(new URL(file, content), "utf8");
  const parts = source.match(/^<!-- (.*?) -->\s*([\s\S]+)$/);
  if (!parts) throw new Error("Missing page title in " + file);
  const [, title, main] = parts;
  const home = file === "index.html";
  const prefix = home ? "" : "../";
  const output = layout
    .replace("{{title}}", () => title)
    .replace("{{main}}", () => main.trim())
    .replaceAll("{{root}}", prefix)
    .replace(/\{\{page:([\w-]+)\}\}/g, (_, name) => {
      if (!names.has(name)) throw new Error(file + " links to missing page " + name);
      if (name === "index") return prefix + "index.html";
      return (home ? "pages/" : "") + name + ".html";
    });
  await writeFile(new URL(home ? file : "pages/" + file, root), output);
}
console.log("Built " + files.length + " pages. Open index.html to browse.");
