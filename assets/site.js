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


if (window.top === window) {
  const desk = document.createElement("a");
  desk.href = "/admin/";
  desk.textContent = "Site admin";
  document.querySelector("[data-editorial-links]")?.append(desk);
}
const shareButton = document.querySelector("[data-share]");
if (shareButton) shareButton.addEventListener("click", async () => {
  const status = shareButton.parentElement.querySelector("[role=status]");
  const url = location.href;
  try {
    if (navigator.share) await navigator.share({ title: document.title, url });
    else {
      await navigator.clipboard.writeText(url);
      status.textContent = "Link copied";
    }
  } catch (error) {
    if (error.name !== "AbortError") status.textContent = url;
  }
});
document.querySelectorAll('[data-publication-share]').forEach(menu=>{
  const pageUrl=new URL(location.href);pageUrl.hash='';pageUrl.search='';
  const url=pageUrl.href,title=document.querySelector('main h1')?.textContent?.trim()||document.title;
  const text=title+' — Public Square EA';
  menu.querySelector('[data-share-native]').hidden=typeof navigator.share!=='function';
  menu.querySelectorAll('[data-share-channel]').forEach(link=>{
    const channel=link.dataset.shareChannel,encodedUrl=encodeURIComponent(url),encodedText=encodeURIComponent(text);
    const destinations={x:`https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,facebook:`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,whatsapp:`https://wa.me/?text=${encodeURIComponent(text+' '+url)}`,linkedin:`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,email:`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text+'\n\n'+url)}`};
    link.href=destinations[channel]||'#';
  });
  const status=menu.querySelector('[role=status]');
  menu.querySelector('[data-share-native]').addEventListener('click',async()=>{try{await navigator.share({title,text,url});menu.querySelector('details').open=false;}catch(error){if(error.name!=='AbortError')status.textContent='Sharing is unavailable right now.';}});
  menu.querySelector('[data-copy-publication-link]').addEventListener('click',async()=>{
    try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(url);else throw Error('Clipboard unavailable');status.textContent='Link copied';menu.querySelector('details').open=false;}
    catch{window.prompt('Copy this publication link:',url);status.textContent='Copy the link to share this publication.';}
  });
});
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
if (inquiry && ["http:","https:"].includes(location.protocol)) {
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
const archive = document.querySelector("#archive-search");
if (archive) {
  const query = archive.elements.q;
  const topic = archive.elements.topic;
  const count = document.querySelector("#story-count");
  const pagination = document.querySelector(".feed-pages");
  const previous = pagination.querySelector('[data-move="-1"]');
  const next = pagination.querySelector('[data-move="1"]');
  const configuredPageSize = Number(archive.dataset.pageSize);
  const pageSize = Number.isInteger(configuredPageSize) && configuredPageSize >= 1 && configuredPageSize <= 100 ? configuredPageSize : 6;
  let page = 1;

  const normalise = value => value.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/['’‘]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const records = [...document.querySelectorAll(".pub-feed .feed-item")].map(item => ({
    item, topic:item.dataset.topic,
    text:normalise(item.querySelector("h2").textContent + " " + item.querySelector(".archive-author").textContent + " " + (item.dataset.tags||"") + " " + (item.dataset.topic||""))
  }));

  function display(updateUrl) {
    const terms = normalise(query.value).split(/\s+/).filter(Boolean);
    const matches = records.filter(r => (!topic.value || r.topic === topic.value) && terms.every(term => r.text.includes(term)));
    const pages = Math.ceil(matches.length / pageSize);
    page = Math.max(1, Math.min(page, pages));
    const start = (page - 1) * pageSize;
    const visible = new Set(matches.slice(start, start + pageSize));
    for (const record of records) record.item.hidden = !visible.has(record);
    count.textContent = matches.length ? matches.length + (matches.length === 1 ? " story" : " stories") : archive.dataset.emptyText || "No matching stories";
    archive.querySelector('[type="reset"]').disabled = !query.value && !topic.value;
    pagination.hidden = pages < 2;
    pagination.querySelector("span").textContent = "Page " + page + " of " + Math.max(pages, 1);
    previous.disabled = page <= 1;
    next.disabled = page >= pages;
    if (updateUrl && location.protocol !== "file:") {
      const url = new URL(location.href);
      for (const [key,value] of [["q", query.value.trim()],["topic", topic.value],["page", page > 1 ? page : ""]]) {
        if (value) url.searchParams.set(key,value); else url.searchParams.delete(key);
      }
      history.replaceState(null, "", url);
    }
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    query.value = params.get("q") || "";
    topic.value = params.get("topic") || "";
    if (topic.selectedIndex < 0) topic.value = "";
    const requested = Number(params.get("page"));
    page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
    display(false);
  }
  function filter() { page = 1; display(true); }
  query.addEventListener("input", filter);
  topic.addEventListener("change", filter);
  archive.addEventListener("submit", e => { e.preventDefault(); filter(); });
  archive.addEventListener("reset", e => {
    e.preventDefault(); query.value = ""; topic.value = ""; filter(); query.focus();
  });
  pagination.addEventListener("click", e => {
    const button = e.target.closest("[data-move]");
    if (!button || button.disabled) return;
    page += Number(button.dataset.move);
    display(true);
    const first = document.querySelector(".feed-item:not([hidden]) h2 a");
    first.focus({preventScroll:true});
    first.closest("article").scrollIntoView({block:"start"});
  });
  restore();
  archive.hidden = false;
  window.addEventListener("popstate", restore);
}
