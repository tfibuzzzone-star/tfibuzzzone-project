# TBZ task board

The single list of work. **Lead** owns this file. Every agent updates its own task row when it starts (◐) and when it finishes (☑, with evidence). Anyone (person or AI) can see from this table what is done, what is running now and what comes next.

Status: ☐ to do · ◐ in progress · ☑ done · ⛔ blocked (reason in Notes)

Last updated: 6 December 2026 (evening) by Agent 1 · Lead

## In progress

| ID | Task | Agent | Branch / PR | Acceptance check | Notes |
| --- | --- | --- | --- | --- | --- |
| — | Running: App developer B-013–B-015, B-017 speed + 44 px seats (branch `dev/b-013-speed`, plugin 0.7.17). | | | | |

## Real Hall View (top priority, approved 7 Dec 2026)

Specification: [platform/docs/REAL-HALL-VIEW.md](../platform/docs/REAL-HALL-VIEW.md).

| ID | Task | Agent | Acceptance check | Status |
| --- | --- | --- | --- | --- |
| RH-01 | Capture guide (EN + TE) for filming a hall, measurements, reference photos; sample-splat sourcing with licence | 2 Data researcher | `docs/CAPTURE-GUIDE.md`; a licensed sample splat converted to `.spz` ≤ 8 MB + coarse ≤ 1.5 MB | ◐ |
| RH-02 | Real Hall viewer: SPZ loading (worker, progressive coarse → full, still-frame first), manifest + alignment, trailer on measured screen | 4 App developer | Mobile 2DGS revision targets on the sample splat | ◐ staging ZIP and synthetic hall companion tested on fresh WordPress |
| RH-03 | Dark-room relighting + screen glow from the trailer (32 area lights, falloff, facing, occlusion), device tiers, lights-up toggle | 4 App developer | Section 3 checks | ◐ |
| RH-04 | Spatial audio: HRTF panners at screen, listener follows camera, room reverb, gesture start, full cleanup | 4 App developer | Section 4 + 7 audio check | ◐ |
| RH-05 | Seated ergonomics: eye = row floor + 1.12 m, lean ±0.15 m only, comfort readouts (look-up, turn, obstruction); gyroscope + drag with smoothing, clamps, iOS permission, reduced motion | 4 App developer | Calibrated seat poses, 400 ms glide, ±35° yaw / ±20° pitch | ◐ synthetic geometry checks added |
| RH-06 | QA harness for every Section 7 target (size, first frame, coarse/full times, fps, seat switch, audio gain via OfflineAudioContext, eye height, gyro simulation, dark-room colour test, memory) in CI | 5 QA tester | All checks automated; evidence file | ◐ |
| RH-07 | Verified accuracy badge (screen-angle comparison with reference photos, ±5 %) | 4 App developer + 5 QA | Badge shown only when 3 photos pass | ☐ needs first real capture |
| RH-08 | First real hall (pilot: Ravi Theatre, owner gets permission and films with the guide) | Owner + 2 Data researcher | Splat aligned, manifest committed, badge result | ☐ waits for owner |

## World-best brief (docs/GOAL.md)

One row per aspect of the owner's brief. Wave 1 runs now; later waves follow in order. Status ◐ means an agent is working on it. Evidence goes in `docs/evidence/`.

