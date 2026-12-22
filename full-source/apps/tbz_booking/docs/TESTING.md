# Testing the TBZ platform

All platform tests live under `platform/` and use only free, open-source tools that `npm install` (or `npm ci`) installs:
Node's built-in test runner, Playwright Test 1.63.0, axe-core (`@axe-core/playwright`), Lighthouse 13 (`lighthouse`, `chrome-launcher`), undici and plain `fetch` for load.

## Test pyramid

| Level | Suite | Tool | Where | What it proves | Time |
| --- | --- | --- | --- | --- | --- |
| Unit | `test:unit` | `node --test` | `platform/shared/src/*.test.ts` | Seat-layout model and validation; "Best seats for me" scoring; saved-bookings serialisation; smart search parser and the G-07 corpus (`search.corpus.json`, ≥ 95 % top-3) | ~3 s |
| Integration | `test:integration` | `node --test` + PostgreSQL | `platform/api/test/*.test.ts` | Holds, confirms, expiry, release; 200 taps on one seat → exactly one winner; API responses (Ravi Theatre has a seat map) | ~5 s |
| End-to-end | `test:e2e` | Playwright Test | `platform/e2e/booking.spec.ts`, `booking-path.spec.ts`, `bookings.spec.ts` | In a real browser: home → movie → show → best 3 seats → hold → confirm → booking reference; cinema search → Ravi Theatre → seat map (bug T-007 regression); Telugu on a 390 px phone with no sideways scroll; no console errors on any page; My bookings saved on the device, QR ticket, reload and API-down ticket; booking path (G-02): ≤ 4 taps home → review, review step contents, sticky-bar total, skeletons, a recovery button for 409/410/429/503/403/offline/404 (faked with `page.route`), guest flow with no account wall | ~25 s |
| Accessibility | `test:a11y` | Playwright + axe-core | `platform/e2e/a11y.spec.ts` | WCAG 2.0/2.1 A + AA rules on home, movie, cinemas, cinema, show, review, My bookings and ticket pages; fails on any **serious** or **critical** violation | ~15 s |
| Load | `test:load` | `fetch` (Node 22) | `platform/load/rush.mjs` | 500 simultaneous hold requests on 12 overlapping seats of one show → zero double-booked seats in the database; prints requests/s and p95 latency | ~15 s |
| Speed (G-03) | `test:perf` | Lighthouse + Playwright | `platform/perf/run.mjs` | LCP, CLS, TBT (Lighthouse, Moto G Power, 4G) on home, film and show pages; seat map interactive and INP on the seat map; p75 of 5 runs vs GOAL budgets and `perf/baseline.json` | ~6 min |
| Real-time (G-11) | `test:realtime` | Playwright, two contexts | `platform/perf/realtime.spec.ts` | Device A holds a seat, device B's seat map shows it taken: p95 of 20 trials ≤ 1 s (SSE); WordPress poll mode measured against 5 s | ~3 min |
| Scale (G-04) | `test:load:rush10k`, `test:load:rush-ci` | undici | `platform/load/rush-10k.mjs` | 10,000 (CI: 2,000) simultaneous holds on one show × 3 waves; database audit after each wave → zero seats in two holds/bookings | ~35 s |
| Hold latency (G-03) | `test:load:steady` | undici | `platform/load/holds-steady.mjs` | 200 holds/s (each released) for 30 s across all shows: hold p50/p95/p99, p95 ≤ 300 ms | ~60 s |
| Degradation (G-04) | `test:load:degrade` | undici + pg | `platform/load/degrade.mjs` | Pool exhausted by live viewers, pool saturated by slow transactions, database refusing connections → 503 with a message within 5 s, no crash, recovery | ~2 min |

Most tests sit at the bottom (fast, many); the browser suites cover only the customer journeys that matter.

## Before you start

```bash
cd platform
npm install                 # installs every test tool
npm run db:up               # PostgreSQL 17 in Docker on 127.0.0.1:55432 (user tbz, password tbz-local-dev)
```

