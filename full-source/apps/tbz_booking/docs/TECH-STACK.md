# TBZ tech stack

Every technology and tool the project uses, the version, what it does, why it was chosen and whether it costs money. Versions are the ones installed from `platform/package-lock.json` on 6 December 2026 (checked with `npm ls` and each package's `package.json`).

Short version: everything is free and open source. The only future costs are a server (about ₹600–800 a month, task O-002) and app store accounts (Apple about $99 a year, Google Play $25 once).

## Platform (new booking platform, `platform/`)

### Language and runtime

| Technology | Version | Purpose | Why chosen | Licence / cost |
| --- | --- | --- | --- | --- |
| Node.js | 22 LTS (22.18 or newer; `engines` in `platform/package.json`). Checked on 22.23.5. CI uses 22. | Runs the API, seed script, tests and app build tools | One language (JavaScript/TypeScript) for server, app and tests. Node 22 runs TypeScript files directly ("type stripping"), so the API has no build step. | MIT, free |
| npm workspaces | npm 10 (comes with Node) | Installs and links `shared`, `api` and `app` together with one `npm install` | Built into Node; no extra tool | Free |
| TypeScript | 7.0.2 (app type check). API and shared code use TypeScript syntax run by Node. | Types catch mistakes before users see them | Industry standard; works on server and in the app | Apache-2.0, free |

### Server and data

| Technology | Version | Purpose | Why chosen | Licence / cost |
| --- | --- | --- | --- | --- |
| Fastify | 5.6.2 | Web server for the API (`platform/api/src/server.ts`) | Fast, small, good JSON logging built in | MIT, free |
| pg (node-postgres) | 8.16.3 (`@types/pg` 8.15.6) | Connects the API to PostgreSQL | The standard PostgreSQL driver for Node; supports LISTEN/NOTIFY for live seat updates | MIT, free |
| PostgreSQL | 17 (Docker image `postgres:17-alpine`, checked 17.12) | Stores cinemas, shows, seats, holds, bookings | Transactions and row locks make double booking impossible; reliable and well known | PostgreSQL Licence, free |
| Server-sent events (SSE) | Web standard | Pushes "seats changed" to open browsers (`/v1/shows/:id/stream`) | Simpler than WebSockets for one-way updates; works through proxies | Free (standard) |
| Docker + Docker Compose | Docker Desktop (checked Docker 29, Compose v5) | Runs PostgreSQL locally (`platform/infra/compose.dev.yml`); later the whole server (task T-042) | Same database on every computer with one command | Docker Engine is open source; Docker Desktop is free for personal use, education and small businesses (under 250 staff and under $10 million revenue) |
| Caddy | Planned (task T-042) | HTTPS web server in front of the API and website on the VPS | Automatic free HTTPS certificates | Apache-2.0, free |

### App and website (one codebase)

| Technology | Version | Purpose | Why chosen | Licence / cost |
| --- | --- | --- | --- | --- |
| Expo (SDK 58) | `expo` 58.1.1, CLI 58.1.23 | Toolkit for building the app for web, Android and iPhone from one codebase | One codebase for all platforms; Expo Go lets you try it on a phone with no store account | MIT, free (the optional EAS cloud build service has a free tier) |
| React Native | 0.88.1 | Native building blocks (View, Text, Pressable) for Android and iPhone | Real native apps, same code as the website | MIT, free |
| react-native-web | 0.21.4 | Turns the same React Native screens into a website | No separate website codebase | MIT, free |
| Expo Router | 58.0.34 | Screens are files in `platform/app/app/` (for example `show/[id].tsx` is `/show/<id>`) | Same links work on web and phone | MIT, free |
| React and React DOM | 19.3.0, pinned with `overrides` in `platform/package.json` | User interface library under React Native and the website | Required by React Native and Expo. Pinned because two React copies break the website (React error #527, see [DEBUGGING.md](DEBUGGING.md)) | MIT, free |
| Other Expo modules | `expo-font` 58.0.12, `expo-linear-gradient`, `expo-linking`, `expo-status-bar`, `expo-constants`, `react-native-safe-area-context`, `react-native-screens` | Fonts, gradients, links, status bar, safe screen areas | Standard Expo parts | MIT, free |
| Fonts: Inter and Noto Sans Telugu | `@expo-google-fonts/inter` 0.4.2, `@expo-google-fonts/noto-sans-telugu` 0.4.2 | English and Telugu text, bundled into the app | Bundled fonts render Telugu correctly on every device, also offline | Fonts: SIL Open Font Licence 1.1; packages: MIT. Free |
| three.js | Planned (task T-030, `platform/seatview`) | 3D view from every seat, with a trailer on the screen | Most used free 3D library for the web; runs on phones | MIT, free |

### Testing and quality

| Technology | Version | Purpose | Why chosen | Licence / cost |
| --- | --- | --- | --- | --- |
| Node test runner (`node --test`) | Built into Node 22 | Unit and API/database tests (`platform/shared/src/*.test.ts`, `platform/api/test/*.test.ts`) | No extra package; runs TypeScript directly | Free |
| Playwright | 1.63.0 with Chromium. Used by `platform/app/e2e/booking.e2e.cjs`; added to the project's own packages by task T-022 | Drives a real browser through the booking; takes screenshots | Free, reliable, works with Chrome, Firefox and Safari engines | Apache-2.0, free |
| axe-core | Added by task T-022 | Finds accessibility problems (WCAG) on each screen | Industry standard accessibility checker | MPL-2.0, free |
| autocannon | Added by task T-022 | Load test: many people booking at once | Small, fast Node load tester | MIT, free |
| Test commands `npm run test:unit`, `test:integration`, `test:e2e`, `test:a11y`, `test:load`, `test:all` | Added by task T-022 | One command per kind of test | See [TESTING.md](TESTING.md) | Free |

### Automation and hosting

| Technology | Version | Purpose | Why chosen | Licence / cost |
| --- | --- | --- | --- | --- |
| Git and GitHub | Private repository `tfibuzzzone-star/tbz_booking` | Stores the code and its history; pull requests | Standard; works with every AI coding tool | Free plan |
| GitHub Actions | Workflows in `.github/workflows/` | **Main gate** (`main-gate.yml`) runs **Booking QA** (`booking-qa.yml`) and **Platform** (`platform.yml`, Node 22 + PostgreSQL 17 service) on every pull request and merges it when green. `archive-downloads.yml` moves old APK/ZIP branches to Releases (owner runs it once, O-001). | Built into GitHub; no server needed | Free minutes on the GitHub plan |
| GitHub CLI (`gh`) | Optional | Open pull requests and read CI logs from a terminal | Official GitHub tool | MIT, free |
| VPS server | Pending (O-002, T-042) | Will host `book.tfibuzzzone.com` | Cheapest way to run Docker, PostgreSQL and HTTPS together | About ₹600–800 a month |
| tfibuzzzone.com (WordPress.com Premium) | Existing | News and reviews only; links to the platform | Already owned; cannot run the platform | Existing plan |

### AI agents

| Tool | Purpose | Cost |
| --- | --- | --- |
| Claude Code with `.claude/agents/*.md` | Eight agents plan, build, test, review and document the work ([AGENTS.md](../AGENTS.md)) | The owner's Claude subscription |
| Any other AI (ChatGPT, Codex, Gemini) | Can act as an agent by reading the same files ([RUNBOOK.md → How to ask an AI agent](RUNBOOK.md#how-to-ask-an-ai-agent-to-do-a-task)) | Depends on the tool |

## Older parts (reference only)

| Part | Technology | Version | Status |
| --- | --- | --- | --- |
| WordPress plugin `tbz-booking/` (demo, `dist/tbz-booking.zip`) | PHP + JavaScript WordPress plugin, shortcode `[tbz_booking]` | 0.1.0 | Tested in CI by Booking QA (`tests/ui-smoke.mjs`, and `tests/integration/run.sh` with WordPress + MariaDB in Docker). Replaced by the new platform. |
| WordPress plugin `wordpress-handoff/tbz-booking/` (staging) | Same, with holds, Razorpay Test Mode, refunds, box office | 0.7.11 | Reference for payment and box-office logic. Its theatre directory (`assets/directory.js`) is the source for `npm run seed`. The plugin header declares no licence yet; WordPress expects GPL-2.0-or-later if it is ever published. |
| Android preview `mobile/` | Expo SDK 58, React Native 0.88.1 | App 0.4.0 | Reference for the new app. Uses Node 24 per its README. APKs are moving to GitHub Releases (O-001). |
| Razorpay | Payment provider (Test Mode only) | — | Used only in the old staging plugin. Payments are out of scope until the owner decides (O-003). |
