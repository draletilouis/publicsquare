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
