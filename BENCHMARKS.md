# HTTP performance measurements

Measured 12 December 2026, Node 24.19.0 on Windows. The benchmark was written and run before optimization (commit `cb7c3aa`). Its fixed-host correction was also rerun against that unchanged implementation: randomly allocated ports otherwise change absolute sitemap URLs. These are full-response HTTP measurements, including body transfer, with no browser cache, shortened bodies, synthetic delay, or timed 304 responses.

## Before and after

The baseline survey covered 129 page and API routes. Its slowest page was `/pages/library.html`; its slowest read API was `/api/admin/pages`. The same routes remained the focus after optimization, even though the bottleneck moved.

| Target | Before median | After median | Speedup | Before p95 | After p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Research library | 13.7434 ms | 0.3035 ms | 45.3× | 16.6340 ms | 0.4193 ms |
| Admin page inventory | 33.1701 ms | 0.3325 ms | 99.8× | 44.3685 ms | 0.5566 ms |

Each focus result uses 80 sequential requests after the survey's warmups. With eight concurrent clients and 160 requests, library throughput increased from 95.6 to 3,713.5 requests/second, and inventory throughput from 62.7 to 5,966.1 requests/second. These are local server measurements, not internet page-load times or a capacity guarantee.

First requests per route in the survey improved much less: library 32.75 → 11.71 ms; inventory 70.45 → 60.20 ms. Each is the first access to that route in a newly started server, after other routes have run. They are not isolated cold-process measurements. The cache must rebuild on a database write or deployment. Do not apply the warm-request speedup to those misses.

## Implementation and behavior checks

- Production keeps rendered HTML and its exact gzip representation in a bounded LRU cache (128 entries, 32 MiB); the private page inventory has its own one-entry, 2 MiB cache. Concurrent misses share work.
- Both SQLite `total_changes()` and `PRAGMA data_version` invalidate entries. This covers writes through the server and commits by other connections, including recovery tools. An older in-flight render cannot repopulate a newer cache. HTML and gzip are tied to the same source bytes.
- Every private inventory request still passes session and role checks. HTTP cache headers remain unchanged. Development continues reading source files on every request; production source files are immutable until the next deploy.
- Redirect lookup selects the matching publication in SQL instead of parsing every publication for every asset/page request. Public settings reads fetch only the live value, without constructing draft forms and revision history.
- All 129 surveyed responses matched baseline SHA-256, length, status, content type, cache-control, and ETag where present. The focused HEAD statuses and gzip bytes are checked as well. The 29-test suite passes, including development and production publishing, previews, redirects, roles, restart persistence, cache races, external commits, cache bounds, and authentication after a cache hit.

## Where the 100× goal fell short

Neither target reached a measured 100× sequential HTTP latency reduction. The page reached 45.3× and the inventory reached 99.8×; the latter must not be rounded into a claim that the goal was achieved. Uncached rendering and extraction still cost work, cache eviction and writes force misses, and loopback transport/authentication costs remain in warm requests. Browser rendering, images, TLS and internet latency were not included.

After these changes, `/api/admin/air` is the slowest surveyed read API (33.0 ms warm median); it still parses full map revisions to assemble its collection list. This optimization does not claim that every endpoint is now equally fast. Authentication/password hashing was left intact. The fixture has 53 publications, 30 monitoring collections and 60,190 readings; its content is imported from repository templates and the existing public map seed, without production credentials.

## Reproduce and inspect

```powershell
npm run benchmark -- --out=benchmarks/before.json
# Apply the optimization, keeping the generated fixture unchanged.
npm run benchmark -- --compare=benchmarks/before.json --out=benchmarks/after.json
npm test
```

Run the first command on the baseline implementation, not on the optimized checkout. The default isolated fixture lives under ignored `var/performance-fixture`; the benchmark creates only a local test owner/session there. Never point `--fixture` at a live database. A fixed request Host keeps the response comparison stable while the physical listening port remains random. Every route is surveyed with two warmups and 15 measurements. Timings are captured before body hashing, and both implementations use the same harness and fixture. CPU scheduling and filesystem cache state introduce run-to-run variation; no samples were filtered to meet a target.

Raw results: [before](benchmarks/before.json), [after](benchmarks/after.json). Railway's pre-deployment library check is recorded separately in [railway-before.json](benchmarks/railway-before.json); it measures loopback within the deployed container, not client-to-Railway network time.

## Railway verification

Deployment `c8ed75ff-92e6-4a5e-b1a5-7bce9686726f` succeeded. An identical read-only library check inside each deployed container (five warmups, 40 full HTTP responses) measured **8.062 → 0.381 ms median, or 21.2×**, and p95 **10.430 → 0.815 ms**. The library SHA-256 remained identical. The first measured request regressed **24.51 → 41.61 ms** across these two runs; process startup, filesystem state and cache construction differ, so this is not evidence of a cold-request improvement. Production's measured gain is smaller than the local fixture result and also falls short of 100×.

The public HTTPS library page and `/healthz` both returned 200. An unauthenticated `/api/admin/pages` request still returned 401. No production credentials or authenticated sessions were created for this measurement. [Raw Railway after result](benchmarks/railway-after.json).
