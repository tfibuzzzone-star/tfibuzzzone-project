# TBZ debugging guide

What to do when something does not work. Start with the table: find your symptom, read the cause, do the fix. The sections after the table show how to look inside each part (API logs, database, browser, tests, screenshots).

Setup steps are in [RUNBOOK.md](RUNBOOK.md). Run every command below from the `platform` folder unless it says otherwise.

## Symptom → cause → fix

| # | Symptom | Likely cause | Fix |
| --- | --- | --- | --- |
| 1 | Web page is blank or shows "Minified React error #527" in the browser console | Two different copies of React were bundled into the app. React and React DOM must be the exact same version. | React is pinned to 19.3.0 through `"overrides"` in `platform/package.json`. Keep that block. Do not add `react`/`react-dom` at another version anywhere. Then delete `platform/node_modules` and `platform/app/node_modules`, run `npm install`, `npm run build:web` and reload. See [Check the React version](#check-the-react-version). |
| 2 | Blank dark page, nothing else | (a) Fonts still loading or the JavaScript failed. (b) The website was not built, or `serve.mjs` points at the wrong folder. | Open the browser console (F12) and read the first red error. Check `platform/app/dist/index.html` exists; if not run `npm run build:web`. Serve with `cd app && node scripts/serve.mjs dist 8081`. |
| 3 | "You seem to be offline. Check your connection and try again." | The app cannot reach the API. Either the API is not running, it runs on another port, or the app was built with a different `EXPO_PUBLIC_API_URL`. On a phone, `localhost` means the phone. | 1. `curl -s localhost:8787/health` must print `{"ok":true,"status":"ok",...}`; if not, start the API (`npm run dev:api`). 2. Rebuild with the right address: `EXPO_PUBLIC_API_URL=http://localhost:8787 npm run build:web`. 3. Phone: use the computer's Wi-Fi address (RUNBOOK step 12). 4. Browser console says "blocked by CORS policy": the API only allows the origin in `TBZ_ALLOWED_ORIGIN` (default `*`, all). |
| 4 | Home page shows films but "no shows", or a film has no showtimes | Demo shows are dated from the day of the last seed. After some days they are all in the past. | `npm run seed` (about 12 s). Success: `Seeded: { theatres: 1494, screens: 1741, shows: 848, seats: 393216 }`. Reload the page. |
| 5 | Telugu letters look broken (boxes, separated vowel signs) | Noto Sans Telugu font did not load, so the system font is used. | Check the browser Network tab (F12 → Network → filter "woff2") for failed font files. Rebuild (`npm run build:web`). Web fonts are WOFF2 files in `platform/app/assets/fonts/` (`src/lib/fonts.web.ts`, made by `platform/scripts/subset-fonts.sh`); iOS/Android use the TTFs from `@expo-google-fonts/*` (`src/lib/fonts.ts`). Both are loaded in `platform/app/app/_layout.tsx`. |
| 6 | "Someone just took one of these seats. Your other choices are still free." (HTTP 409, `"error":"unavailable"`) | Correct behaviour. Another person holds or booked that seat. The response lists the taken seats in `detail.unavailable`. | Choose other seats. If no one else is using your computer, find the hold in the database ([Active holds](#useful-sql)); it ends by itself after 7 minutes. |
| 7 | "Your seat hold ended. Please choose seats again." (HTTP 410, `"error":"expired"`) | Correct behaviour. The 7-minute hold ran out, or the hold was released, before Confirm. | Choose seats again. |
| 8 | "This show has already started." (HTTP 409, `"error":"show_started"`) | The show's start time is in the past. | Pick a later show or re-seed (#4). |
| 9 | `npm run db:up` prints `failed to connect to the docker API ... check if the path is correct and if the daemon is running` | Docker Desktop is not running. | Start Docker Desktop, wait for "Engine running", run `npm run db:up` again. |
| 10 | API stops with `Error: connect ECONNREFUSED 127.0.0.1:55432` | Database not running. | `npm run db:up`, then `docker compose -f infra/compose.dev.yml ps` must show `(healthy)`. |
| 11 | `Error: listen EADDRINUSE: address already in use 0.0.0.0:8787` (or 8081) | Another program, often an API you started earlier, already uses that port. | Find it: `lsof -i :8787` (Mac/Linux) or `netstat -ano \| findstr :8787` (Windows). Stop that program (`Ctrl+C` in its terminal), or use another port: `PORT=8788 npm run dev:api`. For the website: `node scripts/serve.mjs dist 8091`. |
| 12 | Docker says port `55432` is already allocated | Another PostgreSQL container uses the port. | `docker ps` to see which. Stop the other container in Docker Desktop. |
| 13 | `npm test`: API tests fail with `database "tbz_test" does not exist` | Test database not created. | RUNBOOK step 5 (`create database tbz_test`). |
| 14 | Pull request was not merged by the Main gate | (a) The PR is a **draft** (never auto-merged). (b) The branch **conflicts** with `main`. (c) A test failed. (d) The PR comes from a fork. | (a) Mark it "Ready for review". (b) `git fetch origin`, `git merge origin/main`, fix conflicts, commit, push. (c) Read the logs (#15), fix, push. Each push runs the gate again. |
| 15 | A GitHub Actions check is red | A test failed in CI. | PR page → "Checks" → click the red job → open the red step. Terminal: `gh run list -R tfibuzzzone-star/tbz_booking -L 5`, then `gh run view <run id> -R tfibuzzzone-star/tbz_booking --log-failed`. Run the same test locally (`npm test` in `platform`, or `node tests/ui-smoke.mjs` from the root). |
| 16 | `expo` commands hang or fail with network errors inside the Claude cloud container | expo.dev is blocked there. | Put `EXPO_OFFLINE=1` in front, e.g. `EXPO_OFFLINE=1 npx expo install <package>`. |
| 17 | The page shows old content after a code change | The website in `dist` is a build; it does not update itself. | `npm run build:web`, then reload the page (Ctrl+Shift+R). |
| 18 | WordPress: "The uploaded file exceeds the upload_max_filesize directive in php.ini" when uploading the plugin ZIP, or CI step "Release ZIP fits a 2 MB upload limit" is red (B-008) | The ZIP is larger than the host's upload limit (often 2 MB). Up to 0.7.14 the app bundled every Inter and Noto Sans Telugu weight and italic as TTF (5.08 MB). | Owner: use 0.7.15 (1.77 MB) or upload by File Manager/SFTP (`wordpress-handoff/TESTING.md` → "If the upload fails"). Developer: list the biggest files with `unzip -lv wordpress-handoff/releases/TBZ-Booking-Preview-<version>.zip \| sort -k3 -n -r \| head`. Fonts must come from `src/lib/fonts.ts` / `fonts.web.ts`, never `import … from '@expo-google-fonts/inter'` (the package root bundles all 18 files). New characters for Inter: add them to `platform/scripts/subset-fonts.sh` and rerun it (`pip install fonttools brotli`). |
| 19 | "The booking service is busy. Please try again in a moment." (HTTP 503, `"error":"busy"`, header `Retry-After: 2`) | The API could not get a database answer in time, so it refuses quickly instead of hanging (B-010): every pool connection was busy for 3 s (`DB_POOL_WAIT_MS`), a statement ran over 5 s (`DB_STATEMENT_TIMEOUT_MS`), a hold waited over 2 s for a locked seat (`DB_LOCK_TIMEOUT_MS`), or the database is unreachable. Many 503s in a few seconds during a big rush are expected; the app should retry. | 1. `curl -s localhost:8787/health`: `"db":"down"` → database problem (#10, #20); `"pool":{"waiting":N}` above 0 → pool busy. 2. API log: one `"msg":"answering 503 busy"` line at most every 5 s, with `busySince` (count) and the real error (`timeout exceeded when trying to connect` = pool busy; `canceling statement due to lock timeout` = seat locked by a long transaction; `statement timeout`). 3. Long transactions: `select pid, now()-xact_start, query from pg_stat_activity where state <> 'idle' order by 2 desc;` in psql. 4. More connections only if PostgreSQL has room: `DB_POOL_MAX=40 npm run dev:api` (keep the sum over all API processes under `max_connections`, 100). |
| 20 | `/health` answers HTTP 503 `{"ok":false,"status":"degraded","db":"down",...}`, or 200 with `"status":"degraded"` | 503: the API runs but cannot reach PostgreSQL (stopped, restarting, refusing connections). 200 degraded: the database answers but requests are queueing for a connection (`pool.waiting` > 0) or the live seat-map feed is reconnecting (`live.state` `"down"`). The API does not exit on a dropped database connection (B-011); it reconnects by itself. | 503: start or fix the database (#10, `docker compose -f infra/compose.dev.yml ps`), then call `/health` again; no API restart is needed. `"live":{"state":"down"}` for more than a minute: the LISTEN connection cannot reconnect; the API log shows `LISTEN connection down (...); reconnecting in N ms`. `"live":{"clients":N,"maxClients":5000}`: live seat-map streams on this process; at the cap new streams get 503 (raise `SSE_MAX_CLIENTS` or add an API process). |

## Read the API logs

The API prints one JSON line per event in the terminal where `npm run dev:api` runs.

- `"msg":"Server listening at http://127.0.0.1:8787"`: started.
- `"msg":"incoming request"` with `"url":"/v1/holds"`: a request arrived.
- `"msg":"request completed"` with `"res":{"statusCode":409}`: the answer. 2xx is success, 4xx is a problem with the request (seat taken, not found), 5xx is a server problem.
- `"level":40` with `"msg":"answering 503 busy"`: the database did not answer in time; users see "The booking service is busy. Please try again in a moment." (HTTP 503, see #19). Logged at most every 5 s; `busySince` counts the 503s since the last line. `"level":50`: an unexpected error with a stack trace; the first lines name the file and line. The first lines of the stack trace name the file and line.

Ask the API directly with `curl` to see the exact answer:

```sh
curl -s localhost:8787/health
curl -s localhost:8787/v1/movies
curl -s -w ' HTTP %{http_code}\n' localhost:8787/v1/shows/<show id>
curl -s -X POST localhost:8787/v1/holds -H 'Content-Type: application/json' -d '{"showId":"<show id>","seats":["A1"]}'
```

The last one holds seat A1 for 7 minutes and returns `{"holdId":"...","token":"...","expiresAt":"...","seats":["A1"],"total":150}`. Release it again with:

```sh
curl -s -w 'HTTP %{http_code}\n' -X DELETE localhost:8787/v1/holds/<holdId> -H 'X-TBZ-Hold-Token: <token>'
```

Success: `HTTP 204`. Show IDs come from the SQL below.

All API routes are in `platform/api/src/server.ts`. Hold and booking rules are in `platform/api/src/inventory.ts`.

## Look inside the database (psql)

You do not need to install anything; `psql` runs inside the database container:

```sh
docker compose -f infra/compose.dev.yml exec -T db psql -U tbz -d tbz -c "select count(*) from shows where starts_at > now();"
```

For an interactive prompt (type SQL, end each statement with `;`, quit with `\q`; `\dt` lists the tables):

```sh
docker compose -f infra/compose.dev.yml exec db psql -U tbz -d tbz
```

The tables are defined in `platform/api/src/schema.sql`. The important ones: `theatres`, `screens`, `layouts`, `movies`, `shows`, `show_seats` (one row per seat per show: the truth about availability), `holds`, `bookings`, `seat_events` (audit log of every change).

### Useful SQL

Next shows, with film and cinema:

```sql
select s.id, m.title, s.starts_at, sc.name as screen, t.name as theatre
from shows s join movies m on m.id = s.movie_id
join screens sc on sc.id = s.screen_id join theatres t on t.id = sc.theatre_id
where s.starts_at > now() order by s.starts_at limit 5;
```

Seats of one show, counted by status (`free`, `held`, `booked`, `blocked`):

```sql
select status, count(*) from show_seats where show_id = '<show id>' group by status;
```

Seats of one show that are not free:

```sql
select seat_key, tier, price, status, hold_expires_at
from show_seats where show_id = '<show id>' and status <> 'free' order by seat_key;
```

Active holds:

```sql
select id, show_id, seat_keys, expires_at, state
from holds where state = 'active' and expires_at > now() order by expires_at;
```

Latest bookings:

```sql
select reference, show_id, seat_keys, total, created_at
from bookings order by created_at desc limit 5;
```

Latest seat changes (hold, confirm, release, expire):

```sql
select at, action, show_id, seat_keys from seat_events order by id desc limit 5;
```

Only read with SQL. To fix data, re-run `npm run seed` rather than editing rows by hand; hand edits can break the "never sell a seat twice" rules.

## Use the browser developer tools

1. Open the page, press **F12** (Mac: Cmd+Option+I).
2. **Console** tab: red lines are errors. The first one is usually the real cause. `ERR_CONNECTION_REFUSED` means the API is not reachable (#3 in the table).
3. **Network** tab: reload the page. Click a request to `localhost:8787` to see its status and its **Response** (the API's message).
4. **Phone size**: press Ctrl+Shift+M (Mac: Cmd+Shift+M) and pick a phone, or type width 390. The app must work at 390 px and at 1280 px.

## Check the React version

```sh
npm ls react react-dom
```

The app's copies must be the same version (19.3.0). Today `npm ls` also prints `react@19.3.1 ... invalid` lines for a copy at the root of `node_modules`; the web build still bundles one React and works. The real test is the browser: no error #527 in the console and `node e2e/booking.e2e.cjs` prints `errors []`.

## Run tests

All platform tests (database must be running, RUNBOOK steps 4–5):

```sh
npm test
```

One test file:

```sh
cd shared && node --test src/smart.test.ts
```

One test by name (part of its title), for example the expiry test:

```sh
cd api && node --test --test-name-pattern="expired" test/inventory.test.ts
```

Success: `ok 1 - an expired hold frees its seats and can no longer be confirmed` and `# fail 0`.

Type check the app:

```sh
npm run typecheck -w app
```

Success: no output and no error.

Browser test of the whole booking flow (API on 8787, website on 8081), from `platform/app`:

```sh
node e2e/booking.e2e.cjs /tmp
```

The new commands `npm run test:unit`, `test:integration`, `test:e2e`, `test:a11y`, `test:load` and `test:all` are added by the QA agent in task T-022. See [TESTING.md](TESTING.md).

## Take a screenshot with Playwright

Useful to show what the page looks like, or to send to an AI. From `platform/app` (Playwright must be installed; see [TESTING.md](TESTING.md)):

```sh
node -e "require('playwright').chromium.launch().then(async b=>{const p=await b.newPage({viewport:{width:390,height:844}});p.on('console',m=>console.log('console',m.type(),m.text()));await p.goto(process.argv[1]);await p.waitForTimeout(3000);await p.screenshot({path:process.argv[2],fullPage:true});await b.close()})" http://localhost:8081/cinemas /tmp/cinemas.png
```

This opens the page at phone size (390 × 844), prints any console messages, and saves a full-page picture to `/tmp/cinemas.png`. Change the address and file name as needed; use `width:1280,height:900` for desktop.

## Still stuck?

1. Write down: what you did, what you expected, what happened, the exact error text.
2. Ask an AI with that text: "Act as the qa-tester agent in .claude/agents/qa-tester.md. Reproduce this problem and file it on docs/TASKS.md: <paste>".
3. Add the fix to this table once it is known.
