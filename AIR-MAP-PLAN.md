# Continuously maintained air quality map

## Public map implementation status

The local public map now reads the validated snapshot from its own `/api/air-map` endpoint. It has 60,190 valid readings and 60,100 in the default concentration range, after excluding invalid coordinates. Original files remain unchanged. Shared URLs and normalized CSV downloads use the local domain; data refreshes every five minutes while the page is visible. Timestamp-based filters remain unavailable pending timezone confirmation. Admin dataset management is implemented at `/admin/air/`: reusable contributors, CSV mapping/validation, drafts, private previews, append/replacement, publish/unpublish, version conflicts and revision restore. Collections and readings are stored as immutable revisions in SQLite; `air-map/originals/` preserves uploaded sources. Existing validated file data is bootstrapped once, then SQLite is authoritative. The published snapshot and originals are included in backups when present. Railway requires copying/importing the data onto its persistent volume before launch.

## Current workflow and evidence

See [AIR-MAP-INVENTORY.md](AIR-MAP-INVENTORY.md) for the extracted current embed, verified fallback mechanism, preserved 30-file snapshot and reconciliation findings. This supersedes earlier access limitations below.

The owner confirmed on 8 December 2026 that CSV files are added to a GitHub repository connected to Vercel. The exact repository and deployment configuration still need inspection.

Direct Chrome inspection on 8 December confirmed that the live Wix map page embeds a Wix-hosted HTML document at `https://www-publicsquareea-org.filesusr.com/html/9ca46a_b1db3382ebc2ac7c24ee341049b6786d.html`. With default filters (all contributors, all time, PM2.5 0–500), it displayed 62,215 readings, 30 contributor labels, average 61.8 and maximum 500.0. These are filtered UI statistics, not a verified raw dataset inventory. The status reads “Includes archived readings recovered 7 December 2026.” Its methodology says statistics use all matching readings while dense routes show a sample of measured points. This is newer than the local imported map and must be reconciled before migration. The Wix dashboard was accessible; its site editor initially remained on “Loading your pages…” so the embed's editable source and upload configuration were not yet inspected.

The local imported `map/index.html` contains a fixed list of 30 CSV filenames and contributor labels. It fetches those files from `https://portable-motoring.vercel.app/`, uses a hard-coded cache version, and points shared links and downloads to that service. The local site embeds the map in an iframe. This is a file-based published-data integration, not evidence of a Wix CMS collection supplying readings.

Current flow: monitor export → CSV added/updated in GitHub → Vercel deployment → browser loads CSVs → map displays readings. A new file also needs an entry in the map's configured list. Verify the repository before deciding whether any of those steps are automated there.

## Replacement admin workflow

### Wix editor verification

Direct read-only inspection reached **Wix Editor → Page: Air quality map → HTML component `html1` → Edit Code → HTML Settings → Code**. The field contains the full map HTML, starting with the Kampala Community Air Quality Map document and Leaflet 1.9.4. The map page's Velo code shows only the default `$w.onReady` starter template. Thus map-code edits are made in the embedded HTML component rather than that page's Velo code. No Update, Save or Publish button was pressed during inspection.

The exact current data-loading section could not be read: native accessibility capture failed while scrolling the HTML field and failed again when reacquiring the browser window. Treat the local copy's Vercel CSV configuration as historical evidence until current embed source is exported/reconciled. In particular, do not assume recovered archive data comes from the same host or that all 62,215 displayed readings are supplied by the original 30 files.

Admin → Air quality → choose/create contributor → choose new collection or correction → upload CSV → map columns and timezone → review validation and changes → save draft → preview map → publish.

Routine uploads and corrections must take effect without a source-code edit or deployment. The currently published dataset stays available during review, upload failure or invalid imports.

| Existing operation | Admin replacement |
| --- | --- |
| Add a CSV to GitHub | Upload a new collection from the computer |
| Edit a CSV and redeploy | Upload a replacement revision or correct selected readings |
| Add filename/contributor to JavaScript | Select a reusable contributor and name the collection |
| Change contributor labels in code | Edit the contributor profile once |
| Change cache version | Publish a new dataset revision; API cache keys change automatically |
| Remove a file or list entry | Unpublish the collection, retaining originals and audit history |
| Revert a Git commit | Restore an earlier revision as a draft, then publish |
| Link to Vercel CSV downloads | Download the matching published revision on our domain |

## Records and relationships

