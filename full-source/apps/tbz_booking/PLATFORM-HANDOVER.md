# TBZ Platform · Handover

**Read this first.** This is the living handover for the new TBZ booking platform. Every session updates it at each milestone and pushes it, so another account can resume from the exact point where work stopped. If a session ends unexpectedly, start from [Next action](#next-action).

- Repository: `tfibuzzzone-star/tbz_booking`
- Branch: work on a short-lived branch and open a pull request into `main` (the Main gate merges it when tests pass). Platform work so far: `development/tbz-platform`.
- Newest earlier work found: plugin 0.7.11 and Android 0.4.0 on `development/native-operator-checkout` (being merged into `main`).
- Last updated: 6 December 2026, by a Claude Code session working for the owner

## Prompt for the next session

> Continue the TBZ booking platform in the private GitHub repository `tfibuzzzone-star/tbz_booking`, starting from `main`. Read `PLATFORM-HANDOVER.md` first, then `AGENTS.md` and `RULES.md`. Start at the section "Next action". Keep this handover updated at every milestone, commit and push after each one, and before stopping. Payments and cinema partnerships are out of scope until the owner asks for them. Never put secrets in Git or chat.

## The owner's goal

**Current brief (6 Dec 2026): [docs/GOAL.md](docs/GOAL.md)** — 20 aspects, each with a measurable target; it supersedes the summary below where they differ.

Build, from scratch and without partners or payments for now, a cinema-booking **website and apps for every platform** (web, iPhone, Android, Windows and Mac) for Andhra Pradesh and Telangana. The owner wants it to be the best booking experience in the world:

- Take the strongest attributes of the world's best apps in **every** aspect (visual UI, UX flow, speed, reliability, personalization, search, checkout, trust, accessibility, real-time updates, immersive experience, support, social, content, localization, offline, loyalty) and make each about ten times better, with measurable targets.
- Visitors should be "shocked and awed" by the experience and the smart options.
- A **near-exact view from every seat** (3D, with the trailer playing on the screen), so a customer knows exactly what they will see in the hall.
- Smart options: best seats for me, seats together, kids/elderly/accessible seats, group booking with friends, release alerts and fair queue, rush and price insight, show finder, TFIBuzzZone reviews and trailers on the booking page.
- No failures: never sell a seat twice, never crash on a big release day, never lose a booking, ticket works offline.
- Telugu and English throughout.

Owner decisions so far:

1. Build a **new modern booking platform** (option A). The WordPress.com site tfibuzzzone.com stays for news and reviews and links to the platform. Planned address: `book.tfibuzzzone.com` (free subdomain).
2. **Payments, business model and cinema partners come later.** Use fictional cinemas, fictional shows and the existing public theatre directory until then.
3. **Infrastructure first**: platform ready, apps ready, website ready.
4. Keep this handover updated so another account can continue without rebuilding.
5. **Everything goes to `main` through a pull request; the Main gate workflow merges it automatically when tests pass.** No work may stay only in a side branch. See `AGENTS.md`, "Branch and merge rule".

## Known facts and blockers

- Branches `downloads/*` (Android APKs 0.1.0–0.4.0, plugin ZIP 0.5.0) are the only content not in `main`: large binaries, waiting for the owner's decision (GitHub Releases recommended).


| Item | Status |
|---|---|
| tfibuzzzone.com | WordPress.com **Premium** plan. Hosts news and reviews only. It cannot run the new platform. An unpublished booking draft (page 9082) exists there; leave it untouched. |
| staging.tfibuzzzone.com | DNS A record → `189.31.40.55`. Per the 0.7.x handoff, it is a server with Caddy (HTTP Basic Auth) and a WordPress container running the TBZ plugin, with draft page 6. **The owner cannot currently find this server in their Hostinger account.** Deployment waits until the owner finds its access or buys a small VPS (about ₹600–800/month). Building does not need it. |
| Bug reported by owner | Tapping a theatre in the directory shows the government directory record with a link to the Central Bureau of Communication instead of seats (`wordpress-handoff/tbz-booking/assets/booking.js`, `venueDetails`). Cause: no theatre has a seat map yet. Fix in the new platform: every theatre opens a seat map (illustrative until a verified chart exists), with sources moved behind a small "Sources" control. |
| App stores | Later: Apple Developer about $99/year, Google Play $25 once. |
| Earlier branch `qa/staging-rehearsal-2026-12-05` | Tested the old 0.1.0 root demo only. Superseded by 0.7.x; do not merge. |

## What is reused from earlier work

- Seat hold and no-double-booking rules (plugin 0.7.x and root demo): port to the new API.
- Theatre directory (1,492 provisional listings, `wordpress-handoff/data/`): import into the new database.
- Seat-layout model, CSV template and validators (`catalogue/`, `wordpress-handoff/data/operator-intake/`).
- Auditorium measurements model (screen size, seat distance, eye height): drives the new 3D seat view.
- Expo app in `mobile/` (Android 0.3.0): reference for the new cross-platform app.
- Razorpay test mode, refunds and box-office logic: reference for the later payment phase.

## Architecture (decided 6 December 2026)

One TypeScript codebase in `platform/`:

| Part | Technology | Purpose |
|---|---|---|
| `platform/api` | Node 22, Fastify, PostgreSQL | Movies, cinemas, screens, layouts, shows, seat holds and bookings. Seat changes run in database transactions with row locks so a seat can never be sold twice. Idempotency keys on every write. |
| `platform/app` | Expo + Expo Router (React Native, react-native-web) | One app for iPhone, Android and the website. Windows and Mac use the installable web app (PWA) first; native desktop wrappers later if needed. |
| `platform/shared` | TypeScript | Shared types, seat-layout model and validation, price display, Telugu/English text. |
| `platform/seatview` | three.js (WebGL) | 3D auditorium built from measurements: correct screen size, distance, angle, rake and heads in front, with a trailer on the screen. Later: real hall scans (LiDAR/photogrammetry) and verified photos per screen. |
| `platform/infra` | Docker Compose, Caddy | API, database and web on one VPS. HTTPS via Caddy. GitHub Actions for tests and, later, deployment. |

## Plan and status

Legend: ☐ not started · ◐ in progress · ☑ done (with evidence)

**Phase 0 · Foundation**
- ☑ Handover file created (this file).
- ☑ World-best brief: `platform/docs/WORLD-BEST.md` (20 aspects, leader, attribute, TBZ 10x version, measurable target). Leaders are by reputation; deeper sourced research per aspect is still open.
- ☑ Design system v0.1: `platform/docs/DESIGN.md`, tokens in `platform/shared/src/theme.ts`.

**Phase 1 · Platform skeleton**
- ☑ `platform/` npm workspace (`shared`, `api`, `app`). TypeScript runs directly on Node 22 (type stripping, no build step). CI: `.github/workflows/platform.yml` (Postgres service + `npm test`), green on 6 Dec (run 47604674135).
- ☑ API (`platform/api`, Fastify 5 + PostgreSQL 17): schema in `src/schema.sql`; routes `/health`, `/v1/regions`, `/v1/theatres`, `/v1/theatres/:id`, `/v1/layouts/:id`, `/v1/movies`, `/v1/movies/:id`, `/v1/shows/:id`, `/v1/shows/:id/seats`, `/v1/shows/:id/stream` (live updates via SSE + LISTEN/NOTIFY), `POST /v1/holds`, `POST /v1/holds/:id/confirm`, `DELETE /v1/holds/:id`.
- ☑ Inventory (`src/inventory.ts`): row-locked holds in sorted order, all-or-nothing, 7-minute holds, idempotent confirm, release, expiry sweep every 15 s, audit log `seat_events`. Tests (`api/test/inventory.test.ts`, 7 pass, 6 Dec): 200 simultaneous taps on one seat → exactly 1 winner; 60 overlapping group holds → no shared seat; expiry; release; invalid input; API flow.
- ☑ Seed (`src/seed.ts`): 1,492 directory cinemas + 2 fictional demo cinemas, 1,741 screens each with an illustrative seat map (`shared/src/layout.ts`, 9 tests pass), 6 fictional demo films, 848 demo shows, 393,216 seats. Runs in about 11 s.

**Phase 2 · App and website**
- ☑ Expo app `platform/app` (Expo SDK 58, Expo Router; one codebase for web, iOS, Android). Screens: home (`app/index.tsx`), movie + date strip + showtimes (`app/movie/[id].tsx`), cinema directory with search and state filter (`app/cinemas/index.tsx`), cinema page with shows, screens and collapsed sources (`app/cinema/[id].tsx`), seat-map preview for screens without shows (`app/seats/[id].tsx`), show page with live seat map, "Best seats for me", 7-minute hold countdown, confirm, release and ticket (`app/show/[id].tsx`). Components in `src/components` (SeatMap, Poster with generated art, ui primitives).
- ☑ Smart seats v1: `shared/src/smart.ts` scores every block of N adjacent free seats by screen view angle (ideal 40°) and centre offset; returns up to 3 options in different rows. 4 tests.
- ☑ Reported bug fixed: every directory theatre opens its screens and a seat map; government sources sit behind a small "Sources ▾" control. Verified in browser for Ravi Theatre.
- ☑ Telugu and English toggle (header) with bundled Inter + Noto Sans Telugu fonts (Telugu shaping verified on a 390 px phone screenshot).
- ☑ Browser tests `platform/e2e/*.spec.ts` (was `app/e2e/booking.e2e.cjs`): home → movie → show → best 3 seats → hold → confirm → reference; cinemas search → Ravi Theatre → seat map; Telugu phone view; zero console errors (6 Dec).
- ☐ My bookings list (saved on device), share ticket, QR on ticket.
- ☐ Native builds (EAS) for iOS and Android: needs Expo account; not started.
- ☐ PWA install for Windows/Mac (manifest + service worker).

**Phase 3 · Wow features**
- ☐ 3D view from every seat with trailer on screen; compare seats.
- ☐ Smart seat recommendation, seats together, accessible seats.
- ☐ Group booking, release alerts, fair virtual queue, show finder.
- ☐ Offline ticket (Wallet passes later).

**Phase 4 · Reliability and quality**
- ☐ Load test a big-release rush; zero double bookings.
- ☐ Accessibility (WCAG 2.2 AA), speed (Core Web Vitals), device tests.
- ☐ Deployment files ready for a VPS; deploy when the owner has server access.

**Later (owner decides):** payments (Razorpay), cinema partners and real charts, hall scans, app store publishing, business model.

## Session log

| Date | Session | What was done | Evidence |
|---|---|---|---|
| 6 Dec 2026 | Claude Code | Read all branches; confirmed latest plugin 0.7.10 and Android 0.3.0; agreed architecture with owner; created this branch and handover. | First commit on branch |
| 6 Dec 2026 | Claude Code | World-best brief, design system, shared layout model, API, database, seed and concurrency tests. | `npm test` in `platform/shared` (9 pass) and `platform/api` (7 pass) |
| 6 Dec 2026 | Claude Code | CI green. Expo app (web export) with all booking screens, smart seats, Telugu/English, theatre → seat map fix, browser test. | `npm test` (13 + 7 pass); `npm run test:e2e` passes, no console errors |
| 6 Dec 2026 | Claude Code | Owner rule: everything goes to `main`. Added Main gate workflow; merged PRs #3 (platform), #4 (plugin 0.7.11 + Android 0.4.0), #5 (directory evidence), #6 (QA rehearsal), #2 (mobile checkout recovery, conflicts resolved). Every code branch is now contained in `main`. | Main gate runs green on each PR |

| 8 Dec 2026 | Codex | Extended the open Real Hall viewer with three SPZ tiers, seat calibration, projection relighting and booking controls. | SwiftShader Slow 4G pilot measured 1,285 ms and 2.6 fps. Android hardware, capture-size savings and reference-photo accuracy remain open. |

| 9 Dec 2026 | Codex | Built the 0.7.18 staging candidate and an optional companion plugin for the synthetic hall. Both ZIPs fit the PHP 2 MiB upload limit. | Fresh WordPress install, demo booking, and Real Hall loading verified with both ZIPs. |

| 10 Dec 2026 | Codex | Prepared 0.7.19 startup and WebGL recovery, plus an iPhone/iPad first-tier graphics limit. The existing 0.7.18 Demo Hall companion remains compatible. | WordPress recovery tests cover script load failures, React render errors, context loss and simulated Apple mobile graphics behavior. |

## How to run (local)

```sh
cd platform
npm install
npm run db:up                 # PostgreSQL 17 on 127.0.0.1:55432 (Docker)
docker compose -f infra/compose.dev.yml exec -T db psql -U tbz -d tbz -c "create database tbz_test"   # once, for tests
npm run seed                  # directory + demo data
npm run dev:api               # API on http://localhost:8787
npm test                      # shared + api tests (api tests need the database)
cd app && npx expo export --platform web --output-dir dist   # web build (set EXPO_PUBLIC_API_URL for a non-local API)
node scripts/serve.mjs dist 8081                             # serve the web app on http://localhost:8081
npm run test:all                                             # every suite: see docs/TESTING.md
```

Notes: in this cloud container `expo install` needs `EXPO_OFFLINE=1` (api.expo.dev is blocked). React is pinned to 19.3.0 through `overrides` in `platform/package.json`; a second React copy breaks the web app (React error 527). Demo shows are seeded relative to the seed date, so re-run `npm run seed` if the app shows no upcoming shows.

## Next action

Wave 1 of the world-best brief (`docs/GOAL.md`) is done: booking path ≤ 4 taps with review step (G-02), smart search (G-07, 141/141), speed targets met (G-03: LCP ~0.95 s, seat map 1.39 s, INP 40 ms), API resilience (G-04: 0 double bookings at 10k×3, no hang/crash), real-time p95 < 0.1 s (G-11, live stream). Latest staging release: **plugin 0.7.17** (`wordpress-handoff/releases/TBZ-Booking-Preview-0.7.17.zip`, 1.81 MB, SHA-256 `e3137729…5b4f9a`). Waiting for the owner's staging result (O-004). Next: **Wave 2** on the board (G-10 accessibility, G-12 3D on real phones, G-16 Telugu review, G-17 offline PWA, G-15 trailers + reviews), plus small bugs B-016, B-018–B-020. Work only through the agents in `.claude/agents/`.
