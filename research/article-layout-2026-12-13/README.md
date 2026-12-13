# Wix article reading order

The Wix post and blog-card excerpt are distinct. Imported `excerpt` values are truncated summaries for listing cards, sometimes combining multiple paragraphs and image captions. Rendering them as an article deck introduced oversized repeated opening text before the author line, including the reported “Ideology and Development” article. Comparing only full body text and bylines did not catch this layout error.

Article detail pages now render the headline followed directly by the author/date line, then the article's media and complete body, without a listing excerpt in the header. This applies to all structured and legacy article routes and their previews. Summaries remain stored and used on archive cards, in the library and in homepage placements. Original full body text, inline figures/captions, author names and dates are retained; other publication types retain their existing overview behavior.

All 41 tests pass, including header-order and absent-excerpt checks across all 43 imported articles, complete body retention, caption/multiple-paragraph excerpts, and preservation of archive summaries. The build produces 104 pages. Run `node scripts/verify-article-layout.mjs https://publicsquareea.org` for the deployed audit.

Deployment verified on 13 December 2026: **43/43 article layout checks pass**, with no failures; see [live.json](live.json). A browser check of “Ideology and Development” confirms that the author/date now sits directly below the headline and the oversized truncated excerpt is absent.
