(() => {
  const labels = document.querySelectorAll('[data-view-count]');
  if (!labels.length || !/^https?:$/.test(location.protocol)) return;
  const article = document.querySelector('article.story [data-view-count]');
  const slug = article?.dataset.viewCount;
  if (article && location.pathname !== '/' + slug) return;
  const path = '/api/article-views' + (article ? '/' + slug : '');
  const display = (label, count) => {
    if (!Number.isSafeInteger(count) || count < 0) return;
    label.textContent = ' · ' + count.toLocaleString('en-US') + (count === 1 ? ' view' : ' views');
    label.hidden = false;
  };
  async function load() {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', load);
    try {
      const result = await fetch(path, article ? {method:'POST', headers:{'X-Article-View':'1'}} : {});
      if (!result.ok) return;
      const counts = await result.json();
      for (const label of labels) display(label, article ? counts.views : counts[label.dataset.viewCount]);
    } catch { /* Leave the byline intact if the counter is unavailable. */ }
  }
  document.addEventListener('visibilitychange', load);
  load();
})();
