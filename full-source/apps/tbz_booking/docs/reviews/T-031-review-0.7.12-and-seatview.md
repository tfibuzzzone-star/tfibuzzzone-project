# T-031 Independent review: WordPress plugin 0.7.12 (PR #15) and 3D seat view (PR #14)

| | |
| --- | --- |
| Reviewer | Agent 6 · Reviewer / approver (Claude Code subagent, session `session_01JCedvVemHBR7mrTVCqvCAC`) |
| Implementers | 3 Backend developer (T-050, PR #15), 4 App developer (T-030, PR #14), 5 QA tester (B-006) |
| Revision reviewed | `origin/main` at `c3db4cd` (includes merges `2ba23ce` PR #14 and `aba5ddd` PR #15) |
| Artifact reviewed | `wordpress-handoff/releases/TBZ-Booking-Preview-0.7.12.zip`, SHA-256 `d07c964ea35be4e78fd222e3ed583e36aedc61b0e3aec91e204556d9cbe89518` |
| Date | 6 December 2026 |
| Environment | Linux cloud container, 4 vCPU, no GPU (SwiftShader), Node 22.23, Docker 29.9, Chromium for Playwright 1.63.0 |

## Decision

**Approve for staging** (Hostinger staging, demo inventory, no payment). No critical or high findings.

The approval covers 0.7.12 as a demo on staging only. Before 0.7.12 (or a successor) is installed on the production site or exposed to real inventory, findings **M-1 (rate limiting)** and **M-2 (enabled by default on every environment)** must be fixed. The 3D view findings M-4 to M-7 should be fixed before T-036 measures fps on a real phone. M-4 (focus) and M-7 (false "someone else" notice after a hold) were reproduced in a browser; the rest are from reading the code.

Production and live sales: the `tbz/v2` API and `/tbz-app/` contain no payment code and only fictional films, shows and illustrative layouts, every response carries `X-TBZ-Demo`, and the app shows the demo banner. Razorpay Test Mode and the staging-gated features from 0.7.11 are unchanged. Live sales stay disabled. However, see M-2: the demo app itself is switched on wherever the plugin is activated, including a production site.

## Findings

Severity: critical (blocks staging), high (blocks merge to a shared environment), medium (fix before production or real inventory), low (fix when convenient).

### WordPress plugin 0.7.12

**M-1 · medium · No rate limiting on the public hold API**
`wordpress-handoff/tbz-booking/includes/platform-api.php:956-982` (routes, `permission_callback` `__return_true`), `:1073-1088` (`r_hold`), `:607-672` (`hold_seats`).
Why: anyone can hold 10 seats per request with no per-client limit, and repeat. Holding every seat of all ~990 demo shows takes roughly 30,000 requests per 7 minutes from one machine, which empties the demo for every visitor, and each request boots WordPress, so it is also a cheap way to load the host. WordPress core also answers CORS preflights for any origin, so a third-party page can make its visitors' browsers create holds (no cookies or identity are involved, so this is not a CSRF issue today, but it multiplies the sources).
Fix: per-IP token bucket in a transient or object cache (for example 20 holds per 10 minutes and at most 20 active held seats per IP per show), `429` with `Retry-After`; optionally restrict `Access-Control-Allow-Origin` for `tbz/v2` to the site's own origin. Add an API check that the 21st hold from one IP gets 429.
Owner: 3 Backend developer (test: 5 QA tester).

**M-2 · medium · The demo app and its public write API are on by default on every environment, including production**
`platform-api.php:85-87` (`tbz_v2_enabled` defaults to `'1'`), `tbz-booking.php:31-39`.
Why: the other 0.7.x features check `wp_get_environment_type() === 'staging'` (`demo-inventory.php:73`, `mobile-staging.php:13-35`). 0.7.12 publishes `/tbz-app/`, `/?tbz_app=/` and `POST /wp-json/tbz/v2/holds` as soon as the plugin is active. If the ZIP is uploaded to the production WordPress site by mistake, a public demo booking site appears there with no review (RULES.md 2 and 7).
Fix: default `tbz_v2_enabled` to on only when `wp_get_environment_type()` is `staging`, `development` or `local`; on `production` start switched off and require the administrator's **Switch the app on** button (with a sentence saying it is a demo). Add the case to `tests/integration/platform-v2/run.sh`.
Owner: 3 Backend developer.

**M-3 · medium · Schema install runs on a front-end request without a lock, and an exception there is a fatal error**
`platform-api.php:104-108` (`maybe_upgrade` on `init`), `:111-237` (`install`), `:321-324` (`DELETE` then plain `INSERT` of 1,494 theatres and 1,741 screens).
Why: a ZIP upgrade does not run the activation hook, so the first visitors after the upgrade all run `install()` at the same time. Two concurrent runs both `DELETE` and then `INSERT` the directory; the second `INSERT` hits a duplicate primary key, `q()` throws `RuntimeException`, and nothing catches it in `init`, so that visitor gets a PHP fatal error (HTTP 500 on any page, not only the app). Between `DELETE` and `INSERT` the cinema directory is empty. If the InnoDB check fails, the schema option is never set, so `dbDelta` and the engine check run on every page load of the whole site. The automated suite upgrades with one request, so it does not see the race.
Fix: take a lock (`GET_LOCK('tbz_v2_install', 0)` or an `add_option` lock with expiry) and skip if it is held; catch `Throwable` in `maybe_upgrade` and log it; import with `INSERT ... ON DUPLICATE KEY UPDATE` (or inside one transaction) instead of `DELETE` + `INSERT`; after a failed engine check, retry at most once per hour. Add a test that fires 20 parallel requests straight after the upgrade and expects no 500.
Owner: 3 Backend developer.

**L-1 · low · Prepared fragments are passed through `prepare()` again**
`platform-api.php:793-811` (`list_theatres`).
Why: `$where` fragments are prepared, joined, then embedded in a second `$wpdb->prepare()`. I checked it: all user input (`state`, `district`, `q`) goes through `%s` and `esc_like`, and WordPress's placeholder escaping keeps a literal `%s` typed by a user from being re-interpreted, so there is no SQL injection today. The pattern is fragile, and the `COUNT(*)` at line 805 runs the joined string without its own `prepare()`. Every other query in `platform-api.php` and `platform-app.php` uses `prepare()` with placeholders or has only constant table names.
Fix: collect the conditions and their values in one array and call `prepare()` once.
Owner: 3 Backend developer.

**L-2 · low · No uninstall cleanup; uploads copies accumulate**
No `uninstall.php`; `platform-app.php:151-180` (`ensure_copy`).
Why: deleting the plugin leaves 7 `wp_tbz_v2_*` tables, the `tbz_v2_*` options and every `wp-content/uploads/tbz-app/<version>-*` copy (about 5 MB each, one per version and base path). A failed copy leaves a `.tmpNNNN` folder behind. Keeping data on deactivation is right (rollback depends on it), but delete should clean up.
Fix: add `uninstall.php` that drops the tables, deletes the options and removes `uploads/tbz-app/`; remove the `.tmp` folder when `ensure_copy` fails and delete copies of other versions after a successful copy.
Owner: 3 Backend developer.

**L-3 · low · Deactivation leaves the `/tbz-app/` rewrite rule**
`tbz-booking.php:34`, `platform-api.php:248-251`.
Why: `deactivate()` clears the cron events but does not flush rewrite rules, so `/tbz-app/...` still maps to `index.php?tbz_app=...` until permalinks are saved again (the site shows the home page there). The fallback in `platform-app.php:112-119` already copes with missing rules after reactivation, so impact is cosmetic.
Fix: in the deactivation hook, `flush_rewrite_rules()` after removing the rule, and delete `tbz_v2_rewrite_version` so the next activation flushes again.
Owner: 3 Backend developer.

**L-4 · low · Base-path rewrite replaces every `/tbz-app` in the bundles**
`platform-app.php:165-166`.
Why: for sub-folder installs and plain permalinks, `str_replace('/tbz-app', $base, ...)` runs over all `.js`, `.html`, `.json` and `.css` files. It works for the current bundle (verified by the plain-permalink Playwright run), but any future string containing `/tbz-app` (a help text, an API path, an analytics key) would be silently rewritten.
Fix: have the build use a unique placeholder base path (for example `/__tbz_base__`) that the plugin replaces, or replace only quoted `"/tbz-app/` occurrences.
Owner: 3 Backend developer with 7 DevOps (build script).

**L-5 · low · `GET /shows/{id}/seats` returns 200 for an unknown show**
`platform-api.php:1064-1067`.
Why: inconsistent with `GET /shows/{id}` (404). A client polling a deleted show sees an empty seat map instead of an error.
Fix: return `not_found('show', ...)`.
Owner: 3 Backend developer.

**L-6 · low · Install guide is out of date for 0.7.12**
`wordpress-handoff/TESTING.md`, section "Install 0.7.12 on staging": "Known limits" says "The 3D seat view arrives with the next rebuild of this ZIP", but the reviewed ZIP already contains the lazy `viewer-*.js` chunk and the WordPress Playwright run exercises the 3D view under `/tbz-app/`. "Requirements" says WordPress must be at the domain root, while "Known limits" says a sub-folder works with pretty permalinks. Also note that full-page caches such as LiteSpeed Cache (common on Hostinger) can cache REST responses and need `/wp-json/tbz/v2/` excluded.
Fix: update both sentences and the cache note.
Owner: 8 Docs writer.

### 3D seat view (PR #14)

**M-4 · medium · Focus jumps back to the Close button while the 3D view is open**
`platform/app/src/components/SeatView.web.tsx:67-84` (effect depends on `onClose` and focuses the Close button 50 ms after every run), `platform/app/app/show/[id].tsx:198` (`onClose={() => setViewOpen(false)}` is a new function on every render), `show/[id].tsx:67` (the page re-renders every second while a hold is active) and the seat refresh every 5–6 s.
Why: every parent re-render re-runs the effect, re-registers the `keydown` listener and moves keyboard focus to Close. A keyboard or screen-reader user who has moved to a seat chip or the Compare button loses their place every second during a hold (WCAG 2.2 2.4.3 Focus Order, 3.2.1 On Focus). Reproduced on the 0.7.12 ZIP in WordPress (polling mode): focus moved from Compare to Close within 8 s without a hold and within about 1 s with a hold. In SSE mode (Node API) it happens whenever seats change.
Fix: keep `onClose` in a ref and run the focus effect once on mount; wrap `onClose` in `useCallback` in the show page. Add an E2E assertion that focus stays on a chip for 3 s with an active hold.
Owner: 4 App developer (test: 5 QA tester).

**M-5 · medium · Sound can keep playing after it is switched off or the view is closed**
`platform/seatview/src/viewer.ts:151-189`, `:302`.
Why: `audio` is assigned only after `await actx.resume()`. If the customer taps Sound off, or closes the view, during that await, `setSound(false)` sees `audio === null` and returns, and the oscillators keep playing with no way to stop them except reloading the page. Two quick taps on Sound create two `AudioContext`s. The context is also created inside a React effect, after the tap, so iOS Safari may leave it suspended (no sound on iPhone).
Fix: assign `audio` before the `await`, check a `disposed` flag after it and close the context if set; create or resume the `AudioContext` synchronously in the button's `onPress`.
Owner: 4 App developer.

**M-6 · medium · Avoidable GPU and CPU cost on low-end phones**
`viewer.ts:204-212`, `:247`, `:267` (`gl.readPixels` once a second for every view, "used by tests and stats only" but always on); `viewer.ts:232-236` and `trailer.ts:134-139`, `:161-251` (a 1024 px trailer canvas with several gradients and `shadowBlur` text redrawn and re-uploaded as a texture 30 times a second); `viewer.ts:47-50` (MSAA, device pixel ratio up to 2, `powerPreference: 'high-performance'`).
Why: `readPixels` forces the CPU to wait for the GPU, which causes a visible stall on mobile GPUs; canvas `shadowBlur` is CPU-heavy; a 1024 × 428 texture upload at 30 fps is significant memory bandwidth on a mid-range Android. Measured here without a GPU: 16 / 11 / 8 fps for front / middle / back at 1280 px (SwiftShader, not representative of a phone). No real-phone measurement exists yet (T-036 is open).
Fix: sample pixels only when a test flag is set (for example `window.__tbzStats`); draw the trailer at 512 px and 15–20 fps, cache the static gradients, drop `shadowBlur` on small screens; start at pixel ratio 1–1.5 and adapt to measured fps; use `powerPreference: 'default'`. Measure on a real mid-range Android in T-036.
Owner: 4 App developer (measurement: 5 QA tester).

**M-7 · medium · After a successful hold the customer's own seats are reported as "just booked by someone else" and the 3D view button disappears**
`platform/app/app/show/[id].tsx:37-47` (`applySeats` reads `hold` from its closure) and `:55-64` (the live-update listener), `:178` (`view-from-seat` shows only while `selected.size > 0`).
Why: the hold itself triggers a seat event. The refresh it starts can run with the `applySeats` created before `setHold` re-rendered, where `hold` is still `null`. The customer's own held seats then read as not free, are removed from `selected`, and the notice says "L12, L13: just booked by someone else." while the hold countdown and Confirm are on screen. The customer is told their seats were lost when they were not, and the **View from seat** button vanishes for the rest of the hold. Reproduced on the E2E build (SSE mode) with the reviewer scratch check: notice `L12, L13: just booked by someone else.`, Confirm visible, `view-from-seat` gone. This code predates PR #14 (commit `154700c`) but now hides the new 3D view. No test covers it because `booking.spec.ts` confirms straight after holding.
Fix: keep `hold` in a ref read by `applySeats`, and never treat seats in `hold.seats` as lost; keep the selection during a hold. Add an E2E check: after Hold, wait for a seat event, expect no "someone else" notice and `view-from-seat` still visible.
Owner: 4 App developer (test: 5 QA tester).

**L-7 · low · WebGL context is not released on close**
`viewer.ts:307` (`renderer.dispose()` without `renderer.forceContextLoss()`), `viewer.ts:142` (the `dblclick` listener is not removed).
Why: the canvas is unmounted on close, but the context is only freed when garbage collected. Opening and closing the view repeatedly on iOS Safari can hit the active WebGL context limit ("Too many active WebGL contexts") and lose the newest view.
Fix: call `renderer.forceContextLoss()` after `dispose()`; keep a reference to the `dblclick` handler and remove it.
Owner: 4 App developer.

**L-8 · low · Sound switch name**
`SeatView.web.tsx:115-119`.
Why: the switch has no `aria-label`, so its accessible name is the emoji plus "Sound on"/"Sound off", and the state is announced twice (name and `aria-checked`).
Fix: `aria-label={t('sound')}` with a fixed name and let `aria-checked` carry the state; hide the emoji from assistive technology.
Owner: 4 App developer.

**L-9 · low · Video error path drops the element without cleanup**
`viewer.ts:87`.
Why: on a video `error`, `video` is set to `null`, so `dispose()` cannot pause it or clear its `src`. Dormant today because neither API returns a `trailer_url`, but it will matter when real trailers arrive.
Fix: keep the element, clear `src` and call `load()` in the error handler.
Owner: 4 App developer.

### Checked and found correct

- **SQL**: every query with request data uses `$wpdb->prepare()` with `%s`/`%d`; `IN (...)` lists are built from placeholders (`in_list`); table names are constants. Route IDs are restricted by regex (`[A-Za-z0-9_.-]`), `r_hold` validates types, lengths and extra keys. No injection found.
- **Path traversal**: `serve()` rejects `.`/`..` segments, backslashes and NUL, then requires `realpath()` inside the app folder; `index.html` is never served raw. The suite's traversal probes (`%2e%2e`, `..%2f`, query mode) never return `wp-config.php`.
- **Capabilities and nonces**: Tools page and `admin_post_tbz_v2_admin` check `manage_options` and `check_admin_referer('tbz_v2_admin')`; dismiss link is nonced. Public REST routes are intentionally unauthenticated and carry no cookies-based identity.
- **Output escaping**: shortcode uses `esc_url`, `esc_attr`, `esc_html`; `height` is regex-validated; `route` cannot change the scheme or host. `window.TBZ_CONFIG` and the query-mode `history.replaceState` path are `wp_json_encode`d with `JSON_HEX_TAG|AMP|APOS|QUOT`, so `</script>` cannot break out. Admin notices escape everything.
- **Information leaks**: unexpected errors return a generic 503 and go to `error_log`; database errors are never sent to the client. Hold tokens are 256-bit, stored only as SHA-256 and compared with `hash_equals`; a wrong token gives the same 404 as a missing hold. No route returns `hold_id`s of other customers.
- **Seat locking**: hold and confirm run in one InnoDB transaction with `SELECT ... FOR UPDATE` on the primary key `(show_id, seat_key)` in key order (InnoDB scans the `IN` list in index order, so lock order is consistent); all-or-nothing on conflict; deadlocks and lock wait timeouts retry the whole transaction up to 5 times, then 503. Locking reads see the latest committed rows under MariaDB's default REPEATABLE READ (and READ COMMITTED). Confirm locks the hold row first, re-checks state and expiry, re-checks every seat belongs to this hold, and is idempotent (the `UNIQUE (hold_id)` on bookings backs this). Expired holds read as free without the sweep. The sweep and confirm take locks in opposite order (seats→holds vs holds→seats), but a deadlock there only rolls back and retries the confirm.
- **Activation and upgrade**: `dbDelta` with one charset, InnoDB check, cron events scheduled on install and cleared on deactivation, rewrite rules refreshed once per version after a ZIP upgrade, plain-permalink fallback, rollback to 0.7.11 and forward again keep bookings (automated).
- **Compatibility**: no PHP 8-only syntax or functions in the new files (`??`, `intdiv`, `random_bytes`, `hash_equals` are fine on 7.4); lint clean on PHP 8.3 in the suite. PHP 7.4 and Nginx were not run (see below).
- **Caching**: `index.html` and every API response that can change send `no-store`/`nocache_headers()`; hashed bundles and assets are `immutable` for a year; `regions` and `layouts` are `public, max-age=300` and deterministic.
- **ZIP**: reproducible build, 89 files, no source maps, no `.php` outside the plugin's own files, no secrets.
- **3D geometry**: eye position, row floor and screen size come straight from `layout.ts` rows (`distance`, `eyeHeight`, `screen`); `seatFacts().fill` is shared `viewAngle` and `screenFillAngle` matches it (unit tested); heads in front are projected onto the screen plane using the same row data. Every geometry, material, instanced mesh and texture is disposed on close; the canvas is unmounted when the view closes; three.js is a lazy chunk. Esc closes, arrows look around, `prefers-reduced-motion` skips the fly-in, the canvas has a descriptive `aria-label`, React Native Web's `Modal` traps focus. No console errors in the E2E runs.

## What I ran

| Check | Result |
| --- | --- |
| `cd platform && npm ci && npm run build:wp-plugin` | **SHA-256 identical**: `d07c964ea35be4e78fd222e3ed583e36aedc61b0e3aec91e204556d9cbe89518`, 89 files (58 in `app/`), 5,057,476 bytes |
| `bash tests/integration/platform-v2/run.sh` (WordPress 6 + PHP 8.3 + MariaDB 10.11, upgrade from 0.7.11) | **Passed**: 28 `tbz/v2` checks (incl. 100 simultaneous holds on one seat → 1 × 201, 99 × 409; 40 overlapping group holds → no shared seat; expiry, idempotent confirm, SHA-256-only tokens), 7 app-serving checks (traversal, MIME, cache, 304), 6/6 Playwright in WordPress (incl. 3D view under `/tbz-app/`), plain permalinks 2 checks + 1 Playwright, rollback to 0.7.11 and forward |
| `node tests/integration/platform-v2/layout-parity.mjs` | **Passed**: 1,451 capacities identical (PHP vs TypeScript) |
| `cd platform && npm run test:all` (Postgres 17 `infra-db-1` on 55432) | **Passed**: unit 13 + 19 (shared + seatview), integration 7, Playwright 15/15 (booking 4, seat view 3, a11y 8 incl. B-001..B-003 fixed), load: 500 rush holds 826 req/s, p95 557 ms, **0 double-booked seats**. Seat view fps (SwiftShader, no GPU): 1280 px 16/11/8, 390 px 53/31/25 (front/middle/back); screen fill 84°/51°/34° |
| Reviewer scratch check (not committed): Playwright against the E2E build (SSE), open the 3D view, focus the Compare chip, wait 8 s | Without a hold and with no seat changes, focus stayed on Compare (no parent re-render in SSE mode). With a hold: could not open the view, because of M-7 |
| Same check against the 0.7.12 ZIP in disposable WordPress (`KEEP=1 SKIP_BROWSER=1 run.sh`, then `/?tbz_app=/`, polling mode) | **M-4 reproduced**: without a hold, focus moved from Compare to Close within 8 s (the 5 s poll re-renders the page); with a hold, focus was back on Close before it could be read (1 s countdown). M-7 did not occur in polling mode (no notice, hold kept) |
| Code reading | All files listed in the task brief, plus `show/[id].tsx`, `smart.ts`, `trailer.ts`, `e2e/seatview.spec.ts` |

## What was not tested

- PHP 7.4 and 8.0–8.2 (only PHP 8.3 ran); MySQL 8 (only MariaDB 10.11); Nginx and LiteSpeed (only Apache); WordPress installed in a sub-folder (code path read, not run); multisite.
- Hostinger staging itself (owner test O-004 still pending) and page-cache plugins.
- Concurrent first requests straight after a ZIP upgrade (M-3 is from reading the code).
- Abuse/rate tests against the public API (M-1 is from reading the code).
- The 3D view on a real phone or any real GPU: fps above are SwiftShader in a 4-vCPU container. Memory over repeated open/close was not profiled. iOS Safari audio (M-5) not tested on a device.
- Screen readers (NVDA, VoiceOver, TalkBack) on the 3D view.
- Real trailer video (`trailer_url` is always `null` today).
