import { mkdir, writeFile } from "node:fs/promises";
import { loadTemplates, project } from "./render.mjs";

const templates = await loadTemplates();
await mkdir(new URL("pages/", project), { recursive: true });
for (const file of templates.files) {
  const output = new URL(file === "index.html" ? file : "pages/" + file, project);
  await writeFile(output, await templates.render(file));
}
console.log("Built " + templates.files.length + " pages.");
