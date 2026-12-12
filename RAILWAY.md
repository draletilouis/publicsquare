# Railway deployment

The site is independent of Wix. Deploy the Node service, not the generated static files.

1. Connect this repository to a Railway service. The root Dockerfile installs locked dependencies and runs `node server.mjs` with Node 24.
2. Attach a persistent volume at `/data`. This is required before accepting edits or uploads.
3. Set `PUBLIC_ORIGIN=https://your-service.up.railway.app` (or the final custom domain), `NODE_ENV=production` and `CMS_DATA_DIR=/data`. Railway sets `PORT` automatically. Environment-file examples are documentation; the server does not implicitly load `.env` files.
4. Deploy one replica. `/healthz` is configured as the deployment healthcheck and works with Railway's healthcheck host.
5. In the private service logs, open the one-time administrator setup link. Create the owner email and a password of at least 12 characters. The token stops working once the first administrator exists. An optional random `ADMIN_SETUP_TOKEN` service variable can define this bootstrap secret.
6. Sign in at `/admin/`. Use Content library for publications, projects, reports, videos, events and author profiles; Pages & site content for general pages and shared navigation/footer; and Media library for uploads.
7. Verify an edit and upload survive a service redeploy before using the site in production. A volume-backed service can have brief redeploy downtime.

The volume holds `cms.sqlite` (including its SQLite WAL/SHM companions while active), `uploads/` and `inquiries/`. Never replace it with an empty directory during deployment. Do not run multiple app replicas against this database.

Run `npm run admin:backup` in the service to create a consistent SQLite snapshot plus uploaded files, enquiries and any map migration snapshots under `/data/backups/<timestamp>/`. Download/copy that directory off the service; a backup left on the same volume is not disaster recovery. Automated off-volume backups remain a release task.

To restore, stop the service, save a copy of the existing data directory, restore `cms.sqlite`, `uploads/`, `inquiries/` and `map-migration/` (when present) from one backup into a clean data directory, and restart with that path as `CMS_DATA_DIR`. Do not retain WAL/SHM files from a different database. Keep the application revision matching the backup because current page edits are tied to the imported template version. Rehearse this in staging before launch.

For local development use `npm ci` and `npm run dev`. The default data directory is `./var`, the listener is loopback-only, and the console prints the initial setup link. The original editorial JSON is imported once and retained as a recovery copy. Subsequent publication changes are saved in SQLite.

Static export through `npm run build` includes published page changes, but uploaded `/media/` files and the admin APIs require the running service. It is not a standalone export of the CMS.

Follow the remaining migration, account-management and release tasks in [CMS-PLAN.md](CMS-PLAN.md).

## Seed the public map

The map data is excluded from the repository and Docker build. For a fresh database, before the first public map or Air quality admin request, copy the validated local `var/air-map/published.json` to `/data/air-map/published.json` on the attached volume, or copy the preserved migration snapshot and run `npm run air:import -- /data/map-migration/<snapshot-directory>` inside the running service. Do not run imports during Docker build or pre-deploy: the persistent volume must be mounted. Never expose the full migration directory as a static route.

The first map/admin request imports the bootstrap snapshot once into SQLite. After initialization, use `/admin/air/` to upload and publish updates; replacing `published.json` no longer changes the map. For migration of an already managed site, restore its database plus `air-map/` and `map-migration/` together instead of bootstrapping again.

Check `/api/air-map` returns 200 and the public map loads, then verify the map dataset and downloads survive a redeploy. A service without a published dataset returns a controlled 503 with a retry message. Backups and restores must include `air-map/` along with `map-migration/`, database, uploads and enquiries. Background OpenStreetMap tiles remain an external dependency.

## Primary domain cutover

The requested primary domain is `https://publicsquareea.org`. In Railway service Networking it is attached to port 8080. Namecheap BasicDNS uses an apex ALIAS (`@`) to `5wno809l.up.railway.app` and the `_railway-verify` TXT value supplied by Railway. Preserve mail records and the existing test-domain records.

Cutover completed 13 December 2026: valid HTTPS; `PUBLIC_ORIGIN=https://publicsquareea.org`; `REDIRECT_HOSTS=test.publicsquareea.org`. The homepage, articles, admin, sitemap and robots routes return 200. The old test domain returns 301 to the same primary-domain path and query. All 51 publication titles/bylines/dates and all 58 images were verified on the new origin; the previously reviewed single-letter capitalization edit is preserved.

The public footer includes **Staff login**, linking to `/admin/`. The `admin.publicsquareea.org` shortcut is attached to the same Railway service at port 8080; its Namecheap CNAME points to `k582d7do.up.railway.app`, with the Railway-provided `_railway-verify.admin` TXT record. The server redirects this exact admin hostname to the primary site's `/admin/` login. Existing `/admin/` paths are retained; writes to the shortcut hostname remain blocked so authentication stays on the primary origin.

After Railway validates ownership and issues a valid HTTPS certificate, set `PUBLIC_ORIGIN=https://publicsquareea.org` and `REDIRECT_HOSTS=test.publicsquareea.org`, then deploy the variable changes. The application redirects GET/HEAD requests from explicitly listed old hosts to the primary origin, preserving path and query. Other hosts and writes to old hosts remain blocked. Check articles, sitemap/canonical URLs and the admin sign-in form on the primary domain before considering the cutover complete.

## Accounts, schedules and notifications

The site manager is at `/admin/manage/`. Keep one service replica; scheduled publications and optional enquiry notifications are processed every 30 seconds and at startup. Disable sleeping if publication punctuality matters. Changed drafts or scheduler permissions produce needs-attention tasks instead of automatic publication.

Optional `MAIL_WEBHOOK_URL` and `MAIL_WEBHOOK_TOKEN` configure a private HTTPS mail-delivery service; the request contract and retry semantics are in README.md. Notifications remain disabled until explicitly enabled and published in the admin. Verify a test mailbox and the provider’s idempotency handling before enabling production enquiry delivery.

Restore the complete database with `uploads/`, `inquiries/`, `air-map/` and `map-migration/`. The database includes roles, settings, enquiry state, queued mail, schedules and account-access links. Review pending mail and schedules after a restore. For a locked-out owner, run `npm run admin:recover -- owner@example.org` in the running service environment; keep the one-use console link private.
