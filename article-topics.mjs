// The default article topics. Admins can rename, add or remove them under Site → Categories & tags.
export const topics = new Map([
  ["public-accountability", "Public Accountability"],
  ["economic-social-cultural-rights", "Economic, Social & Cultural Rights"],
  ["corporate-accountability", "Corporate Accountability"],
  ["climate-environment", "Climate Change & the Environment"],
  ["political-civil-rights", "Political & Civil Rights Campaign"],
  ["air-quality", "Air Quality Campaign"],
  ["sunday-chat", "The Sunday Chat"],
  ["editorial", "Editorial"]
]);

export const topicTerms = Array.from(topics, ([slug, name]) => ({ slug, name, type: "category" }));

export function topicOptions(available = topics) {
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  return Array.from(available, ([key, label]) => '<option value="' + escape(key) + '">' + escape(label) + '</option>').join("");
}
