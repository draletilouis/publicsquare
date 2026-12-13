# Public Square EA

Public pages use clean URLs such as `/`, `/articles`, `/contact` and `/morning-1`.
Previous `/index.html`, `/pages/<slug>.html` and publication `/post/<slug>` links
redirect permanently to their clean addresses, preserving query strings. The
embedded map is at `/map`. Navigation, CMS publication links, canonical URLs and
the sitemap use the same clean paths; existing saved links and SEO metadata are
normalized when rendered. Assets and download files retain their extensions.

Typography is defined in `assets/typography.css`: Playfair Display Bold for
editorial headings, Georgia for publication text, and Source Sans 3 for interface
text and metadata. Source Sans 3 is self-hosted as a variable WOFF2 with weights
200–900; its Adobe SIL Open Font License is in `assets/fonts/SOURCE-SANS-3-LICENSE.md`.
Article and bulletin text share a responsive 18–20px reading size, 1.65 line height,
and a maximum measure of 68ch. The shared type tokens also supply the admin and map.

Articles display an estimated reading time alongside the author/date and on archive cards. It is calculated from the full readable body at 265 words per minute plus 12 seconds for the first inline image, 11 for the second and one second less per additional image down to a three-second minimum. The result rounds to the nearest minute with a one-minute minimum. It updates automatically on edits; summaries, markup, image alt text and link destinations are excluded.

Use Node.js 24. Run `npm ci`, then `npm run dev` and open **http://127.0.0.1:4173/**. The site has its own CMS and requires no Wix account. Stop a foreground server with Ctrl+C.

Open **http://127.0.0.1:4173/admin/** to manage content. On the first run, the server console prints a one-time setup link for creating the administrator. The **Content library** at `/admin/content/` edits existing and new articles, projects, bulletins, reports, videos, events and author profiles. It supports rich text, media selection, drafts, previews, publishing, revisions, unpublishing and address redirects. Existing general pages and shared navigation/footer remain in Pages & site content. The media library accepts images and PDFs and includes imported local media.

The full implementation roadmap is in [CMS-PLAN.md](CMS-PLAN.md), with import history in [MIGRATION-REPORT.md](MIGRATION-REPORT.md). The [12 December Wix reconciliation](research/wix-audit-2026-12-12/RESULTS.md) verifies all 43 published articles, eight projects and their bylines. Railway deployment and persistent storage instructions are in [RAILWAY.md](RAILWAY.md). The extracted air map and dataset reconciliation are documented in [AIR-MAP-INVENTORY.md](AIR-MAP-INVENTORY.md), with the continuous editing workflow in [AIR-MAP-PLAN.md](AIR-MAP-PLAN.md). Run `npm test` for the CMS workflow checks.

This standalone edition preserves the public content collected on 2 December 2026, with published articles and projects reconciled against Wix on 12 December 2026. The current design includes a civic briefing homepage, searchable research library and Kampala air-data guide. The research behind the design and the proposed production milestones are in [the global benchmark](research/global-benchmark.html).

The shared publication components are in `assets/publication.css`. The live-site design is applied by `assets/reference.css`, including local font files and responsive navigation. The main layout is in `layout.html`. The library reads local article titles, bylines and excerpts at render time. Add new non-article publications to the appropriate format in `catalogue.mjs`. Build the static edition after changing source content.

## Make an edit

### Write and publish in the editorial desk

Signing in opens the **Content library**, filtered to articles. Choose **Write an article**, add a title, choose an author or type their name, and write the story. Drafts save automatically after a short pause once a title is present; the saved draft address lets you reload and continue. **Save draft** (or Ctrl/Cmd+S) saves immediately. Choose **Preview**, then **Publish** when ready. Editors see **Send for review** instead. **Article details** holds the optional cover image, summary, address, date, topic and other content types. The address is generated from the title, the date defaults to today in Nairobi, and an empty summary uses the opening paragraph. **More options** holds scheduling and unpublishing. Site tools remain in the library sidebar, which is hidden while writing. Use **Create author** beside the author selector to create a reusable profile with a name, optional biography and portrait. Select that same profile on future publications. **Authors** in the sidebar opens profile management; **Edit author profile** opens the selected profile in another tab, and **Refresh authors** reloads profile choices without clearing your work. Publish profile changes to update linked bylines and archive portraits.

