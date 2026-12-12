# Public Square EA — independent CMS and Railway plan

Updated 8 December 2026. The deployed application will run on Railway and own its content, users and files. Wix is only a migration source; no Wix account, API, embed or runtime will be required for publishing.

## Architecture

- Node.js 24 web service serving the public site and authenticated `/admin/` dashboard.
- SQLite database and uploaded files on a Railway persistent volume mounted at `/data`. Start with one service replica. Move to PostgreSQL plus object storage before introducing multiple replicas or a separate publishing worker.
- `PUBLIC_ORIGIN` defines the canonical HTTPS domain. Railway supplies `PORT`; the production service binds to `0.0.0.0`.
- Public pages read published content. Drafts, private records and original imports stay separate. Static export remains an optional distribution format, not the editing source.
- First-run owner creation through a one-use setup secret, password hashing, server-side sessions, same-origin checks and CSRF protection. Extend this to owner, administrator, editor and contributor roles.
- Store content relationships using stable IDs. Generate listings and search results from those records; store homepage selections as references.

## Editing inventory

| Module | Admin controls | Automatic public effects |
| --- | --- | --- |
| Homepage | Featured story, heading, excerpt, image, caption, buttons, selected stories, air feature, section order and visibility | Linked story/byline updates; latest bulletin available as automatic selection |
| Articles | Existing and new posts, rich text, inline media, author, dates, summary, cover, categories, tags, related items | Article page, archive, search, author page, sitemap and selected homepage cards |
| Bulletins | Air and general editions, reporting period, readings, sources, narrative, PDFs and briefing videos | Archives, research library and homepage; computed comparisons retain source/period |
| Projects | All projects, slug, title, status, dates, descriptions, outcomes, galleries, team, partners, related resources | Project index, detail page and related-content links |
| Reports | Title, authors, abstract, cover, edition/date, PDF attachment, download labels | Reports index, search and project resources |
| Videos | Title, description, thumbnail, source URL, duration, speakers, date, transcript and related items | Video index, search and embedded project resources |
| Events | Title, dates/timezone, venue, speakers, image, registration link, cancellation and archive state | Upcoming/past event listings |
| About and team | Mission, focus areas, biographies, roles, portraits, profile links, order and visibility | About/team pages and reusable author profiles |
| Pages | Browser title, headings, text, images, captions, links, reusable section blocks; add/reorder/hide sections | Public page after publishing |
| Navigation and footer | Logo, menus, nested groups, labels, destinations, contact details, social links and copyright | Shared desktop/mobile navigation and footer |
| Branding | Approved color, font and spacing presets; logo variants and image focal points | Consistent site styling and responsive previews |
| Media | Upload, search, reuse, replace, folders, descriptions, credits, licence and crops | Referenced content updates; prevent deletion of files still in use |
| Air data | Dataset imports, source settings, contributors, attribution, validation, corrections and default map filters | Map and derived readings with source, units, timestamps and calculation history |
| SEO and sharing | Slugs, metadata, share image, canonical URL, indexing settings and redirect management | Sitemap, social previews and preserved old links |
| Enquiries | View, assign, mark handled, export and retention settings | Private inbox; configured email delivery |
| Subscribers | Signup copy, consent, subscription state, unsubscribe and export | Newsletter integration, with sending configured separately |
| Administration | Users, roles, workflow rules, activity, revisions, backups and restore | Controlled publishing and recovery |

## Publishing behaviour

Draft → preview → review (if configured) → publish now or schedule. Editing a published item preserves its live version. Unpublish/archive and recoverable deletion are distinct actions. Restoring a revision produces a draft, never an automatic live overwrite. Show conflicts when another editor saved first. Validate destinations, media types, required metadata and date ranges.

Calculated air-quality figures should be derived from the approved data. Corrections must preserve provenance, rather than silently replacing measured values. Browser-facing content must never execute admin-entered scripts.

## Work phases and acceptance criteria

### 1. Foundation and existing-page editing — started

- [x] SQLite persistence, including one-time import of the existing editorial JSON.
- [x] Administrator setup/login/logout, hashed passwords, expiring sessions, CSRF and origin checks.
- [x] Existing-page text, image, image-description and destination fields; shared header/footer editing.
- [x] Save draft, sandboxed preview, publish, return to original, revision restore and activity records.
- [x] Initial image/PDF upload library on persistent storage.
- [x] Dockerfile, Railway healthcheck/configuration, environment example and backup command.
- [ ] Full owner-account recovery and user/role management.
- [ ] Automated off-volume backups and a Railway restore rehearsal.

