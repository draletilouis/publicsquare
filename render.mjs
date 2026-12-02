import { readFile, readdir } from "node:fs/promises";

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
    return layout
      .replace("{{title}}", () => parts[1])
      .replace("{{main}}", () => parts[2].trim())
      .replaceAll("{{root}}", root)
      .replace(/\{\{page:([\w-]+)\}\}/g, (_, name) => {
        if (!names.has(name)) throw new Error(file + " links to missing page " + name);
        if (name === "index") return root + "index.html";
        return (home ? "pages/" : "") + name + ".html";
      });
  }
  return { files, render };
}
