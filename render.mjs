import { readFile, readdir } from "node:fs/promises";
import { libraryMarkup } from "./catalogue.mjs";
import { records } from "./editorial-store.mjs";
import { keyOf, editionPage, libraryEntry, populate } from "./editions.mjs";
import { icon } from "./icons.mjs";

export const project = new URL("./", import.meta.url);
const content = new URL("content/", project);

// Each entry keeps the source label and URL used by the author.
function articleLinks(markup) {
  const links = new Map();
  for (const match of markup.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = match[2].replace(/<[^>]*>/g, "").trim();
    if (label && !links.has(match[1])) links.set(match[1], label);
  }
  if (!links.size) return "";
  const items = [...links].map(([href, label]) => '<li><a href="' + href + '">' + label + '</a></li>').join("");
  return '<details class="article-links"><summary>Links in this article</summary><ul>' + items + '</ul></details>';
}

export async function loadTemplates() {
  const originals = (await readdir(content)).filter(file => /^[a-z0-9-]+\.html$/.test(file));
  const published = (await records()).filter(r=>r.live).sort((a,b)=>b.live.date.localeCompare(a.live.date) || b.published.localeCompare(a.published));
  const editions = new Map(published.map(record=>[keyOf(record)+".html", record.live]));
  const files = [...originals,...editions.keys()];
  const names = new Set(files.map(file => file.slice(0, -5)));
  const layout = await readFile(new URL("layout.html", project), "utf8");
  async function render(file) {
    if (!files.includes(file)) return null;
    if (editions.has(file)) return format(editionPage(editions.get(file)),false);
    const source = await readFile(new URL(file, content), "utf8");
    const parts = source.match(/^<!-- (.*?) -->\s*([\s\S]+)$/);
    if (!parts) throw new Error("Missing page title in " + file);
    const home = file === "index.html";
    let main = populate(file,parts[2].trim(),published);
    if (file === "library.html") {
      const catalogue = await libraryMarkup(originals, content, published.map(libraryEntry));
      main = main.replace("{{formats}}", () => catalogue.formats).replace("{{records}}", () => catalogue.records);
    }
    if (main.includes('class="byline"')) {
      const title = parts[1].replace(/\s*\| Public Square EA$/, "").replace(/&amp;/g, "&").replace(/&#39;|&apos;|&#x27;/gi, "'").replace(/&quot;/g, '"');
      const query = '<a href="mailto:info@publicsquareea.org?subject=' + encodeURIComponent("Editorial query · " + title) + '">Query this article</a>';
      const references = articleLinks(main);
      main = main.replace(/(<p class="byline">[\s\S]*?<\/p>)/, (_, byline) => byline + '<div class="article-tools">' + query + references + '</div>');
      main = main.replace("</main>", '<aside class="reader-note"><a href="{{page:library}}">Research library</a>' + query + '</aside></main>');
    }
    return format({title:parts[1],main},home);
  }
  function format({title,main},home) {
    const root = home ? "" : "../";
    return layout
      .replace("{{title}}", () => title)
      .replace("{{main}}", () => main)
      .replace(/\{\{icon:([a-z]+)\}\}/g, (_, name) => icon(name))
      .replaceAll("{{root}}", root)
      .replace(/\{\{page:([\w-]+)\}\}/g, (_, name) => {
        if (!names.has(name)) throw new Error("Unknown publication link: " + name);
        if (name === "index") return root + "index.html";
        return (home ? "pages/" : "") + name + ".html";
      });
  }
  return { files, render, preview: draft => format(editionPage(draft),false).replace("<head>",'<head><base href="/pages/">') };
}
