export const topics = new Map([
  ["air", "Air quality"],
  ["climate", "Climate and energy"],
  ["economy", "Economy and public investment"],
  ["politics", "Politics and accountability"],
  ["society", "Society and rights"]
]);

export function topicOptions(available = topics) {
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  return Array.from(available, ([key, label]) => '<option value="' + escape(key) + '">' + escape(label) + '</option>').join("");
}
