# Wix comparison — 12 December 2026

**Historical audit, since resolved:** See [reconciliation results](RESULTS.md) for the completed 43-article/eight-project import and exact author checks. The findings below record the state before the update.

The local site is **not fully up to date with Wix**. This was a read-only content audit; no Wix or local publications were changed.

## Sources and scope

- Live, signed-in [Public Square EA Wix dashboard](https://manage.wix.com/dashboard/39bf5135-4b19-466c-a27f-d1c9c5545166/home) and [published posts inventory](https://manage.wix.com/dashboard/39bf5135-4b19-466c-a27f-d1c9c5545166/blog/posts). The dashboard link was recovered from the earlier project conversation. Keep this link for future reconciliation.
- Read-only `var/cms.sqlite`, checked against the source templates. The accompanying [local inventory](local-inventory.json) records titles, publication state, dates and authors without account/session data.
- Public Wix archive and older indexed pages, used as supplementary evidence only. Cached pages can differ from the live dashboard.
- Earlier [migration report](../../MIGRATION-REPORT.md) and [air-map inventory](../../AIR-MAP-INVENTORY.md), explicitly treated as historical evidence rather than a new live check.

Wix currently reports **43 published posts**. The local database has **33 published articles**. Forty Wix rows were inspected in the live accessibility inventory; the final three rows were not rechecked after browser state capture failed. Nine named missing articles are confirmed. Two Wix records share the title “The Cost of Looking Away”; compare their bodies before deciding whether both belong in the replacement site. A ten-record count difference does not establish ten distinct missing stories.

## Confirmed missing articles

None of the following titles appears in the local publication database or article templates:

| Wix title | Publication date shown by Wix | Author shown by Wix |
| --- | --- | --- |
| PUBLIC SQUARE EA STATEMENT: CLOSING THE #UTLHeist CAMPAIGN | 12 December 2026; dashboard explicitly shows this date | Pamoja Public Square EA |
| Our Clean Air Pledge: Building a Student-Led Movement Across Uganda’s Universities | 6 December 2026; dashboard explicitly shows this date | Owomugisha Julian Tabaro |
| MUBS Students Take Clean-Air Learning Beyond the Classroom | 6 December 2026; dashboard explicitly shows this date | Owomugisha Julian Tabaro |
| What Testing AirTrack in Kampala Means to Us | 6 days ago at inspection | Owomugisha Julian Tabaro |
| Public Square in the Press | 6 days ago at inspection | Pamoja Public Square EA |
| A University Can Help an Entire Community Understand the Air It Breathes | 6 days ago at inspection | Owomugisha Julian Tabaro |
| Why official vehicles are for official work | 6 days ago at inspection | Pamoja Public Square EA |
| #JusticeForPensioners concludes in success for more than 1,600 pensioners | 5 December, GMT+3 | Pamoja Public Square EA |
| Court of Appeal dismisses bid to divert 20 percent of pensioners' awards | 5 December, GMT+3 | Pamoja Public Square EA |

The [public Wix archive](https://www.publicsquareea.org/blog) additionally exposes six of these stories. The live dashboard identifies today's UTL statement and the two pensioners stories that were not visible on the cached first archive page.

## Differences in existing articles

| Item | Local site | Wix evidence | Action |
| --- | --- | --- | --- |
| Bulange monitor installation | Title stops at “health and susta” | Live Wix title continues “health and sustainability of the Kingdom of Buganda.” | Restore the full title after importing the exact source metadata. |
| Permissible prejudice | Title stops at “redeeming si” | Live Wix title ends “redeeming side.” | Restore the full title. |
| Democratizing Air Quality Information and Advocacy in Uganda | 23 March 2026 | Live inventory displays 24 March, GMT+3 | Check the original timestamp/timezone and intended public date. |
| Better days at Uganda Telecom? | Local byline/profile is Dicta Asiimwe | Live Wix inventory assigns it to Pamoja Public Square EA; older indexed Wix archive used Dicta Asiimwe | Review author metadata against the actual published byline before changing attribution. |
| Public Square EA at COP30 | Local published copy exists | Wix inventory marks unpublished changes on the published record | Distinguish the published version from the Wix draft; do not publish the draft automatically. |
| The Cost of Looking Away | One local article record | Two same-title Wix published rows | Compare bodies, URLs and metadata before importing another copy. |

Article bodies, inline images, captions and links have not been compared byte for byte across all existing stories. Matching a title is not proof that its content is current.

## Other sections

| Area | Local state | Finding / remaining verification |
| --- | --- | --- |
| Projects | 8 records; 5 published, 3 drafts | UCAII, AirTrack Premium Uganda Pilot, and GreenLyf Network–MUBS remain unpublished drafts with empty bodies. Their names and summaries were previously observed in Wix. A fresh complete export of all eight Wix project records is still needed. |
| Bulletins | 3 published CMS records | The original bulletin template preserves an additional Morning Square block beginning “Uganda Mourns Jose Chameleone,” but this is not a separate record in the main bulletin library. It is preserved content, not wholly absent content. Check current Wix editions before promoting it. |
| Reports | 1 published record | Balaalo report and local PDF are present. Current Wix PDF identity/checksum and any newer reports remain unverified. |
| Videos | 5 published records | The known five videos are present. Current Wix titles, full descriptions, destinations and thumbnails still need exact reconciliation. Local descriptions are condensed. |
| Team | 3 published profiles | Profiles exist. Local Herbert role is Finance Manager; the older indexed Wix team page says Projects Lead. This cached discrepancy needs current editor confirmation, not an automatic overwrite. |
| Air-quality data | Prior validated import | The 8–9 December inventory preserved 30 CSV archives. It explained historical Wix 62,215 default-filter readings versus local 60,100: local validation withholds invalid coordinates. This difference is not proof of missing valid readings. New Wix/Vercel data and checksums have not been reverified today. |
| Navigation, general pages, images and SEO | Local CMS/templates and URL aliases exist | No complete fresh export of the historical 310-item Wix page-content collection was obtained. Homepage choices, partner lists, every image/PDF, page text and all legacy links cannot be certified current. |

## Access observations and limits

Direct browser access to `www.publicsquareea.org` failed with `ERR_NAME_NOT_RESOLVED`. Direct reads of the previously used Railway hostname `publicsquare-production.up.railway.app` also failed DNS resolution from this environment. These observations do not establish a worldwide outage. The signed-in Wix dashboard itself loaded successfully in Chrome and supplied the live inventory above.

Native browser state capture then failed while checking the remainder of the post list, including a failed attempt to reacquire the window. Therefore, the deployed database, the last three Wix article rows, current general pages and current datasets are not certified by this audit.

## Reconciliation order

1. Export the nine confirmed missing stories with full bodies, images, captions, original URLs, authors and exact timestamps.
2. Compare the two same-title Wix records and the existing article metadata discrepancies.
3. Complete the three project drafts from the original project records.
4. Reconcile bulletin editions, general pages, report/PDF and video metadata, team and partner details, and original-link redirects.
5. Recheck the map embed and source CSV checksums; preserve validation/quarantine rules.
6. Verify the deployed database and public routes when the deployment is reachable, before declaring the migration complete.