| ID | Aspect | Target (short) | Agent | Wave | Status |
| --- | --- | --- | --- | --- | --- |
| G-02 | UX flow | Home → film → show → seat → review ≤ 4 taps; sticky bar always shows seats, total, Continue; hold 2 seats < 40 s | 4 App developer | 1 | ◐ |
| G-01 | Visual polish | Mood colour per film, large artwork, depth; 9/10 "premium" | 4 App developer | 1 | ◐ |
| G-03 ☑ | Speed | LCP ≤ 2.0 s, INP ≤ 150 ms, CLS ≤ 0.05 (mid Android 4G); hold p95 ≤ 300 ms; skeletons, prefetch | 4 App developer (UI) + 5 QA (measure) | 1 | ◐ |
| G-13 | Support & recovery | Every error state offers a recovery action | 4 App developer | 1 | ◐ |
| G-19 | Onboarding | No account wall before seat map; guest flow end to end | 4 App developer | 1 | ◐ |
| G-07 ☑ | Search & discovery | "Telugu IMAX after 6 pm near Kadapa", Telugu script, spelling variants; 95 % top-3 | 3 Backend developer | 1 | ☑ PR #27: 141/141 top-3 |
| G-04 | Reliability at scale | 0 double bookings across 10k concurrent holds; graceful degradation; observability | 5 QA tester + 3 Backend | 1 | ◐ 0 double bookings at 10k×3 ✓; degradation fails (B-009–B-011) |
| G-11 | Real-time | Seat state updates ≤ 1 s across devices | 5 QA tester (measure) | 1 | ◐ live stream p95 0.17 s ✓; WordPress 5 s (B-016) |
| G-10 | Accessibility | WCAG 2.2 AA; seats ≥ 44×44 px or zoomable; screen-reader + keyboard seat map | 4 App developer + 5 QA | 2 | ☐ |
| G-12 | Immersive → **Real Hall View** (top priority, plan: `platform/docs/REAL-HALL-VIEW.md`) | Photo-real seat view; first view ≤ 1.5 s; ≤ 8 MB/hall; dark room + screen glow; spatial audio; seated eye level + gyroscope; verified badge within 5 % | RH tasks below | now | ◐ |
| G-16 | Localization | 100 % strings translated; Telugu typography tuned; reviewed by a Telugu reader | 4 App developer + owner review | 2 | ☐ |
| G-17 | Offline | Ticket + directions open in airplane mode (PWA); safe retries | 4 App developer + 7 DevOps | 2 | ☐ |
| G-15 | Content & commerce | Trailer + TFIBuzzZone review/rating on every film page | 2 Data researcher + 4 App developer | 2 | ☐ |
| G-14 | Social | Invite friends; group of 4 holds adjacent seats < 2 min; WhatsApp share | 3 Backend + 4 App developer | 3 | ☐ |
| G-05 | Fair access | Virtual waiting room, honest position (±10 %), random start, bot protection; no overload at 20× | 3 Backend + 5 QA | 3 | ☐ |
| G-06 | Personalization | "Best seats for me" learns distance/side/aisle; 60 % accepted unchanged after 3 bookings | 3 Backend + 4 App developer | 3 | ☐ |
| G-09 | Trust & privacy | No pre-ticked extras; privacy summary < 1 min; refund rules before paying | 8 Docs writer + 4 App developer | 3 | ☐ |
| G-18 | Loyalty & delight | Movie diary, first-day badges, celebratory confirmation; opt-in, never blocks booking | 4 App developer | 3 | ☐ |
| G-20 | Operations | Cinema console: layouts, shows, holds, checks; actor + timestamp on every change | 3 Backend + 4 App developer | 3 | ☐ |
| G-08 | Checkout | One-tap UPI; displayed total = charged total in 100 % of tests | 3 Backend | Payment phase (owner decides) | ☐ |

## Bugs

| ID | Severity | Bug | Agent | Acceptance check |
| --- | --- | --- | --- | --- |
| L-6 | low | `wordpress-handoff/TESTING.md` stale 3D note, subfolder contradiction, LiteSpeed cache note | 8 Docs writer | Doc updated |
| B-016 | medium | WordPress poll mode 5 s vs real-time 1 s goal (G-11) | 3 Backend + 4 App | ≤ 1 s or documented limit |
| B-019 | low | Seat map interactive has little margin on CI (1,392–1,534 ms vs 1,500 ms) | 4 App developer | ≤ 1,300 ms on CI |
| B-020 | low | API lacks `Access-Control-Expose-Headers: Retry-After` (cross-origin app waits 2 s default) | 3 Backend | Header exposed; test |
| B-004 | minor | Two React copies in `platform/package-lock.json` (`npm ls react` warns; build is fine) | 7 DevOps | `npm ls react` shows one version |
| B-005 | minor | Legacy script `platform/app/e2e/booking.e2e.cjs` superseded by `platform/e2e/booking.spec.ts` | 5 QA tester | Script removed, docs point to the spec |