Playwright needs Chromium once per machine: `npx playwright install chromium` (on Linux CI: `npx playwright install --with-deps chromium`).
If a machine cannot download browsers, point the tests at an existing Chromium: `PW_CHROMIUM_PATH=/path/to/chrome npm run test:e2e`.

## Commands (run in `platform/`)

| Command | Runs |
| --- | --- |
| `npm test` | Unit + integration (what the `test` job in CI runs) |
| `npm run test:unit` | Unit tests only (no database needed) |
| `npm run test:integration` | API integration tests against database `tbz_test` |
| `npm run test:e2e` | Playwright E2E project |
| `npm run test:a11y` | Playwright accessibility project |
| `npm run test:browser` | Both Playwright projects with one server start (what CI runs) |
| `npm run test:load` | Rush load test |
| `npm run test:all` | Everything above, in order; stops at the first failing suite |
| `npm run test:report` | Opens the last Playwright HTML report |

The browser and load suites start their own servers, so they never touch your dev API (8787), dev web server (8081) or dev database (`tbz`):

| Suite | API port | Web port | Database |
| --- | --- | --- | --- |
| Integration | in-process | – | `tbz_test` |
| E2E + accessibility | 8797 (`E2E_API_PORT`) | 8798 (`E2E_WEB_PORT`) | `tbz_e2e` (created and seeded on each run) |
| Load | 8799 (`LOAD_API_PORT`) | – | `tbz_load` (created and seeded on each run) |

Playwright builds the web export into `platform/app/dist-e2e` pointed at the test API (`EXPO_PUBLIC_API_URL`).
Faster reruns: `E2E_SKIP_BUILD=1` serves the last build; `E2E_REUSE=1` reuses API and web servers that are already running on 8797/8798.

Load options: `LOAD_REQUESTS` (default 500), `LOAD_SEATS` (12), `LOAD_READS` (2000). To test an API that is already running, set both `LOAD_API_URL` and `LOAD_DATABASE_URL`.

## Measurement suites (GOAL targets G-03, G-04, G-11)

These measure the owner's targets in [docs/GOAL.md](GOAL.md); results go to `docs/evidence/` (one file per run, see the README there).