Acceptance: edits survive restart, drafts stay private, published edits render, concurrent saves conflict, and unauthenticated writes fail. Phase 1 must pass these checks locally before any deployment.

### 2. Content reconciliation and complete publication editing

- [x] Import the 33 complete local articles into structured records, preserving their existing URLs, rich content and local media.
- [x] Import five complete projects and queue UCAII, AirTrack Premium Uganda Pilot and GreenLyf–MUBS as unpublished reconciliation drafts with verified summaries.
- [x] Reconcile all 43 published Wix posts and eight complete projects, including original source IDs, full text, media, dates and exact published bylines. See the [12 December results](research/wix-audit-2026-12-12/RESULTS.md). The earlier browser usage-limit block was resolved through the connected Wix API.
- [ ] Map the 310 Wix page-content items into stable named fields, preserving captions, image descriptions and destinations.
- [x] Rich-text editing for imported/new content, reusable author profiles, cover/inline media selection, slug changes and redirects, revisions and unpublishing.
- [x] Structured article, project, bulletin, report, video, event and author editors; initial local migration totals 53 records (50 published, three incomplete drafts).
- [x] Generate the library, archives, bylines, listings and selected homepage references from the structured records.
- [ ] Separate category/tag management and related-content selection. Topic and comma-separated tag fields currently work in the editor and archive filters.

See [MIGRATION-REPORT.md](MIGRATION-REPORT.md) for the completed counts, reconciliation limits and verification.

Acceptance: every retained imported item can be edited from the dashboard, has a matching public page, and appears once in its intended listings. Verify counts and representative content against the migration inventory.

### 3. Page composition and reusable site settings — implemented

- Add predefined blocks: text, image, gallery, cards, quote, statistics, downloads, video, call-to-action and related content.
- Add/reorder/hide sections; select homepage stories manually or by latest publication.
- Structured navigation, footer, contact, social and brand settings; mobile and desktop previews.
- Complete team, partners, SEO metadata, sitemap and redirect tools.

Acceptance: all routine page, menu, branding and homepage changes work without editing files. Layout controls preserve responsive and accessible output.

### 4. Operations and air-data independence

- Enquiry inbox, subscription management and configured transactional email.
- CSV/data upload review, contributor management, dataset versioning, validation and corrections.
- Follow [AIR-MAP-PLAN.md](AIR-MAP-PLAN.md) for continuous uploads, append/replacement revisions, preview/publish, provenance and migration reconciliation. The owner confirmed the current data is maintained in GitHub and deployed through Vercel.
- Replace the map's current portable-motoring.vercel.app data dependency with this application's own datasets and downloads. Map tiles may remain an explicitly configured external provider.
- Scheduled publishing, review permissions, recoverable deletion, media usage tracking and account recovery.

Acceptance: no Wix service is needed for any public/admin function; data sources, provider dependencies and failure states are visible and manageable.

### 5. Railway release

- Connect the source repository, attach the persistent volume, set the canonical domain and production variables, and create the administrator.
- Run the migration with a report; review public content, image rights, links, redirects and forms.
- Rehearse backup/restore and database migration rollback in staging; configure uptime monitoring and off-volume backups.
- Verify publishing, uploads and sessions survive a Railway redeploy. Check HTTPS cookies, mobile layouts, accessibility and production error handling.
- Switch the domain only after the staging acceptance checks pass.

## Current scope boundary

The Content library, Air quality admin and Site manager now cover publications, reusable profiles/contributors, CSV datasets, homepage selection, page sections, branding/navigation/footer, taxonomy/related content, partners/team order, map settings/legend, SEO/redirects, private enquiries/export, review/scheduling and role-based accounts/recovery. Settings and dataset revisions support draft/preview/publish/restore. Email notification delivery is implemented but disabled until a private HTTPS delivery service is configured and verified.

Remaining release work includes Wix article/project reconciliation, actual Railway deployment, off-volume backup automation/restore rehearsal, confirmed recording timezones, external mail configuration and delivery verification, and production operational checks. Subscriber/newsletter management and media usage tracking remain separate roadmap items; they are not part of the newly implemented site-control modules.

## Deployment references

- [Railway persistent volumes](https://docs.railway.com/volumes)
- [Railway deployment healthchecks](https://docs.railway.com/deployments/healthchecks)
- [Railway Dockerfile builds](https://docs.railway.com/builds/dockerfiles)
