# Structured content migration — 8 December 2026

**Reconciled 12 December 2026; deployed and verified 13 December:** All 43 published Wix articles and eight projects now have complete source text, titles, dates and exact published bylines in the CMS. All 51 local comparisons pass; 58 media files are stored locally. The [live site](https://test.publicsquareea.org) has all 51 matching titles/bylines/dates and all 58 images; one existing single-letter capitalization edit is preserved. See [reconciliation results](research/wix-audit-2026-12-12/RESULTS.md) and the [per-publication author checks](research/wix-audit-2026-12-12/author-and-content-checks.csv). The inventory and pending work below describe the earlier 8 December import and are historical.

## Completed local import

| Type | Records | Published | Notes |
| --- | ---: | ---: | --- |
| Articles | 33 | 33 | Imported archive metadata plus locally stored full HTML; existing public addresses preserved |
| Projects | 8 | 5 | Five complete local projects; three reconciliation drafts described below |
| Bulletins | 3 | 3 | Weekly air bulletin and two Morning Square editions |
| Reports | 1 | 1 | Balaalo report with its existing local PDF |
| Videos | 5 | 5 | Local thumbnails and original video destinations; Parliament interview address retained |
| Author profiles | 3 | 3 | Imported local team profiles; writing names can differ from profile names |
| **Total** | **53** | **50** | Counts exclude any content subsequently created by admins |

The import runs once per database and preserves the original source files. Published page-field changes present at import time are used as the article/project source. Source addresses are retained as aliases if a later admin changes the canonical slug. Imports and later edits are recorded separately in revisions/activity.

Structured records supply detail pages, the articles archive, projects/reports/videos/bulletins/team listings, research library, linked bylines and selected homepage stories. New content is created in `/admin/content/`. Generic page editing no longer lists the imported publication detail pages, avoiding two competing editors for the same item.

## Reconciliation drafts

The following projects were observed in the Wix Projects collection. Only their verified names, summaries and byline are available locally. They are saved as unpublished drafts with empty bodies. Complete body content, photos and source dates still need reconciliation before publication:

1. UCAII : Uganda Clean Air Institutions Initiative
2. AirTrack Premium Uganda Pilot: Testing Cleaner Journeys in Kampala
3. GREENLYF NETWORK–MUBS COLLABORATION

## Wix export still pending

- Wix showed 42 published blog posts; the local archive contains 33. The count difference is nine, but the missing identities/original Wix IDs have not yet been reconciled. No articles were invented to close that count.
- The 310-item Public Square page-content collection has not been exported or mapped into stable named fields.
- The eight-project collection still needs a complete export to reconcile the three drafts and check metadata on the five local imports.
- Original Wix category/tag IDs, author IDs, per-record timestamps and rich-content node IDs have not been claimed as imported. Local stable IDs have been assigned.

The browser service's automatic approval review blocked the next read-only Wix schema request because its usage limit was reached. No Wix records were changed, and no alternate route was used to bypass that block. The new CMS operates without Wix; Wix is needed only to finish this one-time historical reconciliation.

## Verification

- Nine automated tests pass, including authentication, persistence after restart, readable database backup, migration idempotence, publication/restore/unpublish, conflict detection, slug redirects, shared metadata and safe HTML.
- All 53 seeded records validate against the content schema, including the three incomplete drafts.
- The static renderer builds 87 currently published routes. Old generated files may remain in `pages/`, but the running server serves only its current route inventory.
- The content editor supports paragraphs, headings, bold/italic, lists, quotes, links and inline images. HTML is sanitized again on the server.
- Imported and uploaded media can be selected from the media picker. Image/PDF upload limits remain unchanged.

## Remaining implementation work

Complete the Wix reconciliation, then finish reusable taxonomy management, related-content selection, page composition, SEO settings, scheduling, user roles/recovery, private inbox tools and independent air-data ingestion as listed in `CMS-PLAN.md`. The editor currently uses a comma-separated tag field and an editable topic label; these are not yet separate taxonomy-management screens. No Railway deployment has been performed.
