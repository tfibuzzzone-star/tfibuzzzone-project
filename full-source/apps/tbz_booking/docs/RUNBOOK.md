# TBZ runbook

How to set up, run and test the TBZ booking platform on your own computer, step by step. Written for the owner and for any AI (Claude, ChatGPT, Codex, Gemini) that opens this repository.

- Something broke? See [DEBUGGING.md](DEBUGGING.md).
- What is each tool and why do we use it? See [TECH-STACK.md](TECH-STACK.md).
- All test commands in detail: see [TESTING.md](TESTING.md) (written by the QA agent in task T-022).
- What to do next: [PLATFORM-HANDOVER.md](../PLATFORM-HANDOVER.md) → "Next action", and [TASKS.md](TASKS.md).

Last checked: 6 December 2026, on a fresh clone of `main`, Linux, Node 22.23, Docker 29. Every command below was run and the "Success looks like" text was copied from the real output.

## The picture in one minute

The new platform lives in the `platform/` folder. It has three parts:

| Part | Folder | What it does | Where it runs on your computer |
| --- | --- | --- | --- |
| Database | `platform/infra/compose.dev.yml` | PostgreSQL. Stores cinemas, shows, seats, holds and bookings. | Docker, port **55432** |
| API (server) | `platform/api` | Answers the app: lists films, holds seats, confirms bookings. Never sells a seat twice. | Node, port **8787** |
| App (website + phone app) | `platform/app` | What customers see. One codebase for web, Android and iPhone. | Browser, port **8081** |

`platform/shared` holds code both the API and the app use (seat layouts, "best seats" logic, colours).

