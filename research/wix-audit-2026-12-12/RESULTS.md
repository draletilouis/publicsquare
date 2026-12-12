# Wix reconciliation — 12 December 2026

All 43 published Wix blog posts and eight Projects records were exported through the connected Wix API and reconciled into the independent CMS. All 51 title, full body, date and rendered byline comparisons pass. The site now has 63 published structured records, including its existing bulletins, report, videos and author profiles.

The source is Wix site `39bf5135-4b19-466c-a27f-d1c9c5545166`. Published Posts data was used, including where Wix has newer unpublished edits. Public author nicknames were resolved from each post's member ID. No Wix records were changed.

## Author checks

[author-and-content-checks.csv](author-and-content-checks.csv) records the source post/member ID, expected and displayed author, date and match result for every publication. Names are taken from the current published source rather than inferred from article text or staff names. Both Joe M. Watema member profiles resolve to the same displayed name.

“Better days at Uganda Telecom?” and the TikToker Pressure24/7 article now display **Pamoja Public Square EA**, matching Wix. “Uganda's Economic House of Cards” displays **Herbert Abaho** exactly. Reusable author profiles are linked only when their published writing name matches the source exactly; a similar profile name cannot silently replace the byline.

## Content and media

- Ten previously absent records added. The two “Cost of Looking Away” records have different bodies and remain at their distinct original addresses.
- Full source titles restored, including Bulange, Permissible Prejudice, and Banks and Telecom Companies.
- Publication dates use Africa/Kampala civil dates. The democratizing air-quality article's late UTC timestamp correctly displays 24 March 2026.
- All eight projects now have their complete source text and media; the three reconciliation drafts are published. Undated projects were not assigned invented source dates.
- All source text runs are checked for retention during rich-content conversion. Images, captions, galleries, formatting and links are retained; video nodes link to their source.
- [media-checks.json](media-checks.json) lists 58 local media files and their SHA-256 checksums.
- The durable deployment input is `content-snapshots/wix-2026-12-12.json`, together with `assets/wix/`. Private raw exports remain under ignored `var/wix-sync/`.

The one-time `wix-published-reconciliation-2026-12-12-v1` migration updates untouched seed records and retains their revisions and addresses. Existing edited records are preserved and logged as `wix.conflict-preserved`. Subsequent CMS edits are never overwritten by this snapshot. No conflicts occurred in the local reconciliation.

## Live deployment

Published successfully to [test.publicsquareea.org](https://test.publicsquareea.org) through Railway, release `b47d469bcfb7b12cf926a7f7c207cefac8975aa3` (GitHub deployment `8502064891`). Live checks completed on **13 December 2026 at 00:08 EAT**. All 51 article/project addresses return 200, all 51 titles and exact author/date lines match the source, and all 58 images return 200 with the expected file sizes. See [live-verification.json](live-verification.json).

Full text matches exactly on 50 pages. The remaining article, “DEI Biopharma, Atiak Sugar and Inspire Africa,” retains one existing capitalization edit: **Finance ministry** rather than Wix's **finance ministry**. Character-by-character review confirms this is the only difference in its 7,173-character normalized text; its Anthony Natif byline and date match exactly. This existing editorial correction was preserved, and the strict verification discrepancy is retained in the report rather than hidden. See [live-text-review.json](live-text-review.json).

The deployed browser check also confirms Herbert Abaho's exact displayed byline and a successfully loaded article image.

## Verification and limits

All 38 automated tests pass, including reconciliation, exact bylines, source text retention, date boundaries, repeated-introduction handling, idempotence, editorial changes and the existing authentication/publication workflow. The static build produces 99 routes. [verification.json](verification.json) records 51 exact matches and no failures. A local browser check confirms the new UTL statement displays Pamoja Public Square EA and 12 December 2026.

The 310-item page-content collection was also exported and reviewed against the existing site. The redesigned native contact form and editorial interfaces were retained. This update does not claim that every general-page layout or image is identical to Wix.

The fresh map check found all 30 Wix archive CSVs unchanged, with 60,190 validated readings. Primary Vercel sources were unavailable; only the accessible archive is verified. See [map-check.json](map-check.json). No map values or validation rules were changed.

A database/media backup was made before applying the local reconciliation: `var/backups/2026-12-12T20-33-47-912Z`. Raw exports and backups are excluded from Git and the Docker image. Run `node scripts/verify-wix-sync.mjs` to repeat the local source comparison.
