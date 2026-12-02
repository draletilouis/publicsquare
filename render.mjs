import { readFile, readdir } from "node:fs/promises";
import { libraryMarkup } from "./catalogue.mjs";

export const project = new URL("./", import.meta.url);
const content = new URL("content/", project);

export async function loadTemplates() {
  const files = (await readdir(content)).filter(file => /^[a-z0-9-]+\.html$/.test(file));
  const names = new Set(files.map(file => file.slice(0, -5)));
  const layout = await readFile(new URL("layout.html", project), "utf8");
  async function render(file) {
    if (!files.includes(file)) return null;
    const source = await readFile(new URL(file, content), "utf8");
    const parts = source.match(/^<!-- (.*?) -->\s*([\s\S]+)$/);
    if (!parts) throw new Error("Missing page title in " + file);
    const home = file === "index.html";
    const root = home ? "" : "../";
    let main = parts[2].trim();
    if (file === "library.html") {
      const catalogue = await libraryMarkup(files, content);
      main = main.replace("{{formats}}", () => catalogue.formats).replace("{{records}}", () => catalogue.records);
    }
    if (main.includes('class="byline"')) {
      const article = file.slice(0, -5);
      main = main.replace("</main>", '<aside class="reader-note"><a href="{{page:library}}">Research library</a><a href="mailto:info@publicsquareea.org?subject=' +
        encodeURIComponent("Editorial query · " + article) + '">Query this article</a></aside></main>');
    }
    return layout
      .replace("{{title}}", () => parts[1])
      .replace("{{main}}", () => main)
      .replaceAll("{{root}}", root)
      .replace(/\{\{page:([\w-]+)\}\}/g, (_, name) => {
        if (!names.has(name)) throw new Error(file + " links to missing page " + name);
        if (name === "index") return root + "index.html";
        return (home ? "pages/" : "") + name + ".html";
      });
  }
  return { files, render };
}
