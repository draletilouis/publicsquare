import { readFile } from "node:fs/promises";
import { effectiveSource } from "./cms-content.mjs";

const formats = new Map(Object.entries({
  "Project": ["air-is-life", "art-and-activism", "kampala-airwatch", "kampala-breathes", "portable-monitors"],
  "Report": ["balaalo"],
  "Bulletin": ["weekly-air", "morning-1", "morning-2"],
  "Video": ["videos", "parliament-interview"],
  "Data tool": ["air-quality-map"],
  "Guide": ["air-data-guide"]
}));

function textOnly(fragment) {
  const entities = { amp: "&", quot: '"', lt: "<", gt: ">", apos: "'", nbsp: " " };
  return fragment.replace(/<[^>]+>/g, " ").replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (match, key) => {
    if (key.startsWith("#")) {
      const code = key[1] === "x" ? parseInt(key.slice(2), 16) : Number(key.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    }
    return entities[key] ?? match;
  }).replace(/[\s\u200b]+/g, " ").trim();
}

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("{", "&#123;").replaceAll("}", "&#125;");
}

export async function libraryMarkup(files, directory, editions = []) {
  const records = await Promise.all(files.map(async file => {
    const key = file.slice(0, -5);
    if(editions.length && key==='videos')return null;
    const markup = await effectiveSource(key, await readFile(new URL(file, directory), "utf8"));
    const byline = textOnly(markup.match(/<p class="byline">([\s\S]*?)<\/p>/)?.[1] || "");
    const kind = [...formats].find(([, keys]) => keys.includes(key))?.[0] || (byline ? "Article" : "");
    if (!kind || key.endsWith("undoing-uganda-1")) return null;
    const title = textOnly(markup.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] || "");
    const summary = key === "air-quality-map" ? "Explore portable monitor readings recorded by community contributors in Kampala." :
      [...markup.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map(match => textOnly(match[1])).find(value => value.length >= 48 && value !== byline) || "";
    const excerpt = summary.length > 155 ? summary.slice(0, 154).replace(/\s+\S*$/, "") + "…" : summary;
    return { key, kind, title, byline, excerpt };
  }));
  const entries = records.filter(Boolean).concat(editions).sort((a, b) => a.title.localeCompare(b.title, "en"));
  const options = [...new Set(entries.map(item => item.kind))].sort();
  return {
    formats: options.map(format => '<option>' + format + '</option>').join(""),
    records: entries.map(({ key, kind, title, byline, excerpt }) =>
      '<li data-format="' + kind + '"><span class="format-label">' + kind + '</span><div><h2><a href="{{page:' +
      key + '}}">' + escapeHtml(title) + '</a></h2>' + (byline ? '<small>' + escapeHtml(byline) + '</small>' : '') +
      (excerpt ? '<p>' + escapeHtml(excerpt) + '</p>' : '') + '</div></li>').join("\n")
  };
}