Choose **Upload image from computer** for cover images or author portraits. **Insert image** accepts a new upload or an existing library image, with an image description and optional caption. The PDF picker also supports uploading from the editor. Files remain in the media library for reuse; uploading does not publish your unfinished content. JPG, PNG and WebP images and PDF documents are accepted, up to 10 MB per file. Reports accept a PDF path, videos accept a source address, and events accept dates with a timezone. Air bulletins have reporting dates, weekly PM2.5 average and source fields. Publishing updates the public page and its listings; editing a draft preserves the published version. The old `/editor/` bookmark redirects here.

The CMS saves users, sessions, page edits, revisions, activity and publications in `var/cms.sqlite`, or `CMS_DATA_DIR/cms.sqlite` when configured. Uploaded files are in that directory's `uploads/` subdirectory. An existing `editorial.json` in the same data directory is imported once and kept as a recovery copy. Back up the database and uploaded files with `npm run admin:backup`. Existing imported templates remain in `content/`; the CMS stores edits separately. A static build includes only published content.

1. Open `content/index.html` to edit the homepage, or choose another file in `content/`. Each file starts with its browser title in an HTML comment.
2. Save your change and refresh the browser. The server reads the current template on each page request.
3. Run `npm run build` when you want to regenerate the static homepage and files in `pages/`. Open `index.html` directly to read the static edition.

Edit `layout.html` for the shared header and footer, `assets/site.css` for the design, and `assets/site.js` for the menu and article pagination. Changes to files under `assets/` take effect when you refresh. The map uses `map/index.html` and `assets/map.css`. Shared interface icons are in `icons.mjs`.

To add a page, copy a template in `content/` to a new filename. Use lowercase letters, numbers and hyphens. Link to the new page with `{{page:filename-without-extension}}`. Use `{{root}}assets/` for asset paths.

## What works offline

Page navigation, article pagination, photographs, fonts and the report PDF use local files. The content is a snapshot. Edits in this folder and updates in Wix are independent.

Article topic links open local index pages. The contact form saves one JSON file per enquiry in the data directory's `inquiries/` subdirectory. This folder is excluded from Git and from public web routes. The Site manager provides a private enquiry inbox with assignment, notes, status and CSV export. Optional email notifications require an explicitly configured delivery service. Email links open the visitor’s mail app. The map controls use local copies of Leaflet 1.9.4 and Papa Parse 5.3.0. Community readings and CSV downloads are served by this Node application; the map needs the running server, including when viewing a static build. Background map tiles load over the internet. Videos and external sources open on their respective services.

## Credits

