const gallery = document.querySelector('.sq-gallery');
if (gallery) {
  const slides = JSON.parse(gallery.dataset.photos);
  if (slides.length > 1) startSlideshow(gallery, slides);
}

function startSlideshow(gallery, slides) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const caption = gallery.querySelector('figcaption span');
  const controls = gallery.querySelector('figcaption div');
  const [previous, next] = controls.querySelectorAll('button');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  controls.prepend(toggle);
  controls.hidden = false;
  gallery.setAttribute('role', 'group');
  gallery.setAttribute('aria-label', 'Public Square photographs');
  gallery.setAttribute('aria-roledescription', 'slideshow');

  let photo = gallery.querySelector('img');
  let index = 0;
  let target = 0;
  let timer;
  let visible = true;
  let playing = !motion.matches && !navigator.connection?.saveData;
  let sequence = 0;

  function schedule() {
    clearTimeout(timer);
    if (playing && visible && !document.hidden) {
      timer = setTimeout(() => advance(1), 6000);
    }
  }

  function setPlaying(value) {
    playing = value;
    toggle.setAttribute('aria-label', playing ? 'Pause slideshow' : 'Play slideshow');
    toggle.textContent = playing ? 'Ⅱ' : '▶';
    caption.setAttribute('aria-live', playing ? 'off' : 'polite');
    schedule();
  }

  async function advance(direction) {
    clearTimeout(timer);
    const request = ++sequence;
    // Keep the current photograph visible until the next one is ready.
    for (let attempts = 0; attempts < slides.length; attempts++) {
      target = (target + direction + slides.length) % slides.length;
      if (target === index) break;
      const slide = slides[target];
      const incoming = new Image();
      incoming.alt = slide.alt;
      incoming.src = slide.image;
      try {
        await incoming.decode();
      } catch {
        if (request !== sequence) return;
        continue;
      }
      if (request !== sequence) return;
      const outgoing = photo;
      photo = incoming;
      index = target;
      outgoing.setAttribute('aria-hidden', 'true');
      outgoing.after(photo);
      caption.textContent = slide.caption;
      if (motion.matches || !photo.animate) outgoing.remove();
      else {
        const fade = photo.animate([{opacity:0},{opacity:1}], {duration:450});
        fade.onfinish = fade.oncancel = () => outgoing.remove();
      }
      break;
    }
    schedule();
  }

  // Keyboard focus stops rotation until the visitor explicitly restarts it.
  gallery.addEventListener('focusin', e => {
    if (e.target.matches(':focus-visible')) setPlaying(false);
  });
  toggle.addEventListener('click', () => setPlaying(!playing));
  previous.addEventListener('click', () => { setPlaying(false); advance(-1); });
  next.addEventListener('click', () => { setPlaying(false); advance(1); });
  motion.addEventListener('change', () => { if (motion.matches) setPlaying(false); });
  document.addEventListener('visibilitychange', schedule);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }).observe(gallery);
  }
  setPlaying(playing);
}

// "Our work" focus areas open on hover where there is a mouse; a click, tap or Enter opens them everywhere.
// Only one area is open at a time, so the panels never stack on top of each other.
const areas = [...document.querySelectorAll('.sq-area')];
const hover = matchMedia('(hover: hover) and (pointer: fine)');
for (const area of areas) {
  let closing;
  area.addEventListener('toggle', () => {
    if (area.open) for (const other of areas) if (other !== area) other.open = false;
  });
  area.addEventListener('pointerenter', () => {
    if (!hover.matches) return;
    clearTimeout(closing);
    area.open = true;
  });
  area.addEventListener('pointerleave', () => {
    if (!hover.matches) return;
    closing = setTimeout(() => { area.open = false; }, 150);
  });
  // With hover, a click on the heading follows the hover state instead of closing the panel the pointer is over.
  area.querySelector('summary').addEventListener('click', event => {
    if (hover.matches && area.open && event.detail > 0) event.preventDefault();
  });
}
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const open = areas.find(area => area.open);
  if (open) { open.open = false; open.querySelector('summary').focus(); }
});
