// Keep the parent mobile menu open while a nested navigation group is active.
function closeMenus(active) {
  for (const menu of document.querySelectorAll("details[open]")) {
    if (!menu.contains(active)) menu.open = false;
  }
}
document.addEventListener("click", event => {
  const summary = event.target.closest("summary");
  if (summary || !event.target.closest("details") || event.target.closest("a")) {
    closeMenus(summary);
  }
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const menu = [...document.querySelectorAll("details[open]")].pop();
  if (menu) {
    menu.open = false;
    menu.querySelector("summary").focus();
  }
});

const pagination = document.querySelector(".feed-pages");
if (["127.0.0.1","localhost"].includes(location.hostname) && window.top === window) {
  const desk = document.createElement("a");
  desk.href = "/editor/";
  desk.textContent = "Editorial desk";
  document.querySelector(".foot-grid > div:last-child")?.append(desk);
}
const library = document.querySelector("#library-search");
if (library) {
  const query = library.elements.q;
  const format = library.elements.format;
  const records = [...document.querySelectorAll("#library-list > li")];
  const count = document.querySelector("#results-count");
  const normalise = text => text.toLocaleLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  const index = records.map(record => normalise(record.textContent));
  function filterRecords(writeUrl) {
    const terms = normalise(query.value.trim()).split(/\s+/).filter(Boolean);
    let shown = 0;
    records.forEach((record, i) => {
      const matches = (!format.value || format.value === record.dataset.format) && terms.every(term => index[i].includes(term));
      record.hidden = !matches;
      if (matches) shown++;
    });
    library.querySelector('[type="reset"]').disabled = !query.value && !format.value;
    count.textContent = shown + (shown === 1 ? " result" : " results");
    document.querySelector("#nothing-found").hidden = shown > 0;
    if (writeUrl && location.protocol !== "file:") {
      const url = new URL(location.href);
      for (const [key, value] of [["q", query.value.trim()], ["format", format.value]]) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      history.replaceState(null, "", url);
    }
  }
  function restoreFilters() {
    const params = new URLSearchParams(location.search);
    query.value = params.get("q") || "";
    format.value = params.get("format") || "";
    if (format.selectedIndex < 0) format.value = "";
    filterRecords(false);
  }
  restoreFilters();
  library.hidden = false;
  library.addEventListener("input", () => filterRecords(true));
  library.addEventListener("submit", event => { event.preventDefault(); filterRecords(true); });
  library.addEventListener("reset", event => {
    event.preventDefault();
    query.value = "";
    format.value = "";
    filterRecords(true);
    query.focus();
  });
  window.addEventListener("popstate", restoreFilters);
  if (location.hash === "#find") query.focus();
}
const inquiry = document.querySelector(".inquiry");
if (inquiry && location.protocol === "http:" && ["localhost", "127.0.0.1"].includes(location.hostname)) {
  inquiry.hidden = false;
  inquiry.addEventListener("submit", async event => {
    event.preventDefault();
    const button = inquiry.querySelector("button");
    const status = inquiry.querySelector("[role=status]");
    button.disabled = true;
    status.textContent = "Saving…";
    try {
      const response = await fetch(inquiry.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(inquiry)))
      });
      const result = await response.json();
      status.textContent = result.message;
      if (response.ok) inquiry.reset();
    } catch {
      status.textContent = "The local server could not save the enquiry. Please try again.";
    } finally {
      button.disabled = false;
    }
  });
}
if (pagination) {
  const items = [...document.querySelectorAll(".feed-item")];
  const pageSize = 6;
  const count = Math.ceil(items.length / pageSize);
  const previous = pagination.querySelector('[data-move="-1"]');
  const next = pagination.querySelector('[data-move="1"]');
  let page = 0;

  function displayPage() {
    items.forEach((item, i) => { item.hidden = Math.floor(i / pageSize) !== page; });
    pagination.querySelector("span").textContent = "Page " + (page + 1) + " of " + count;
    previous.disabled = page === 0;
    next.disabled = page === count - 1;
  }
  pagination.addEventListener("click", event => {
    const button = event.target.closest("[data-move]");
    if (!button || button.disabled) return;
    page = Math.max(0, Math.min(count - 1, page + Number(button.dataset.move)));
    displayPage();
    items[page * pageSize].querySelector("h2 a").focus({ preventScroll: true });
    items[page * pageSize].scrollIntoView({ block: "start" });
  });
  displayPage();
}
