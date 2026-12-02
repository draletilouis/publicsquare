// Inline, decorative line icons. Each control has its own accessible text.
const drawings = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  outward: '<path d="M6 18 18 6M7 6h11v11"/>',
  save: '<path d="M5 3h12l3 3v15H4V3h1zM8 3v6h8V3M8 21v-8h8v8"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  menu: '<path d="M3 7.5h18M3 16.5h18"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  book: '<path d="M3 5.5c3.2-.8 6-.4 9 1.4 3-1.8 5.8-2.2 9-1.4v12.7c-3.1-.6-6-.2-9 1.7-3-1.9-5.9-2.3-9-1.7zM12 7v12"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
  air: '<path d="M3 8h12a2.7 2.7 0 1 0-2.7-2.7M2 12h17a2.6 2.6 0 1 1-2.6 2.6M5 16h5a2.4 2.4 0 1 1-2.4 2.4"/>',
  monitor: '<rect x="6.5" y="3" width="11" height="18" rx="2.2"/><path d="M9.5 7h5M9.5 10h5M11 17.5h2"/>',
  link: '<path d="m10 14 4-4M8 16l-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5-.1M16 8l1-1a3.5 3.5 0 1 1 5 5l-4 4a3.5 3.5 0 0 1-5 .1" transform="translate(0 -1)"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>'
};
export function icon(name) {
  if (!Object.hasOwn(drawings, name)) throw new Error("Unknown icon: " + name);
  return '<svg class="icon icon-' + name + '" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + drawings[name] + '</svg>';
}