| Command | Measures | Pass rule |
| --- | --- | --- |
| `npm run test:perf` | Lighthouse 13 (`lighthouse` + `chrome-launcher`, Playwright's Chromium) with its default mobile settings: Moto G Power (412×823 @1.75×, 4× CPU slowdown) and mobile 4G (150 ms RTT, 1.6 Mbit/s down, simulated throttling) on `/`, `/movie/<id>`, `/show/<id>` → LCP, CLS, TBT, FCP. Then Playwright with the same device and applied throttling (CDP: 4× CPU, 562.5 ms latency, 1.47 Mbit/s): **seat map interactive** = navigation start → first free seat rendered (it is then tapped to prove it responds); **INP** = worst `PerformanceObserver('event')` interaction of three seat taps. p75 of `PERF_RUNS` (5) cold-cache runs. | Budgets (LCP ≤ 2000 ms, INP ≤ 150 ms, CLS ≤ 0.05, seat map ≤ 1500 ms) are always reported; they fail the run only with `PERF_ENFORCE_BUDGETS=1`. By default the run fails only on a **regression** beyond `platform/perf/baseline.json` (p75 more than 50 % + 50 ms worse, `PERF_TOLERANCE`; CLS +0.05). |
| `npm run test:realtime` | Two browser contexts on one show; A holds a seat (UI tap + Hold), time until B's seat map marks it taken, from A's hold response (`performance.timeOrigin + responseEnd`) to B's DOM change (`MutationObserver`, `Date.now()`); then A releases. 20 trials (`REALTIME_TRIALS`). Second test repeats with `window.TBZ_CONFIG = { live: 'poll', pollMs: 5000 }` (what the WordPress plugin ships). | SSE: hold and release p95 ≤ 1000 ms. Poll: p95 reported against 5 s, gated at 6 s (interval + refetch). |
| `npm run test:load:rush10k` | 10,000 simultaneous holds on the best 80 seats of one show (overlapping 1–4 seat blocks) × 3 waves; release between waves, confirm in the last. Database audit after every wave. Flags `--attempts= --waves= --seats=`. | Zero seats in two active holds, a hold and a booking, or two bookings; `show_seats` agrees with `holds`; every answer 201, 409 or 503 + message. |
| `npm run test:load:rush-ci` | Same with 2,000 attempts (CI). | Same. |
| `npm run test:load:steady` | Calibration (CPU + database micro-benchmark vs `load/steady-reference.json`), then open-loop 200 new holds/s (two distinct seats each, spread over all shows), each released at once (≈ 400 req/s): 5 s warm-up (excluded), then 3 repetitions × 10 s; latency from the scheduled start (no coordinated omission). Flags `--rps= --seconds= --reps= --warmup=`. | Every hold 201, every release 204; **median of the 3 repetitions' hold p95 ≤ 300 ms × runner factor** and median hold p50 ≤ 100 ms × factor (factor = calibration vs reference, 1–1.5; 1 on the reference machine). Raw p95 per repetition and overall are always reported against the 300 ms GOAL. `STEADY_ENFORCE=0` reports only. See "Stable perf gates (B-018)". |
| `npm run test:load:degrade` | Three faults on a fresh API: 25 live seat-map viewers (SSE) with the pool at 20; pool saturated by holds waiting on locked seats; database refusing connections (`ALLOW_CONNECTIONS false` + backends terminated). Probes `/health`, seat map, a hold (10 s client timeout). | Each probe answers within 5 s (`DEGRADE_GRACE_MS`) with 2xx/4xx or 503 + message, the API does not exit, and a hold succeeds again after the fault clears. `DEGRADE_STRICT=0` reports without failing. |
| `npm run test:realhall` | Real Hall View, every target in `platform/docs/REAL-HALL-VIEW.md` section 7 (RH-06; details below). | Sizes, audio, eye height, gyroscope, dark room and memory always gate; load and switch times gate on the target × CPU calibration factor (1–1.5); fps is reported (software proxy). Skips with "viewer not present" until the viewer merges. |

Ports and databases (separate from E2E 8797/8798 so suites can run side by side): speed and real-time API 8810 (`PERF_API_PORT`), web 8811 (`PERF_WEB_PORT`), database `tbz_perf`; steady 8821 / `tbz_steady`; rush 8822 / `tbz_rush`; degradation 8823 / `tbz_degrade`. The speed and real-time suites build the web export into `platform/app/dist-perf` and serve it like a production host (gzip, immutable cache headers, `perf/support/serve-static.mjs`); `PERF_SKIP_BUILD=1` reuses the last build. Lighthouse uses Playwright's Chromium; override with `PERF_CHROME_PATH`.

Results: `platform/perf/results/` (`perf-<time>.json`, `perf-latest.json`, `summary.md`, `lighthouse-<page>.html`, `realtime-sse.json`, `realtime-poll.json`) and `platform/load/results/` (`steady-*.json`, `rush-<n>-*.json`, `degrade-*.json`). All ignored by Git; CI uploads them as the `perf-reports` artifact.

**Why CI gates on the baseline, not the budgets:** GitHub's shared runners differ in CPU from run to run, and Lighthouse's TBT and the applied-throttling timings scale with host CPU. The absolute GOAL budgets are therefore measured on a reference machine and recorded in `docs/evidence/`; CI shows the same numbers in the job summary and fails only when a change makes a metric clearly worse than `perf/baseline.json`. Refresh the baseline after an intended change with `PERF_UPDATE_BASELINE=1 npm run test:perf` (on CI-like hardware, keep the worse of local and CI numbers) and commit it.

### Stable perf gates on shared runners (B-018)

**Problem.** The CI steady-load step failed at random (hold p95 723 ms, 411 ms, 325 ms; reruns of the same commit 190–260 ms; 5–11 ms on the reference container). The logs show the shape: p50 stays 3–4 ms on every CI run while p95/p99 jump, so the runner was *stalling now and then* (disk flush, noisy neighbour, work left over from the rush step on the same PostgreSQL), not running every request slower. One 30 s window with a single 2 s stall is enough to push p95 over 300 ms.

**Options weighed.**

| Option | Verdict |
| --- | --- |
| Remove the check, or raise the CI budget to e.g. 1,000 ms | Rejected: a 400 ms regression would pass. |
| Calibrate the runner first and scale the budget | **Used, capped.** A fixed CPU micro-benchmark (20,000 × SHA-256 of 1 KB, best of 5) and a database one (4 clients × 100 single-row commits into a scratch table, each a WAL flush, best of 3) are compared with `platform/load/steady-reference.json` (the reference container, `STEADY_WRITE_REFERENCE=1`). The slower ratio is the factor, clamped to 1–1.5 (`STEADY_MAX_SCALE`): a slower runner gets at most 450 ms, the reference machine exactly the 300 ms GOAL budget. The cap keeps a broken runner from hiding a regression. |
| 3 short repetitions, gate on the median p95 | **Used.** A transient stall spoils one 10 s repetition; the median ignores it. A real regression slows all three, so the median still fails. |
| Warm-up excluded | **Used.** 5 s at full rate before measuring (JIT, pool connections opening under load, plan cache). |
| Separate job / step order | **Used (order).** GitHub runs steps one after another, so Lighthouse and Playwright never run *at the same time* as the load test, but leftovers can: the steady step now runs before the rush (whose 6,000 writes the database would still be flushing/vacuuming), after `pkill` of any Chromium left by the speed and real-time steps, with a process snapshot and `vmstat` printed so the next flake shows its cause. A separate job was not needed (and would cost another runner and `npm ci`). |
| p50 line | **Added.** Stalls do not move the median; a slowdown of every request does. Median p50 ≤ 100 ms × factor catches a uniform regression even when the factor raises the p95 limit. |
| Report raw numbers vs GOAL every run | **Kept.** Every repetition's p50/p95/p99 and the pooled p95 vs 300 ms are printed and written to the job summary and `load/results/steady-*.json` (with calibration, checkpoints and a per-second p95 timeline). |

**Lighthouse / seat-map regression gate.** Same risk: TBT, INP and seat-map time scale with host CPU, and the gate compares against one machine's baseline. Lighthouse already measures the host (`benchmarkIndex`); the regression limits for timing metrics are now scaled by `baseline benchmarkIndex / current`, clamped to 1–1.5 (`PERF_MAX_SCALE`), and the factor is printed in the summary. It is already p75 of 5 runs. CLS is not scaled.

**Proving it still catches regressions.** `STEADY_INJECT_HOLD_DELAY_MS=400 npm run test:load:steady` (TEST ONLY) preloads `load/inject-delay.mjs` into the API process (`NODE_OPTIONS=--import`), which delays every `POST /v1/holds` by 400 ms without touching `platform/api`; the run must fail. In CI: run the Platform workflow by hand with input `inject_hold_delay_ms=400`.

**Raising socket limits for the 10k rush:** the client uses an undici `Agent` with up to 20,000 connections. Each in-flight request needs one file descriptor on the client and one on the API, so run `ulimit -n 65536` first if you see `EMFILE` or connect errors.

### Real Hall View (RH-06)

`npm run test:realhall` (`platform/perf/realhall/run.mjs`) measures the viewer from the outside: Playwright + CDP, an init script (`perf/realhall/probe.js`) that counts WebGL contexts, AudioContexts, PannerNodes and Workers and times the loading phases, and the viewer's test hooks. Own stack: API 8830 (`PERF_API_PORT`), web 8831 (`PERF_WEB_PORT`), database `tbz_realhall`, build `app/dist-realhall` (`PERF_WEB_DIR`).

| Check | How | Target |
| --- | --- | --- |
| Splat sizes | Every `halls/*/manifest.json` and `app/src/lib/halls.ts`: each `.spz/.splat/.ply` reference (coarse = key or name says coarse/preview/low), local `stat` or HTTP `HEAD` (GET fallback); stills `.webp` | Tier 0 ≤ 400 KB, Tier 1 ≤ 2 MB, Tier 2 ≤ 6 MB, still ≤ 60 KB |
| Load | Moto G Power viewport, CDP 20 Mbit/s down / 40 ms RTT, 4× CPU, cold context; timed from the tap on "View from seat" (`__rh.start()` before the click, so it includes input dispatch) | still shown ≤ 0.3 s, coarse drawn ≤ 1.5 s, full drawn ≤ 6 s (median of `REALHALL_RUNS`=3) |
| Lighthouse 4G | Same, 1.47 Mbit/s / 562.5 ms (`REALHALL_LH_RUNS`=1) | reported only |
| Seat switch | `setSeat()` to 5 seats in other rows; time until the camera is at rest at the new seat | ≤ 550 ms (median), including the 400 ms camera glide |
| Frame rate | `requestAnimationFrame` intervals over 10 s, full detail, trailer playing, 4× CPU | p50 and p10 fps reported; **SwiftShader software proxy, not a real phone** |
| Spatial audio | Live `PannerNode`s and `AudioListener` (captured by the probe) replayed in an `OfflineAudioContext` with a 1 kHz tone and white noise, facing the screen and after `look(90, 0)`; the turn is verified on the live listener (new forward ≈ old forward × up) | left ear ≥ 6 dB above right after turning right, on white noise (broadband, like trailer sound); the 1 kHz tone is reported (Chromium's HRTF gives only ≈ 6.6 dB at 1 kHz for an ideal source exactly 90° left). The live output (trailer sound with reverb) is also tapped with analysers and reported |
| Eye height | `setSeat()` to the middle seat of every row; camera Y vs manifest row floor + 1.12 m | ± 1 cm |
| Lean | `lean(dx, dz)` up to 3 m in six directions | ≤ 0.15 m per axis, and lean moves the camera |
| Gyroscope | Synthetic `deviceorientation` events; viewer frames counted until the camera moves; sweeps past every limit (extremes recorded on every frame); mouse drag with the gyro on, then the same and a +10° pose | moves within 1 frame; relative yaw ±35°, pitch ±20°; drag offset kept and gyro still active; off by default with `prefers-reduced-motion` |
| Dark room | Canvas screenshots, Rec. 709 luma outside the projected screen quad (else lower 45 %); lights down, up, down; red and white trailer frames, R/G on seat-back points of the 2 front rows vs the 2 rows in front of a back-row viewer | dark < 25 % of lights up; toggle restores; near seats redder than far (raw and red-vs-white) |
| Cleanup and memory | Close after the audio test; then 10 open/close cycles with sound on | no live WebGL context, every AudioContext closed |

**Test hook contract** (the App developer exposes it; the harness reads `window.__tbzTest.realHall`):

```ts
window.__tbzTest.realHall = {
  state(): { phase: 'still' | 'coarse' | 'detail' | 'full'; seat: string; frames: number;   // frames rendered since open
             camera: { x: number; y: number; z: number; yaw: number; pitch: number }; // hall metres, degrees (yaw + = right, pitch + = up)
             gyro: boolean; lightsUp: boolean; marks?: Record<string, number> },
  setSeat(key: string): void | Promise<void>,
  look(dYawDeg: number, dPitchDeg: number): void,  resetLook(): void,
  lean(dx: number, dz: number): void,                 // metres, asked offset (the viewer clamps)
  setGyro(on: boolean): void,  setLightsUp(up: boolean): void,
  setTrailerColor(rgb: [number, number, number] | null): void,  // solid trailer frame, 0–1; null = trailer again
  project(x: number, y: number, z: number): { x: number; y: number } | null,  // CSS px relative to the canvas
  seatPosition(key: string): { x: number; y: number; z: number },             // seat centre on its row floor
};
```

Test IDs: `realhall` (the view), `realhall-canvas`, `realhall-still` (the first-frame image), `realhall-close`, `realhall-sound`, `realhall-lights`, `realhall-gyro`; the entry is `realhall-open` or the existing `view-from-seat`. Manifest fields read: `rowFloor` (row → floor height m), `screenCorners`, `eyeHeight`, and the splat/still file references.

**Calibration (B-018 method):** load and switch times depend on the host CPU (SwiftShader draws on the CPU). A CPU micro-benchmark (20,000 × SHA-256 of 1 KB, best of 5) is compared with `perf/realhall/reference.json` (written with `REALHALL_WRITE_REFERENCE=1` on the reference container); the timing gates are target × factor, clamped to 1–1.5 (`REALHALL_MAX_SCALE`). The raw numbers are always reported against the plain targets. `REALHALL_ENFORCE_TIMING=0` reports timings without failing.

The mobile Playwright scenario measures a warmed Tier 0 at 390×844 with 150 ms latency, 1.6 Mbit/s downstream and 4× CDP CPU throttling. It checks the booking CTA, comparison, idle sorting, console errors and the under-500-ms/30-fps targets. Use `npm run test:e2e -- e2e/realhall.spec.ts --grep 'mobile Slow 4G'`. Record the renderer with any results. A software renderer cannot stand in for measured Android GPU performance.

Results: `perf/results/realhall-latest.json`, `realhall-summary.md` (also the CI job summary), `realhall-browser.json` and screenshots (`realhall-*.png`). Evidence: `docs/evidence/2026-12-07-RH-06-realhall-measure.md`.

## Smart search (G-07)

- Parser and ranking: `platform/shared/src/search.ts` (vocabulary `search-data.json`); Node route `GET /v1/search?q=`; WordPress route `tbz/v2/search` (`includes/platform-search.php`, a line-by-line port reading a byte-identical copy of the JSON).
- `node --test shared/src/search.corpus.test.ts` prints the top-3 accuracy and every miss (`CORPUS_REPORT=1` prints every query). Add a query to `search.corpus.json` with the film or cinema a customer means; the fixed test catalogue is `search.fixture.ts` (real directory, demo shows, now = 6 Dec 2026 11:30 IST).
- `node tests/integration/platform-v2/search-parity.mjs` proves the PHP port returns the same JSON for every corpus query and edge case (needs PHP with mbstring); `run.sh` runs it and `api-check.mjs` checks the live `tbz/v2/search` route.
- Browser: `platform/e2e/search.spec.ts` (type → chips → results → film, cinema, show; Telugu UI at 390 px; empty state; retry) and the `search` page in `a11y.spec.ts`.

## Running one test

```bash
node --test shared/src/smart.test.ts                         # one unit test file
node --test --test-name-pattern="exactly one wins" api/test/inventory.test.ts
npx playwright test e2e/booking.spec.ts                      # one spec file
npx playwright test -g "Telugu"                              # tests whose title matches
npx playwright test --project=a11y -g "show page" --headed   # watch it in a browser
npx playwright test --debug -g "book three"                  # step through with the inspector
```

## Booking-path timing (evidence for GOAL target 2)

`node e2e/support/measure-booking-path.mjs http://127.0.0.1:8798 --runs 5 --path card|hero --network 4g --cpu 4` (in `platform/`, with the E2E API and web export running, for example via `E2E_REUSE=1`) taps through home → film → show → Best seats → Continue and prints taps, time until two seats are held, CLS and home LCP per run plus medians. Record results in `docs/evidence/` (see `2026-12-06-G-02-booking-path.md`). Tests that fake HTTP errors with `page.route` must drop the browser's "Failed to load resource" console lines (see `allowFakedHttpErrors` in `booking-path.spec.ts`), because the fixture fails on console errors.

## Reports and screenshots

- Playwright HTML report: `platform/playwright-report/index.html` (`npm run test:report`).
- Failure screenshots, traces and per-test output (for example `ticket.png`, `mobile-te.png`): `platform/test-results/<test>/`. Open a trace with `npx playwright show-trace <trace.zip>`.
- Load results: printed, and saved as JSON in `platform/load/results/rush-<time>.json`.
- In CI, when the `e2e` job fails, the report and test results are uploaded as the `playwright-report` artifact on the workflow run.

These folders are ignored by Git.

## Known accessibility bugs

Real violations found by `a11y.spec.ts` are listed in `KNOWN_BUGS` at the top of the spec. The page checks skip only those rules on those pages, and each bug has its own `test.fixme` test. Check a fix with `A11Y_KNOWN=1 npx playwright test -g "B-00"`; when it passes, delete the entry and change `test.fixme` to `test`.

| Bug | Impact | Rule | Pages | Element |
| --- | --- | --- | --- | --- |
| B-001 | serious | `label-content-name-mismatch` | all | Header logo link `a[aria-label="TBZ Cinemas home"]`: visible text is not part of the accessible name |
| B-002 | critical | `aria-required-attr` | show | Every seat `div[role="checkbox"][data-testid="seat-…"]` lacks `aria-checked` |
| B-003 | serious | `color-contrast` | show | Seat numbers `#a3a7b4` on seat colour `#33405e`: 4.29:1, needs 4.5:1 |

## Adding a test

- **Unit:** add `name.test.ts` next to the code in `platform/shared/src/` using `node:test` and `node:assert/strict`. Local imports end in `.ts`; no enums or parameter properties (Node type stripping).
- **Integration:** add a `test(...)` to `platform/api/test/` (or a new `*.test.ts` there). Use `fresh(n)` to take untouched seats; tests run one at a time against `tbz_test`.
- **E2E:** add a test to `platform/e2e/*.spec.ts` and import `test`/`expect` from `./fixtures.ts` (it fails the test on any console error). Find elements by `testID` (`page.getByTestId('hold')`); ask the App developer to add a `testID` rather than using CSS classes.
- **Accessibility:** add the page to `open` in `a11y.spec.ts`; it gets a page check automatically.
- **Bug reports:** every reported bug gets a test that fails before the fix and passes after it (see `.claude/agents/qa-tester.md`).

## WordPress plugin suite (0.7.12+)

`bash tests/integration/platform-v2/run.sh` (from the repository root; Docker, Node 22, `npm ci` in `platform/`) installs the release ZIP `wordpress-handoff/releases/TBZ-Booking-Preview-0.7.18.zip` (or the ZIP given as the first argument) into a disposable WordPress + MariaDB. It upgrades from 0.7.11 and checks every `tbz/v2` route and 100 simultaneous holds on one seat (exactly 1 winner). It covers expiry, idempotent confirm, the app at `/tbz-app/` and the shortcode, and runs Playwright (`platform/e2e-wp/`: booking, 3D view under `/tbz-app/`, cinema → seat map, live polling, Telugu). It also checks plain permalinks and rollback. It takes about 90 s. `node tests/integration/platform-v2/layout-parity.mjs` compares the PHP layout port with `shared/src/layout.ts`. CI: Booking QA, job `wordpress-app`. The suite fails if the ZIP does not contain the current `wordpress-handoff/tbz-booking` source. Rebuild it with `npm run build:wp-plugin`. Before that, the `wordpress-app` job rebuilds the latest committed ZIP from the checkout and fails if its SHA-256 differs ("Stale release ZIP"), so a ZIP with an outdated `app/` or plugin source cannot merge (B-007); fix it with `cd platform && npm run build:wp-plugin` and commit the ZIP.

## Continuous integration

`.github/workflows/platform.yml` (called by the Main gate on every pull request) has three jobs, each with its own PostgreSQL 17 service:

- `test`: `npm ci`, `npm test` (unit + integration).
- `e2e`: `npm ci`, `npx playwright install --with-deps chromium`, seed check, `npm run test:browser` (builds the web export, starts API and web, runs E2E + accessibility), `npm run test:load`; uploads the Playwright report on failure.
- `perf` (about 8 min on the first run): `npm run test:perf` (speed; numbers in the job summary, fails only on a regression beyond `perf/baseline.json`), `npm run test:realtime`, `npm run test:realhall` (Real Hall View, RH-06; skips with "viewer not present" until the viewer is on the commit), `npm run test:load:steady` (calibrated, median of 3; before the rush, see B-018), `npm run test:load:rush-ci` (2,000 × 3 waves), `npm run test:load:degrade` (strict); always uploads the `perf-reports` artifact. The 10k rush runs locally (see "Measurement suites").

The older standalone script `platform/app/e2e/booking.e2e.cjs` is superseded by `platform/e2e/booking.spec.ts`.
