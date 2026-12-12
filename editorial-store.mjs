import { randomUUID } from "node:crypto";
import { topics } from "./article-topics.mjs";
import { db, transaction, audit } from "./cms-db.mjs";

let pending = Promise.resolve();
export function problem(message, status = 400) {
  return Object.assign(new Error(message), { status });
}
export async function records() {
  return db.prepare("SELECT record FROM editorial_records").all().map(row=>JSON.parse(row.record));
}
const fields = {title: 240, author: 160, summary: 700, body: 60000, date: 10, start: 10, end: 10, average: 12, source: 200, url: 2000};
export function clean(input, publish = false) {
  if (!input || !["article","bulletin"].includes(input.type)) throw problem("Choose an article or a weekly air bulletin.");
  const data = {type: input.type};
  if (data.type === "article" && input.topic) {
    if (!topics.has(input.topic)) throw problem("Choose an article topic from the list.");
    data.topic = input.topic;
  }
  for (const [key,limit] of Object.entries(fields)) {
    const value = input[key] ?? "";
    if (typeof value !== "string" || value.length > limit) throw problem("Check the length of the " + key + " field.");
    data[key] = value.trim();
  }
  if (data.url) {
    let url;
    try { url = new URL(data.url); } catch {}
    if (!url || !["https:","http:"].includes(url.protocol)) throw problem("Enter a source URL beginning with https:// or http://.");
  }
  for (const key of ["date","start","end"]) {
    if (!data[key]) continue;
    const time = Date.parse(data[key] + "T00:00:00Z");
    if (!/^\d{4}-\d\d-\d\d$/.test(data[key]) || !Number.isFinite(time) || new Date(time).toISOString().slice(0,10) !== data[key]) throw problem("Enter a valid calendar date.");
  }
  if (data.type === "bulletin") {
    if (data.average && !/^\d+(\.\d+)?$/.test(data.average)) throw problem("Enter a non-negative weekly PM2.5 average.");
    if (data.start && data.end && data.start > data.end) throw problem("The reporting period must end on or after its start.");
  }
  if (publish) {
    const required = ["title","author","summary","body","date",...(data.type === "bulletin" ? ["start","end","average","source"] : [])];
    const labels = {title:"a headline", author:"an author", summary:"a summary", body:data.type==="article"?"the article text":"the bulletin text", date:"a publication date", start:"the week’s start date", end:"the week’s end date", average:"the weekly PM2.5 average", source:"the data source"};
    const missing = required.find(key=>!data[key]);
    if (missing) throw Object.assign(problem("Add " + labels[missing] + " to publish."), {field:missing});
  }
  return data;
}
export function save(input) {
  const operation = pending.then(async()=>{
    const all = await records();
    const draft = clean(input.draft, input.action === "publish");
    const createId = input.createId;
    if (createId && (typeof createId !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(createId))) throw problem("Reload the desk to start a new draft.");
    let record = all.find(r=>r.id === (input.id || createId));
    if (input.id && !record) throw problem("This draft could not be found.",404);
    if (record && record.version !== input.version) {
      const same = JSON.stringify(record.draft) === JSON.stringify(draft);
      if (same && (input.action === "save" || JSON.stringify(record.live) === JSON.stringify(draft))) return record;
      throw problem("A newer version was saved. Copy your changes, then reload the desk before editing this item.",409);
    }
    if (record && draft.type !== record.draft.type) throw problem("The publication type is fixed after the first save.");
    if (!record) { record = {id:createId || randomUUID(), version:0, live:null}; all.push(record); }
    record.version++;
    record.updated = new Date().toISOString();
    record.draft = draft;
    if (input.action === "publish") {
      record.live = {...draft};
      record.published = record.updated;
    }
    transaction(()=>{
      db.prepare("INSERT INTO editorial_records(id,record) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET record=excluded.record").run(record.id,JSON.stringify(record));
      audit(input.actor || "system","publication."+input.action,record.id);
    });
    return record;
  });
  pending = operation.catch(()=>{});
  return operation;
}