- Contributor: stable ID, display name, optional organization, public attribution and optional author-profile link. Do not merge similar names automatically.
- Collection: stable ID, contributor, title, device identifier if known, collection period, methodology and publication state. One contributor can have many collections; suffixes such as `otim1` and `otim2` must not require duplicate contributor profiles.
- Revision: collection ID, parent revision, immutable original-file reference, checksum, column mapping, units, timezone, accepted/rejected counts, actor, reason and creation date. A collection has one explicitly selected published revision.
- Reading: revision ID, source row identifier, coordinates, PM2.5, original timestamp value, normalized timestamp when known and quality flags. Corrected values retain provenance.
- Import job: status, progress and validation report. Large imports should be processed with bounded memory and recover safely after interruption.
- Map settings: default view, permitted filters, labels, methodology, source links, tile provider and versioned legend definitions. Changes to interpretation require review and documented source/version.

## Continuous-update rules

1. Explicitly choose **new collection**, **append readings**, or **replace/correct a collection**. Never infer replacement from the filename. Appends produce a complete new collection revision rather than modifying published readings in place.
2. Check exact-file duplication using checksums; show possible overlapping rows using source identifiers or normalized fields. Do not automatically delete readings that merely look alike.
3. Preview counts and differences against the published revision. Show valid, rejected, missing-time, suspicious and out-of-area rows. Validate numeric finiteness, coordinate bounds, nonnegative concentrations, units and timestamp formats. Missing/ambiguous timestamps are not invented.
4. Keep raw files immutable. Stage imports separately and atomically switch the published revision after validation; readers must never see a half-imported replacement.
5. Check revision versions on save/publish to prevent two administrators overwriting each other's work. Audit uploads, corrections, profile edits, publish, unpublish and restore actions.
6. Published maps and downloads use the same revision. Serve last successfully published data during an import failure and display freshness/availability clearly.
7. Exclude unknown-time readings from recent-time filters, with an explicit option to view undated readings. Distinguish measurement dates from upload/publication dates.
8. Encode contributor names and uploaded metadata safely in map labels/popups. Protect uploads and publishing with existing authentication and CSRF controls; keep unpublished data off public routes.
9. Review public coordinates and contributor attribution before publishing. Retain detailed originals under controlled access when public exports need reduced precision or fields removed.
10. Query by bounds, time and contributor; measure actual row counts before choosing clustering or aggregation. Avoid downloading the complete historical archive on every map visit.

## Migration and release

1. Inspect the GitHub repository and deployment setup. Inventory all datasets, including files not listed in the map, and record a source commit/checksum manifest. Confirm export format, timezone and collection/contributor mapping with the owner.
2. Preserve originals and import to staging with a reconciliation report. Flag ambiguous names, malformed rows and overlaps for review. Keep the original map available.
3. Implement contributors, collection/revision storage and the upload/validation/preview workflow, followed by publish/unpublish/restore and the public query/download API.
4. Connect the existing Leaflet interface to the API. Preserve working filters and URLs where possible; generate share links on our domain. Old Vercel links require a redirect configured in the old project if control is available.
5. Compare original versus new accepted readings, contributor/collection counts, coordinates, statistics and filter output. Document differences from intentional validation fixes rather than silently forcing equal totals.
6. Rehearse repeated append/replacement uploads, duplicates, simultaneous edits, failed imports, rollback, redeployment and restoring both database and original files. Extend backup/restore to include map originals; the current backup script copies only uploads and inquiries alongside SQLite.
7. Cut over after reconciliation. Avoid a period where independent edits to GitHub and the new admin diverge: select a source commit, record any subsequent changes, then make the admin authoritative. Retain the previous map and data for rollback.

## Railway storage

Initially fit the application's single-replica SQLite/persistent-volume architecture, subject to the measured data size. Store raw files in a dedicated persistent directory and include them in off-volume backups. Keep data import separate from the application build. Move readings to PostgreSQL/PostGIS or files to object storage if measured volume, query load or replica requirements warrant it; do not couple the admin workflow to that storage choice.

## Still to inspect

- GitHub repository URL, active branch and Vercel deployment configuration.
- Monitor-export timezone, device details and the reason for invalid coordinates in raymondz.csv. Headers, sizes and row counts are now inventoried.
- Whether existing updates replace files, append rows or add new files.
- Any additional unpublished datasets or code changes that differ from the extracted published embed.

Wix dashboard inspection was previously blocked by the connected browser service usage limit. The external map URL was also unavailable through the web-reading tool during this inspection. Neither limitation establishes that the deployed map is offline.
