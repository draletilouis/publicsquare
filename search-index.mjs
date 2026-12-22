// Which public pages belong in search results.
// Pages listed here stay reachable for visitors and keep their links crawlable,
// but are kept out of the index and the sitemap because they add little on their own.
// Page settings in the SEO admin (noindex or canonical) take precedence.

const reasons = new Map();
const exclude = (reason, paths) => { for (const path of paths) reasons.set(path, reason); };

exclude('Hashtag listing with one to three links', [
  '/topic-cepaconvo', '/topic-citizenscienceug', '/topic-cleanair', '/topic-climateaction', '/topic-cop31',
  '/topic-highereducation', '/topic-kampalabreathes', '/topic-opendata', '/topic-publicsquareea',
  '/topic-studentleadership', '/topic-ucaii', '/topic-ugandaparliamentexhibition', '/topic-utlheist'
]);
exclude('Archived copy of a current page', [
  '/about-original', '/air-is-life-original', '/art-and-activism-original', '/bulletins-original',
  '/kampala-airwatch-original', '/kampala-breathes-original', '/portable-monitors-original', '/team-original'
]);
exclude('Video stub that links out to YouTube; /videos is the indexed listing', [
  '/video-activism-or-career', '/video-public-square-who-they-are-and-what-they-do',
  '/video-sunday-chats-with-anthony-natif', '/video-the-ship-is-sinking',
  '/parliament-interview'
]);
exclude('Empty listing', ['/events']);
exclude('Listing with a single bulletin that is indexed at /weekly-air', ['/air-archive']);
exclude('Author listing without a biography', [
  '/author-public-square', '/author-draleti-louis', '/author-joe-m-watema',
  '/author-pamoja-public-square-ea', '/author-owomugisha-julian-tabaro'
]);
exclude('Short listing already covered by the bulletin hub', ['/morning-archive']);

// Near-identical editions: index the primary one only.
const canonicals = new Map([
  ['/the-cost-of-looking-away-how-tolerance-and-the-erosion-of-punishment-are-undoing-uganda-1',
   '/the-cost-of-looking-away-how-tolerance-and-the-erosion-of-punishment-are-undoing-uganda-2']
]);

export const searchExclusions = reasons;
export const searchCanonicals = canonicals;

// Settings from the admin win; otherwise apply the editorial policy above.
export function searchPolicy(path, page = {}) {
  return {
    noindex: Boolean(page.noindex) || (!page.canonical && reasons.has(path)),
    canonical: page.canonical || canonicals.get(path) || ''
  };
}