## Next (in order)

| ID | Task | Agent | Acceptance check |
| --- | --- | --- | --- |
| T-036 | 3D view: gyro look-around on phones, measure fps on a real phone | 4 App developer | ≥ 30 fps on a mid-range Android |
| T-033 | Group booking link (friends join one hold) | 3 Backend + 4 App | Two browsers share one hold; no double booking test |
| T-034 | Release alerts and fair virtual queue | 3 Backend + 4 App | Queue test: 1,000 joiners admitted in order |
| T-035 | Show finder (time, price, seats together) | 4 App developer | Filter returns only matching shows |
| T-040 | Load test a big-release rush; zero double bookings | 5 QA tester | Report with requests/s, p95 latency, 0 duplicate seats |
| T-041 | Accessibility audit (WCAG 2.2 AA) | 5 QA tester | axe: 0 serious or critical issues on all screens |
| T-042 | Deployment files for a VPS (Docker Compose + Caddy) | 7 DevOps | `docker compose up` serves app and API with HTTPS on a test server |
| T-043 | Android/iOS builds (EAS) | 7 DevOps | Installable APK as a GitHub Release; needs owner's free Expo account |

## Waiting for the owner

| ID | Decision or action | Why |
| --- | --- | --- |
| O-004 | Install `TBZ-Booking-Preview-0.7.17.zip` on staging (Tools → TBZ Booking App must show it switched on) and report what you see (steps: `wordpress-handoff/TESTING.md` → "Install 0.7.14 on staging") | First real-server test of the new app |
| O-005 | Get permission to film one real hall (pilot: Ravi Theatre) for ~15 min with house lights on; film it with `docs/CAPTURE-GUIDE.md` | RH-08: first real Real Hall View |
| O-001 | Run Actions → "Archive downloads to Releases" once | Moves the 6 `downloads/*` branches (APKs, ZIP) into Releases |
| O-002 | Server for `book.tfibuzzzone.com` (find access to 189.31.40.55 or buy a small VPS) | Needed for T-042 deployment |
| O-003 | Payments, cinema partners, business model | Out of scope until the owner asks |

## Done