Article bylines and project credits are included on their pages. The homepage market photograph is by Alvinategyeka and is displayed cropped to fit the layout. [Original photograph](https://commons.wikimedia.org/wiki/File:ST._BALIKUDEMBE_OWINO_MARKET.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

## Public air quality map

Open `/pages/air-quality-map.html` or `/map/index.html`. The map reads `/api/air-map` from this server, with no Wix or Vercel data requests. The initial validated archive has 60,190 readings; the default 0–500 range shows 60,100. Invalid coordinates are withheld, original files stay preserved, and recent-time filters remain hidden until recording timezones are confirmed. Dense views display at most 6,000 sampled points while statistics use all matching measurements. Contributor filters, same-domain share links and validated CSV downloads are supported. The browser checks for published updates every five minutes while visible.

`npm run air:import -- <snapshot-directory>` verifies checksums and publishes a complete normalized snapshot to `CMS_DATA_DIR/air-map/published.json` (default `var/air-map/`). The previous snapshot is preserved on replacement. Without an argument the importer uses `map-migration/latest-snapshot.json`. `npm run air:snapshot` acquires a fresh source inventory; see AIR-MAP-INVENTORY.md before using new originals. After the Air quality admin has initialized, the database becomes authoritative and the command-line bootstrap importer refuses to overwrite it. Use the admin for all subsequent updates.

### Update map datasets through the admin

Open `/admin/air/` after signing in. Existing published archive collections are imported once into the database. Use **Contributors** to create or rename reusable contributors. Choose **New collection**, select a contributor, upload a CSV, confirm PM2.5 units and save the draft. Common headers are detected; CSV column mapping lets you choose different headers. Review accepted/rejected rows, blank rows, possible duplicates, missing times and readings above 500, then preview and confirm public-release review before publishing.

For an existing collection, choose **Append readings to this draft** for additions, **Replace / correct this collection** for corrections, or metadata-only editing. Append reports overlaps but keeps rows; resolve unexpected duplicates in the source file before publishing. Uploads are limited to 25 MB/200,000 valid readings and collections to 300,000. Invalid rows are omitted from the publishable draft and summarized for review. Times remain unconfirmed rather than being guessed.

Publishing atomically selects a complete revision; drafts and restore operations do not change the public version. Unpublish removes the collection without deleting history. Revision history restores an earlier version as a draft. Contributor name saves immediately update attribution on linked published collections. Private previews require an administrator session and disable sharing/downloads.

Map contributors, collections and revisions live in `cms.sqlite`. Immutable original uploads live in `CMS_DATA_DIR/air-map/originals/`, and initial migration originals remain in `map-migration/`. Back up and restore the database with these directories together. The old `published.json` is a one-time bootstrap source, not the ongoing publication store.

## Site manager

Open `/admin/manage/` for homepage selections and section order; navigation, branding, contact and footer settings; page composition; reusable categories/tags and related content; team order and partners; map text/view/legend; SEO and redirects; the enquiry inbox; publishing queue; and accounts/recovery. Settings have drafts, revisions, restore and publish controls. Previews offer desktop and mobile widths; map previews are private. Existing public presentation stays unchanged until a corresponding setting is published.

In Homepage, write a lead story snippet to control the text below the lead headline independently of the article summary. The snippet is displayed in full; leave it blank to use the article summary. Edit the introduction, topic labels, buttons, image captions, featured-stories heading and partners heading. Leave a label blank to preserve its current wording. Labels also apply to the original homepage without enabling the managed layout. Listing pages controls article pagination (1–100 per page) and per-listing headings, introductions, empty messages and sorting. Default preserves the existing order; manual uses publication sort order and the team selection order for authors. The research library keeps title order. These controls support drafts, private previews, revisions and publishing.

Enable the managed homepage to choose a lead manually or use the latest published article, add featured stories/bulletins/projects and reorder/hide sections. Page sections can replace general page bodies or create new addresses; supported sections include text, headings, images, galleries, cards, quotes, statistics, downloads, video links, calls to action and related publications. Publication pages remain in the Content library. Once a structured page or site layout is active, its competing generic editor is removed from the page list.

Keep category/tag identifiers stable; edit their display names and choose them in the content editor. Team profiles reuse Content library authors; partners have logos and links and can appear on the homepage and `/pages/partners.html`. Map legend changes require valid ordered thresholds, a source and explicit review. Recording timezone confirmation remains a separate data-quality task. `/sitemap.xml` and `/robots.txt` reflect the configured site; noindex pages are excluded from the sitemap. `PUBLIC_ORIGIN` supplies production canonical and sharing URLs.

Editors save drafts and submit publications for review. Administrators and the owner publish and schedule. Send for review and Schedule save any pending draft changes first. Choose a future date and time in the scheduler; it uses your browser’s timezone. The publishing queue links to review drafts and can cancel pending tasks. A 30-second worker checks schedules, including overdue work after startup. If the draft version or scheduler permission changed, publication stops with needs-attention rather than publishing unintended edits. The app must be running; Railway should use one replica and stay awake for punctual scheduling.

Accounts & recovery creates one-use invitation/recovery links expiring in one hour; share them privately. Links are not emailed automatically. Editors cannot publish, access enquiries or administer accounts. The owner manages administrator roles; role changes and password recovery revoke existing sessions. If the only owner is locked out, run `npm run admin:recover -- owner@example.org` with the correct `CMS_DATA_DIR` on the server and use the private console link. Account access, settings and operations are included in the audit log and SQLite backup.

### Enquiry notification delivery

Notifications are off by default. Set `MAIL_WEBHOOK_URL` to a private HTTPS service that sends transactional mail and optionally `MAIL_WEBHOOK_TOKEN` for bearer authentication, then publish an enabled Enquiry notifications configuration with sender/recipient. The service receives POST JSON `{id,to,from,subject,text}` and an `Idempotency-Key` header; it must deduplicate by id and return 2xx only after accepting the message. Sender verification and mailbox delivery belong to that configured service. A successful handoff is recorded as sent; it is not proof of mailbox delivery. No delivery service has been configured or tested against a real mailbox.

The worker tries failed handoffs up to three times. Disabling notifications pauses pending delivery. Interrupted handoffs are marked failed on startup; review the provider before retrying uncertain deliveries. The module shows queue counts and can retry failed notifications. Back up the database and enquiry files together; queued messages and private notes are retained there.
