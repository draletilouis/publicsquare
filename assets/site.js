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


// Top-menu dropdowns open on hover where there is a mouse, like the homepage's focus areas; a click or tap still
// opens them everywhere. Groups inside the mobile menu are left to clicks.
const canHover = matchMedia("(hover: hover) and (pointer: fine)");
for (const group of document.querySelectorAll(".top details.group")) {
  if (group.closest(".mobile")) continue;
  let closing;
  group.addEventListener("pointerenter", () => {
    if (!canHover.matches) return;
    clearTimeout(closing);
    closeMenus(group);
    group.open = true;
  });
  group.addEventListener("pointerleave", () => {
    if (!canHover.matches) return;
    closing = setTimeout(() => { group.open = false; }, 200);
  });
  // A click on a dropdown the pointer already opened keeps it open instead of closing it.
  group.querySelector("summary").addEventListener("click", event => {
    if (canHover.matches && group.open && event.detail > 0) event.preventDefault();
  });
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
  const featured = document.querySelector('.pub-feed [data-featured]');
  const position = document.createComment('Featured article position');
  featured?.before(position);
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
    // Move the actual article so keyboard order follows the layout and it never appears twice.
    if (featured) {
      const promote = page === 1 && !topic.value && !query.value.trim();
      if (promote) archive.before(featured);
      else position.after(featured);
      featured.classList.toggle('archive-feature', promote);
    }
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

// Add compact actions after building the search indexes so menu text isn't searchable.
const shareTemplate=document.querySelector('#card-share');
if(shareTemplate){
  for(const card of document.querySelectorAll('.feed-item, .managed-card, #library-list > li')){
    const link=card.querySelector('h2 a');
    if(!link)continue;
    const action=shareTemplate.content.firstElementChild.cloneNode(true);
    action.classList.add('card-share');
    const trigger=action.querySelector('summary');
    trigger.setAttribute('aria-label','Share '+link.textContent.trim());
    trigger.title='Share';
    trigger.querySelector('span').remove();
    if(card.matches('.feed-item'))card.querySelector('.feed-author').append(action);
    else if(card.matches('.managed-card'))link.closest('h2').parentElement.append(action);
    else link.closest('h2').before(action);
  }
}

window.addEventListener('resize',()=>{
  document.querySelectorAll('[data-publication-share] details[open]').forEach(details=>details.open=false);
});
document.querySelectorAll('[data-publication-share]').forEach(menu=>{
  const details=menu.querySelector('details');
  const trigger=menu.querySelector('summary');
  const panel=menu.querySelector('.publication-share-popover');
  const status=menu.querySelector('[role=status]');
  const link=menu.closest('.feed-item,.managed-card,#library-list > li')?.querySelector('h2 a');
  const results=menu.closest('.library-results-bar');
  const title=link?.textContent.trim()||document.querySelector('main h1')?.textContent.trim()||document.title;
  function shareUrl(){
    const url=new URL(link?.href||location.href);
    url.hash='';
    url.search='';
    if(results){
      for(const key of ['q','format']){
        const value=library.elements[key].value.trim();
        if(value)url.searchParams.set(key,value);
      }
    }
    return url.href;
  }
  let timer;
  function notify(message){
    clearTimeout(timer);
    status.textContent=message;
    timer=setTimeout(()=>status.textContent='',3500);
  }
  details.addEventListener('toggle',()=>{
    if(!details.open)return;
    status.textContent='';
    const box=trigger.getBoundingClientRect();
    panel.style.left=Math.min(0,innerWidth-box.left-panel.offsetWidth-12)+'px';
    const above=box.bottom+panel.offsetHeight+10>innerHeight&&box.top>panel.offsetHeight+10;
    panel.style.top=above?'auto':'calc(100% + 6px)';
    panel.style.bottom=above?'calc(100% + 6px)':'auto';
  });
  const native=menu.querySelector('[data-share-native]');
  native.hidden=!navigator.share;
  native.addEventListener('click',async()=>{
    try{
      await navigator.share({title,text:title+' — Public Square EA',url:shareUrl()});
      details.open=false;
    }catch(error){if(error.name!=='AbortError')notify('Sharing unavailable. Try Copy link.');}
  });
  menu.querySelector('[data-copy-publication-link]').addEventListener('click',async()=>{
    const url=shareUrl();
    try{await navigator.clipboard.writeText(url);notify('Link copied');}
    catch{window.prompt('Copy this link:',url);}
    details.open=false;
    trigger.focus({preventScroll:true});
  });
});
