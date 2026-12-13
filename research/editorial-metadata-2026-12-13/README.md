# Article authors and categories — 13 December 2026

The author picker previously listed only three saved staff profiles. Other Wix bylines were stored as plain text and therefore absent from the picker. The one-time `article-authors-and-categories-2026-12-13-v1` migration creates reusable profiles for the missing published article authors and links articles by exact writing name. Herbert Abaho reuses the existing surname-first staff profile and biography with the corrected writing name. The editor sorts profiles alphabetically. There are eight unique selectable article authors.

New contributor profiles contain only verified names, without invented biographies, roles or portraits. They are excluded from the staff team listing, and editing their profiles preserves that distinction. Original displayed article names remain unchanged. Subsequent profile changes update linked article bylines.

All 43 article categories were reviewed and saved explicitly in `content-snapshots/article-categories-2026-12-13.json`. Air-quality work, including the New Orleans and NTV stories, is grouped under Air quality; COP appearances are Climate & environment. Public-investment and economic analysis is Economy; social/philosophical essays are Society. Accountability and rights campaigns are Politics & accountability, and the press roundup is Organisation news. Category totals: air 17, politics 15, economy 4, society 4, climate 2, news 1.

The migration patches metadata in live content and unfinished drafts independently, preserves article text/titles/dates and revisions, merges reusable taxonomy terms, and runs once per database. Existing author relationships are retained. A backup preceded the local migration under `var/backups/2026-12-12T23-58-53-102Z`.

All 40 automated tests pass, including exact article bylines, selectable author links, category completeness, contributor/team distinction, and preservation of subsequent drafts. The static build produces 104 pages. Run `node scripts/verify-editorial-metadata.mjs` for a local report, or append the HTTPS site origin for archive/category checks and verification of every linked author page and article byline. Reports are saved alongside this file.

Production verification passed on 13 December 2026: all 43 archive categories match, all 43 bylines link to the correct profiles, and all eight author pages return 200. See [live.json](live.json). Editors with the library already open should use **Refresh authors** or reload the page to fetch the new profiles.