| ID | Task | Agent | Evidence |
| --- | --- | --- | --- |
| T-001 | World-best brief (`platform/docs/WORLD-BEST.md`) and design system (`platform/docs/DESIGN.md`) | 1 Lead | Files in `main` |
| T-002 | Shared seat-layout model and validation | 3 Backend | 9 unit tests pass |
| T-003 | API + PostgreSQL: theatres, movies, shows, holds, bookings, live SSE updates | 3 Backend | 7 integration tests pass: 200 simultaneous taps → exactly 1 winner |
| T-004 | Seed: 1,492 directory cinemas + 2 demo cinemas, 848 demo shows | 3 Backend | `npm run seed` ≈ 11 s |
| T-005 | Expo app: home, movie, cinemas, cinema, seat preview, show (live seat map, hold, confirm, ticket) | 4 App developer | `platform/app/e2e/booking.e2e.cjs` passes, no console errors |
| T-006 | Smart "Best seats for me" (view angle + centre) | 3 Backend | 4 unit tests pass |
| T-007 | Bug: tapping a theatre opened the government link instead of seats | 4 App developer | Ravi Theatre opens shows and seat map (browser test) |
| T-008 | Telugu and English with bundled fonts | 4 App developer | Telugu renders correctly at 390 px |
| T-009 | Main gate: every PR into `main` tested and auto-merged when green | 7 DevOps | PRs #3–#8 merged by the gate |
| T-010 | All side branches merged into `main` (conflicts resolved) | 1 Lead | Only `downloads/*` binaries remain (O-001) |
| T-020 | Agent operating model: 8 agent files, task board, CLAUDE.md, budget rule | 1 Lead | PR #9 merged by Main gate |
| T-021 | Runbook, debugging guide, tech stack, README "Start here" | 8 Docs writer | PR #11 merged; every command run on a fresh clone |
| B-018 | CI steady-load gate made stable: calibrated budget (×1–1.5), warm-up excluded, median of 3 runs, p50 rule; Lighthouse limits scaled by CPU score | 5 QA tester | PR #36; 7/7 green; injected 400 ms delay fails the gate |
| B-013–B-015, B-017 | Speed: LCP 6.5–7.8 s → ~0.95 s; seat map 10.6 s → 1.39 s; seat tap INP 528 → 40 ms; CLS 0; 44 px seats via zoom; 503 retry + SSE→poll fallback (0.7.17) | 4 App developer | PR #32, #34; `docs/evidence/2026-12-06-G-03-speed.md`; ZIP 0.7.17 `e3137729…` |
| B-009–B-012 | API resilience: one shared LISTEN feed, 3 s/5 s/2 s timeouts → 503 busy, no crash on dropped DB, brotli/gzip (show JSON 114 KB → 3.8 KB) | 3 Backend developer | PR #31; degrade test: hangs/crash → answers in ≤ 1.1 s; live update p95 61–89 ms; 0 double bookings |
| G-02/G-01/G-13/G-19 | Booking path ≤ 4 taps with review step, mood colours, skeletons, recovery on every error, guest end to end (0.7.16) | 4 App developer | PR #29; `docs/evidence/2026-12-06-G-02-booking-path.md` |
| G-07 | Smart search (Telugu, typos, filters; Node + WordPress) | 3 Backend developer | PR #27; 141/141 top-3 |
| QA wave 1 | Measurement harness: Lighthouse/INP, 10k rush, steady load, degrade, real-time; CI perf job | 5 QA tester | PR #28; `docs/evidence/` |
| T-032 | My bookings on device + QR ticket (plugin 0.7.13) | 4 App developer | PR #18; unit 38, E2E 10, a11y 10; ZIP 0.7.13 `71ee3df4…` |
| M-1–M-3, L-1–L-5 | Review fixes (server): rate limits, staging-only switch, locked upgrade, uninstall, 404s | 3 Backend developer | PR #21; 31 API checks; 20 parallel requests during upgrade → no 500 |
| M-4–M-7, L-7–L-9 | Review fixes (app): false "booked by someone else", 3D focus/sound/leaks, phone performance 25→45 fps (software GPU) | 4 App developer | PR #20; unit 39, E2E + a11y 22/22 |
| B-007 | 0.7.14 ZIP rebuilt with app fixes; CI fails if a release ZIP is stale | 7 DevOps | PR #22; ZIP 0.7.14 `3edb9499…a6b83`, reproducible |
| T-031 | Independent review of 0.7.12 + 3D view: approve for staging only; M-1, M-2 required before production | 6 Reviewer | PR #17, `docs/reviews/T-031-review-0.7.12-and-seatview.md`; ZIP rebuilt identical |
| B-001–B-003 | Accessibility: logo link name, seat `aria-checked`, seat number contrast (≥ 5.2:1) | 4 App developer | PR #13; `test:a11y` 8 pass |
| T-030 | 3D view from every seat: real geometry, heads in front, demo trailer (Telugu/English), compare seats, Esc/keyboard | 4 App developer | PR #14; seatview 19 unit + 3 E2E tests; screen fill front/middle/back 84°/50°/34° |
| T-050 | WordPress plugin 0.7.12: new app inside WordPress (`[tbz_booking_app]`, `/tbz-app/`), PHP `tbz/v2` API with row locks | 3 Backend developer | PR #15; ZIP SHA-256 `d07c964e…89518`; 28 API checks, 100 concurrent holds → 1 winner, 6 Playwright tests in WordPress, rollback to 0.7.11 tested |
| B-006 | 3D view tests timed out on CI; WordPress check connection reuse | 5 QA tester | PR #15 gate green; seatview 15/15 on simulated CI |
| T-022 | Test tooling: `test:unit` 13 ✓, `test:integration` 7 ✓, `test:e2e` 4 ✓, `test:a11y` 5 ✓ + 3 known bugs, `test:load` 500 rush holds → 0 double bookings; `npm run test:all`; E2E job in Main gate | 5 QA tester | PR #10 merged; CI load: 401 holds/s, p95 1.17 s |