The older work (WordPress plugin in `tbz-booking/` and `wordpress-handoff/`, Android preview in `mobile/`) still exists. It is reference only. See [Older parts of the repository](#older-parts-of-the-repository).

## 1. Install the tools (once)

All of these are free.

| Tool | Why | Download |
| --- | --- | --- |
| Node.js 22 (LTS), version 22.18 or newer | Runs the API, the tests and the app build | https://nodejs.org/en/download (choose "22.x LTS") |
| Docker Desktop | Runs the PostgreSQL database in a box | https://www.docker.com/products/docker-desktop/ (free for personal use and small businesses) |
| Git | Downloads the code and records changes | https://git-scm.com/downloads |
| VS Code (optional) | Easy editor to read files and open a terminal | https://code.visualstudio.com/ |
| GitHub CLI `gh` (optional) | Open pull requests and read test logs from the terminal | https://cli.github.com/ |
| Expo Go (optional, on your phone) | Open the app on a real phone | App Store or Google Play, search "Expo Go" |

**Windows:** Git for Windows installs **Git Bash**. Use Git Bash for every command in this runbook, so the commands work exactly as written.

**Check the tools.** Open a terminal (Mac: Terminal; Windows: Git Bash) and run:

```sh
node -v
docker --version
git --version
```

Success looks like:

```text
v22.23.5
Docker version 29.9.3, build 5457199
git version 2.43.0
```

Your numbers can be higher. Node must start with `v22` (22.18 or newer). Start **Docker Desktop** and wait until it says "Engine running" before step 4.

## 2. Get the code (once)

The repository is private. Sign in to GitHub with an account that has access, then run:

```sh
git clone https://github.com/tfibuzzzone-star/tbz_booking.git
cd tbz_booking
```

Success looks like: a new folder `tbz_booking` that contains `AGENTS.md`, `PLATFORM-HANDOVER.md`, `platform/` and `docs/`.

## 3. Install the packages (once, and after each update)

```sh
cd platform
npm install
```

Success looks like:

```text
added 643 packages, and audited 647 packages in 10s
4 vulnerabilities (3 moderate, 1 high)
```

The "vulnerabilities" line is normal for now; do **not** run `npm audit fix --force` (it can break the app). From now on, every command runs inside the `platform` folder unless a step says otherwise.

## 4. Start the database

Docker Desktop must be running.

```sh
npm run db:up
```

Success looks like:

```text
> docker compose -f infra/compose.dev.yml up -d db
 Container infra-db-1 Started
```

(If it was already running you see `Container infra-db-1 Running`. That is fine.) The first time, Docker downloads PostgreSQL, which takes a minute or two.

Check that it is healthy:

```sh
docker compose -f infra/compose.dev.yml ps
```

Success looks like: a line with `infra-db-1 ... Up ... (healthy)   127.0.0.1:55432->5432/tcp`.

The database keeps its data in a Docker volume, so it survives a restart of your computer.

## 5. Create the test database (once)

The automatic tests use a separate database called `tbz_test`, so they never touch your demo data.

```sh
docker compose -f infra/compose.dev.yml exec -T db psql -U tbz -d tbz -c "create database tbz_test"
```

Success looks like: `CREATE DATABASE`. If you see `ERROR:  database "tbz_test" already exists`, it was created before. That is fine.

## 6. Fill the database with demo data (seed)

```sh
npm run seed
```

Success looks like (after about 12 seconds):

```text
Seeded: { theatres: 1494, screens: 1741, shows: 848, seats: 393216 }
```

This loads the 1,492 real cinema listings from the public directory, 2 fictional demo cinemas, 6 fictional films and 848 fictional shows. **Demo shows are dated from the day you seed.** Re-run `npm run seed` when the app shows no upcoming shows (for example after a few days).

## 7. Start the API

Open a **second terminal**, go to the `platform` folder and run:

```sh
npm run dev:api
```

Success looks like a log line such as:

```text
{"level":30,...,"msg":"Server listening at http://127.0.0.1:8787"}
```

Leave this terminal open. The API restarts by itself when its code changes. Every request it receives is printed here (see [DEBUGGING.md → Read the API logs](DEBUGGING.md#read-the-api-logs)).

Check it from another terminal:

```sh
curl -s localhost:8787/health
curl -s localhost:8787/v1/movies
```

Success looks like: `{"ok":true}`, then a list that starts with `{"movies":[{"id":"demo-kotha-kathalu","title":"Kotha Kathalu",...`.

To use another port (for example when 8787 is busy), start it with `PORT=8788 npm run dev:api`.

## 8. Run the tests

Back in the first terminal (inside `platform`), with the database running:

```sh
npm test
```

Success looks like: two blocks of results, each ending with `# fail 0`. The first block (shared code) shows `# pass 13`, the second (API and database) shows `# pass 7`. The API tests include "200 people tapping the same seat at once: exactly one wins".

**Full test suite (from task T-022).** The QA agent is adding one command per kind of test. When T-022 is merged these run from `platform/`:

| Command | What it checks |
| --- | --- |
| `npm run test:unit` | Small pieces of logic (seat layouts, best seats) |
| `npm run test:integration` | API + database together (holds, bookings, no double booking) |
| `npm run test:e2e` | A real browser clicks through the booking (Playwright) |
| `npm run test:a11y` | Accessibility problems on every screen (axe-core) |
| `npm run test:load` | Many people booking at once (autocannon) |
| `npm run test:all` | All of the above |

How each one works and what success looks like: [TESTING.md](TESTING.md).

## 9. Build the website

Open a **third terminal**, go to `platform`, and run:

```sh
npm run build:web
```

Success looks like (after a few seconds; the first build can take a minute):

```text
Exported: dist
```

The finished website is in `platform/app/dist`.

The website asks the API at `http://localhost:8787` by default. If your API runs somewhere else, give the address **when you build**, for example:

```sh
EXPO_PUBLIC_API_URL=http://localhost:8788 npm run build:web
```

Rebuild after every code change in `platform/app` or `platform/shared`.

## 10. Open the website

Still in the third terminal:

```sh
cd app
node scripts/serve.mjs dist 8081
```

Success looks like: `Serving dist on http://localhost:8081`.

Open http://localhost:8081 in Chrome, Edge, Firefox or Safari. You see "TBZ CINEMAS", a yellow demo notice, "Every seat, seen before you book." and a "Now showing" list of films. Click **Book tickets**, pick a show, choose seats, **Hold**, then **Confirm**. You get a booking reference like `TBZ-E76DC6DC38`. No money is involved; everything is demo data.

If you see "You seem to be offline", the API is not running or the website was built with the wrong API address. See [DEBUGGING.md](DEBUGGING.md).

## 11. Run the browser test (optional)

With the API on 8787 and the website on 8081, from `platform/app`:

```sh
node e2e/booking.e2e.cjs /tmp
```

Success looks like:

```text
ref TBZ-E76DC6DC38
errors []
```

`errors []` means no errors in the browser console. Screenshots (`home.png`, `movie.png`, `show.png`, `ticket.png`, `cinema.png`, `preview.png`, `mobile-te.png`) are saved in the folder you name (`/tmp` here). This script needs Playwright; until T-022 adds it to the project, see [TESTING.md](TESTING.md). The ports 8787 and 8081 are fixed in this script.

## 12. Open the app on your phone (Expo Go)

Your phone and computer must be on the same Wi-Fi.

1. Find your computer's local address (Mac: System Settings → Wi-Fi → Details → IP address; Windows: run `ipconfig` and read "IPv4 Address"). It looks like `192.168.1.20`.
2. Keep the API running (step 7). The API accepts connections from your network.
3. In a new terminal, from `platform/app`, start the app server with that address:

   ```sh
   EXPO_PUBLIC_API_URL=http://192.168.1.20:8787 npx expo start
   ```

   Success looks like: `Starting Metro Bundler`, then `Waiting on http://localhost:8081`, then a QR code. If port 8081 is already used by step 10, stop that first or add `--port 8095` to the command.
4. Android: open Expo Go and scan the QR code. iPhone: scan it with the Camera app.
5. The app opens on the phone. "localhost" on a phone means the phone itself, which is why step 3 uses the computer's address.

Notes: Expo Go must support Expo SDK 58. In the Claude cloud container `expo` commands need `EXPO_OFFLINE=1` in front (for example `EXPO_OFFLINE=1 npx expo start`) because expo.dev is blocked there. Metro start-up was checked in that container; scanning the QR code needs a real phone.

## Stop everything

1. In each terminal that runs something (API, website, Expo), press `Ctrl+C`.
2. The database keeps running in Docker. Quit Docker Desktop to stop it; your data stays in the volume.

## Every day after the first time

From the `platform` folder:

```sh
git pull
npm install
npm run db:up
npm run seed
npm run dev:api
```

Then in another terminal: `npm run build:web`, `cd app`, `node scripts/serve.mjs dist 8081`, and open http://localhost:8081.

## Ports and settings

| Port | Used by |
| --- | --- |
| 55432 | PostgreSQL in Docker (only reachable from your computer) |
| 8787 | API |
| 8081 | Website (and Expo's dev server) |

| Setting (environment variable) | Default | Used for |
| --- | --- | --- |
| `PORT` | `8787` | API port |
| `HOST` | `0.0.0.0` | Network address the API listens on |
| `DATABASE_URL` | `postgres://tbz:tbz-local-dev@127.0.0.1:55432/tbz` | API and seed database |
| `TEST_DATABASE_URL` | `postgres://tbz:tbz-local-dev@127.0.0.1:55432/tbz_test` | API tests |
| `DB_POOL_MAX` | `20` | Maximum database connections of the API |
| `TBZ_ALLOWED_ORIGIN` | `*` | Which website may call the API (CORS) |
| `EXPO_PUBLIC_API_URL` | `http://localhost:8787` | API address baked into the app **at build time** |

The database password `tbz-local-dev` is for your own computer only. Never use it on a server. Real secrets never go into Git or chat.

## How work reaches `main` (the Main gate)

`main` is the single source of truth. Nobody pushes straight to it.

1. An agent (or person) works on a short branch, for example `dev/T-030-seat-view`.
2. They push the branch and open a pull request (PR) into `main`. Commit and PR titles start with the agent, for example `[app-dev] T-030 Add 3D seat view`.
3. GitHub Actions runs the **Main gate** workflow (`.github/workflows/main-gate.yml`). It runs two test jobs:
   - **Booking QA**: the older WordPress demo tests (`tests/ui-smoke.mjs` and `tests/integration/run.sh`).
   - **Platform**: `npm ci` and `npm test` in `platform/` with a PostgreSQL 17 database.
4. If both pass, the gate's last job **Merge into main** merges the PR automatically. It only merges the exact commit that was tested.
5. If a test fails, or the branch conflicts with `main`, nothing is merged. Fix it on the branch and push again. A draft PR is never merged automatically.

Where to see it: the PR page on GitHub → "Checks", or the repository's **Actions** tab. From a terminal: `gh run list -R tfibuzzzone-star/tbz_booking -L 5`.

Full rules: [AGENTS.md → Branch and merge rule](../AGENTS.md#branch-and-merge-rule-owner-decision-6-december-2026).

## How to ask an AI agent to do a task

The work is done by 8 agents. Each one has a file in `.claude/agents/` that says what it owns. Tasks are listed in [TASKS.md](TASKS.md) with an ID such as `T-030`.

**In Claude Code** (it reads `CLAUDE.md` and acts as the Lead, who delegates):

> Read PLATFORM-HANDOVER.md and docs/TASKS.md, then do the next task in "Next".

**To give one task to one agent** (works in Claude Code, ChatGPT, Codex or Gemini; paste the file if the tool cannot read the repository):

> Act as the app-dev agent in .claude/agents/app-dev.md and do T-030. Follow AGENTS.md. Work on a branch, open a pull request into main, and update docs/TASKS.md.

More examples:

> Act as the qa-tester agent in .claude/agents/qa-tester.md. Run npm run test:all in platform/ and report any failure on docs/TASKS.md.

> Act as the docs-writer agent in .claude/agents/docs-writer.md. Check that docs/RUNBOOK.md still matches the code and fix anything out of date.

> Act as the reviewer agent in .claude/agents/reviewer.md and review the open pull request for T-030.

Good habits when asking:

1. Name the task ID and the agent file.
2. Ask for evidence: test output, screenshots, the PR link.
3. Ask the AI to update `docs/TASKS.md` and `PLATFORM-HANDOVER.md` before it stops, so the next session can continue.
4. Never paste passwords, API keys or payment keys into the chat.

## Build the WordPress plugin with the new app (0.7.12+)

For a WordPress-only host (no Node server), the plugin runs this app at `/tbz-app/` with its own PHP API (`tbz/v2`). Rebuild the ZIP after any change in `platform/app`, `platform/shared`, `platform/seatview` or `wordpress-handoff/tbz-booking`:

```sh
cd platform
npm ci
npm run build:wp-plugin            # → wordpress-handoff/releases/TBZ-Booking-Preview-0.7.12.zip
```

Success looks like: `Version 0.7.12 · 89 files … SHA-256 <hash>`. The same source gives the same bytes. Other version: `npm run build:wp-plugin -- --version 0.7.13` (add a `= 0.7.13 =` changelog entry to `wordpress-handoff/tbz-booking/readme.txt` first). Test the ZIP in a disposable WordPress with `bash tests/integration/platform-v2/run.sh` (Docker). Install steps for staging: `wordpress-handoff/TESTING.md` → "Install 0.7.12 on staging". The app reads `window.TBZ_CONFIG = { apiUrl, live: 'poll' }`, which the plugin injects (see `platform/app/src/lib/api.ts`). The build sets the base path through `TBZ_WEB_BASE_URL=/tbz-app` (`platform/app/app.config.js`). Normal builds are unchanged.

**ZIP freshness guard (CI, B-007).** The Booking QA job `wordpress-app` runs `npm run build:wp-plugin -- --version <latest> --out $RUNNER_TEMP/wp-plugin` for the highest-version ZIP in `wordpress-handoff/releases/` and compares SHA-256 with the committed file. The build is reproducible, so any difference means the committed ZIP is stale (an app or plugin change was merged without a rebuild). The step fails with "Stale release ZIP … Run `cd platform && npm run build:wp-plugin` and commit the ZIP". Fix: run that, commit the ZIP, and update its SHA-256 in `wordpress-handoff/TESTING.md` and the handoff checkpoint. A new release version needs its `= x.y.z =` readme entry first. The step adds about 30 s.

## Deployment: pending server (O-002)

**Not possible yet.** The public address `book.tfibuzzzone.com` needs a server. The owner must either find access to the existing server (`189.31.40.55`) or buy a small VPS (task O-002 in [TASKS.md](TASKS.md)). The DevOps agent then writes the deployment files (task T-042: Docker Compose + Caddy for HTTPS) and this section will get the exact steps.

The WordPress.com site tfibuzzzone.com stays for news and reviews; it cannot run this platform.

## Older parts of the repository

These are kept for reference and still tested by the Main gate. New work happens in `platform/`.

| Folder | What it is | How to check it |
| --- | --- | --- |
| `tbz-booking/`, `dist/tbz-booking.zip` | WordPress plugin demo (shortcode `[tbz_booking]`) | From the repository root: `node tests/ui-smoke.mjs` (success: two `PASS customer journey and conflict recovery` lines) and `bash tests/integration/run.sh` (starts WordPress + MariaDB in Docker, takes a few minutes, exits with no error). Install guide: [DEPLOY.md](DEPLOY.md). |
| `wordpress-handoff/` | Plugin 0.7.x staging work, theatre directory data, operator intake | [wordpress-handoff/README.md](../wordpress-handoff/README.md) |
| `mobile/` | Android preview app 0.4.0 (Expo) | [mobile/README.md](../mobile/README.md) |
| `catalogue/` | Seat-layout intake guide and research records | [catalogue/README.md](../catalogue/README.md) |
