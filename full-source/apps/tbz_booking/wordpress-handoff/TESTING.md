# Reproduce TBZ integration checks

Use a disposable WordPress installation with an InnoDB database. The tests make demo bookings and save fictional chart records. The inventory test also advances the expiry of all held test records directly in the isolated database.

1. Install WordPress with its HTTP listener at `http://127.0.0.1:3087`, and mount or install the `tbz-booking` plugin. Activate it.
2. Create an administrator and a separate editor. Save a new WordPress **page** as a draft with a Shortcode block containing `[tbz_booking]`. Record its numeric page ID. Use a fresh draft when rerunning the booking test because tests confirm seats.
3. Create `/tmp/tbz-wordpress-pilot/accounts.json` with file permissions 600. The shape is shown below. Use only disposable credentials and keep this file outside Git.

    ```json
    {
      "admin": { "login": "<test admin>", "password": "<test password>" },
      "editor": { "login": "<test editor>", "password": "<test password>" },
      "page": 4
    }
    ```

4. The expiry check expects the MariaDB container to be called `tbz-pilot-db`, with `MARIADB_DATABASE`, `MARIADB_USER` and `MARIADB_PASSWORD` set in that container and `wp_` as the WordPress SQL prefix. Adapt the local test fixture if your setup differs. Install Playwright and provide Chromium at `/usr/bin/chromium` or update the launcher path in the test copy.
5. Run `node tests/demo-inventory.cjs` and `node tests/layout-library.cjs`. The chart test uses a new screen ID each time and creates test data in its disposable WordPress environment.

On an isolated WordPress fixture configured with `WP_ENVIRONMENT_TYPE=staging`, run the inventory suite with `TBZ_TEST_STAGING=1 node tests/demo-inventory.cjs`. This adds the administrator reset checks and 20 four-seat booking and reset cycles. The default expectation is that reset is disabled.

For offline chart checks, run `python data/operator-intake/validate_seat_layout.py path/to/chart.csv` with a completed copy of the TBZ seat-layout template. Treat the validator as a structural check alongside the operator’s original chart and reviewer sign-off.

## 0.7.17: fast first paint, instant seat map, zoomable seats (G-03, G-10)

Plugin **0.7.17** keeps the 0.7.16 API, PHP routes, the staging-only rule and the upload size (under 2 MB). [`TBZ-Booking-Preview-0.7.17.zip`](releases/TBZ-Booking-Preview-0.7.17.zip): SHA-256 `e3137729a46d3613000a943d8a3b1399b18668fa6fcba5b501e3398c925b4f9a`, 1,811,497 bytes. Install it like 0.7.16 (**Plugins → Add New → Upload Plugin → Replace current with uploaded**); rollback is the 0.7.16 ZIP.

What to try on staging (`/tbz-app/`, on a phone over mobile data):

1. Open the home page, a film and a show from a fresh tab: the page appears in about a second, before the app has finished loading, and nothing jumps when the app takes over. Tap a seat straight away: it stays selected.
2. **Seats** on a phone: the whole hall fits first; **+** (or a two-finger pinch) zooms until every seat is at least 44 × 44 px, and the map pans. **−** zooms back. A tap selects at any zoom.
3. Switch to Telugu: the zoom buttons are read out in Telugu by TalkBack/VoiceOver; seats are still read as "Row F seat 7, classic, checked".

## 0.7.16: faster booking path with a review step (G-02, G-01, G-03, G-13, G-19)

Plugin **0.7.16** keeps the 0.7.15 API, the staging-only rule and the upload size (under 2 MB). [`TBZ-Booking-Preview-0.7.16.zip`](releases/TBZ-Booking-Preview-0.7.16.zip): SHA-256 `b1b94fdcb3eb16acbd5d83e70f5a026bed0511a02bb8c5d64be0d89895c8d77d`, 1,803,006 bytes. Install it like 0.7.15 (**Plugins → Add New → Upload Plugin → Replace current with uploaded**); rollback is the 0.7.15 ZIP.

What to try on staging (`/tbz-app/`, phone and desktop):

1. **Home**: search box at the top (opens /search), a featured film with a large poster and its colour, and its **Next shows**. Tap a time: you land on that show's seat map.
2. **Seats**: tap seats or **Best seats for me**; the bar at the bottom shows the seats and the total from the first tap. **Continue** holds the seats and opens **Review your booking**: seats, price per tier, no booking fee, total, cinema, time and the rules (demo, no payment, no account). **Confirm demo booking** gives the ticket; **Change seats** releases them at no cost.
3. **Loading** shows grey placeholders (skeletons), not spinners. **Errors** say what happened in plain English or Telugu and offer one button that fixes it (for example "Choose other seats" when someone took a seat first).

## 0.7.15: plugin ZIP under 2 MB (B-008)

Plugin **0.7.15** is 0.7.14 in a smaller package: [`TBZ-Booking-Preview-0.7.15.zip`](releases/TBZ-Booking-Preview-0.7.15.zip) is **1.77 MB** (1,773,947 bytes) instead of 5.08 MB, so it uploads on hosts that allow 2 MB uploads. Nothing else changed: same app (Telugu and English, 3D seat view, every screen), same API, same staging-only rule as 0.7.14. The app now carries only the ten font weights it uses, as WOFF2 web fonts (Inter with Latin and the symbols the app shows; Noto Sans Telugu complete). SHA-256 `b1c3ab9885af46f2b8050a33de8443fe0f3bbf0d352a985a22a45ce0dbca8536`.

Install it like 0.7.14: **Plugins → Add New → Upload Plugin**, choose the 0.7.15 ZIP, **Install Now**, then **Replace current with uploaded**. **Plugins** then shows *TBZ Cinema Booking Preview 0.7.15*. If 0.7.14 was never installed, follow [How to switch the app on for staging](#how-to-switch-the-app-on-for-staging) below. Rollback: the [0.7.13 ZIP](releases/TBZ-Booking-Preview-0.7.13.zip) (or 0.7.14 where uploads up to 6 MB are allowed).

### If the upload fails: `upload_max_filesize`

WordPress says *"The uploaded file exceeds the upload_max_filesize directive in php.ini"* when the ZIP is bigger than the host allows.

1. **See the limit.** **Tools → Site Health → Info → Media Handling → Max size of an uploaded file** (also shown under **Media → Add New** as "Maximum upload file size"). 0.7.15 needs at least 2 MB.
2. **Upload without the browser limit.** Unzip `TBZ-Booking-Preview-0.7.15.zip` on your computer. In the host's **File Manager** (Hostinger: **hPanel → Websites → (the staging site) → File Manager**) or with **SFTP**, open `wp-content/plugins/` of the staging site, delete or rename the old `tbz-booking` folder, and upload the unzipped `tbz-booking` folder (or upload the ZIP there and use the file manager's **Extract**). Then open **Plugins**: it shows *TBZ Cinema Booking Preview 0.7.15*; activate it if needed. Visit any page once so the upgrade runs.
3. **Or raise the limit** in hPanel → **Advanced → PHP Configuration → PHP options**: set `upload_max_filesize` and `post_max_size` to 8M or more (only on the staging site if you prefer).

CI (Booking QA, job `wordpress-app`) fails if the newest release ZIP is larger than 1.9 MB (1,992,294 bytes; the owner's staging allows 2M = 2,097,152 bytes), so a future release cannot grow past this limit unnoticed.

## 0.7.14: security and reliability fixes (review T-031)

Plugin **0.7.14** fixes the review findings M-1, M-2, M-3 and L-1 to L-5 in the WordPress plugin. The app also carries the app fixes M-4 to M-7 and L-7 to L-9 (rebuilt in B-007). Install it like 0.7.12 below, choosing [`TBZ-Booking-Preview-0.7.14.zip`](releases/TBZ-Booking-Preview-0.7.14.zip) and **Replace current with uploaded**; **Plugins** then shows *TBZ Cinema Booking Preview 0.7.14*. The first visit after the upload upgrades the tables (one new table, `wp_tbz_v2_rate`); for a few seconds the app may say it is being updated. Keep the [0.7.13 ZIP](releases/TBZ-Booking-Preview-0.7.13.zip) as the rollback point.

**Important: the app now runs only on a staging site.** WordPress tells the plugin what kind of site it is (its *environment type*). On `staging`, `development` or `local` the app and its API are on. On a `production` site (the WordPress default) they start **switched off**: `/tbz-app/` shows "The TBZ demo booking app is switched off on this site" and the `tbz/v2` API answers 403 `disabled`. This stops the demo from appearing on the live site by mistake.

### How to switch the app on for staging

1. **Check what WordPress thinks the site is.** Log in to the staging site's WordPress admin and open **Tools → TBZ Booking App**. The row **Environment** shows `staging` or `production`. Hostinger's staging tool normally marks the copy as `staging`. If it says `staging` and **TBZ Booking App (demo)** says *Switched on*, nothing else is needed: open `/tbz-app/`.
2. **If it says `production` on the staging copy, choose one of these:**
   - **Recommended (marks the whole copy as staging):** in Hostinger **hPanel → Websites → (the staging site) → File Manager**, open `public_html/wp-config.php` of the staging copy (not the live site). Above the line `/* That's all, stop editing! */` add
     `define( 'WP_ENVIRONMENT_TYPE', 'staging' );`
     and save. Reload **Tools → TBZ Booking App**: **Environment** shows `staging` and the app is switched on. Never add this line to the live site's `wp-config.php`.
   - **Or switch it on by hand:** on **Tools → TBZ Booking App**, tick *I understand this publishes a demo booking app (fictional films and shows, no payment) on this production site* and select **Switch on TBZ Booking App (demo)**. Only an administrator can do this (the button is protected by a security token). **Switch the app off** turns it off again.
3. **Check:** `https://<staging>/tbz-app/` shows the app with the demo banner and `https://<staging>/wp-json/tbz/v2/health` shows `"enabled":true`.

**Also new in 0.7.14**

- **Abuse protection (M-1).** Each visitor IP address may make 20 seat holds, 30 confirmations and 30 releases per minute. After that the API answers 429 `rate_limited` with `Retry-After` (the app shows its usual "try again" error). The plugin uses the connection's address (`REMOTE_ADDR`) only and ignores `X-Forwarded-For`. If the site sits behind a proxy or CDN that the host does not already resolve (all visitors then share one address), a developer can add a filter `tbz_v2_client_ip` in a small mu-plugin; the limits can be changed with the filter `tbz_v2_rate_limit`.
- **Safe upgrades (M-3).** After a ZIP upload the table upgrade runs once, under a database lock. Other visitors at that moment get "being updated" (503 with `Retry-After`) from the app and API instead of an error page; the rest of the site is unaffected. If the upgrade fails, the reason appears on **Tools → TBZ Booking App** and it is retried at most once an hour (immediately when an administrator opens the admin).
- **Deactivate and delete (L-2, L-3).** Deactivating removes `/tbz-app/` and keeps the data (for rollback). **Deleting** the plugin from **Plugins** removes all its tables (`wp_tbz_v2_*` and the earlier 0.7.x `wp_tbz_*` tables), its options, its WP-Cron events and the app copies in `wp-content/uploads/tbz-app/`. Copies made by older versions are removed automatically.
- **Smaller fixes.** An unknown show's seat list answers 404 (L-5); the cinema search runs as one prepared query (L-1); in a sub-folder or with plain permalinks only the exact app base path is rewritten (L-4).

**Roll back to 0.7.13** by uploading its ZIP with **Replace current with uploaded**. 0.7.13 ignores the new table and is on regardless of the environment type.

## 0.7.13: My bookings and QR ticket

Plugin **0.7.13** is 0.7.12 with a rebuilt app (task T-032). Install it the same way as 0.7.12 below, choosing [`TBZ-Booking-Preview-0.7.13.zip`](releases/TBZ-Booking-Preview-0.7.13.zip); **Plugins** then shows *TBZ Cinema Booking Preview 0.7.13*. The PHP code, the `tbz/v2` API and the tables are unchanged, so upgrading from 0.7.12 (or 0.7.11) needs no other step. Keep the [0.7.12 ZIP](releases/TBZ-Booking-Preview-0.7.12.zip) as the rollback point.

What is new, and what to check on a computer and a phone:

- After **Confirm**, the ticket shows a **QR code** (it encodes `TBZ:<reference>`) and the line *Saved on this device*. The ticket still says *Demo ticket, not valid for entry*.
- The header has **My bookings** next to **Cinemas** (`/tbz-app/bookings`). It lists the bookings made in this browser, upcoming first and past below. Reloading the page keeps them.
- Tapping a booking opens its ticket at `/tbz-app/ticket/<reference>` with the QR code. The ticket is read from the browser's storage, not from the API, so it still opens if the site's API is unreachable once the page has loaded.
- On the web the ticket shows a tip to use **Add to Home Screen**. **తెలుగు** shows My bookings in Telugu.

Limits: bookings are kept per browser (localStorage). Clearing site data, a private window or another device shows an empty list. Opening the site with no connection at all needs the offline web app (PWA), which comes later.

## Install 0.7.12 on staging (new booking app)

Plugin **0.7.12** runs the new TBZ booking app inside WordPress. No Node server is needed. The app runs at `/tbz-app/` and inside any page that has the shortcode `[tbz_booking_app]`. It covers home, films, the cinema directory (every cinema opens a seat map), each show with its live seat map, best seats, a 7-minute hold, confirm, ticket, and Telugu and English. **Demo only:** the films, shows and seat maps are fictional or illustrative. No payment is taken and bookings are demo references. The earlier `[tbz_booking]` preview, the staging pilot, the box office and Razorpay Test Mode work as they did in 0.7.11.

Requirements: WordPress 6.0 or newer, PHP 7.4 or newer (tested on 8.3), MySQL or MariaDB with InnoDB (the default), and WordPress installed at the domain root (for example `https://staging.example.com/`, not `/blog/`; see "Known limits").

1. **Record the rollback point.** In **Plugins**, note the installed TBZ version (0.7.11). Keep [the 0.7.11 ZIP](releases/TBZ-Booking-Preview-0.7.11.zip) at hand.
2. **Upload.** Go to **Plugins → Add New → Upload Plugin**, choose [`TBZ-Booking-Preview-0.7.12.zip`](releases/TBZ-Booking-Preview-0.7.12.zip) and select **Install Now**. If 0.7.11 is installed, select **Replace current with uploaded**. Then activate the plugin if it is not already active. Check that **Plugins** shows *TBZ Cinema Booking Preview 0.7.12*. The SHA-256 is recorded in the latest checkpoint of [TBZ-Session-Handoff.md](TBZ-Session-Handoff.md).
3. **Refresh the links.** Go to **Settings → Permalinks** and select **Save Changes** without changing anything. Any option other than *Plain* gives shareable links such as `/tbz-app/movie/…`. With *Plain*, the app still opens at `/?tbz_app=/`.
4. **Create the page.** Go to **Pages → Add New**. Add a *Shortcode* block with `[tbz_booking_app]`. Give the page a title such as "Book tickets" and **Publish** (or keep it as a draft and use **Preview**). Options: `[tbz_booking_app height="900px"]`, `[tbz_booking_app route="/cinemas"]`, `[tbz_booking_app link="no"]`.
5. **Check it.** **Tools → TBZ Booking App** shows the app address, the permalink mode and the demo data. Expect *1494 cinemas, 1741 screens, about 990 upcoming demo shows (through <date 3 days ahead>, refreshed daily)*. Then check, on a computer and a phone:
   - The page shows the app with the yellow demo notice. **Open the booking app full screen** opens `/tbz-app/`.
   - **Book tickets** → a film → a show. The seat map loads. Choose **3**, then **Best seats for me**, **Hold** (a 7-minute countdown starts), **Confirm**. A reference like `TBZ-1A2B3C4D5E` appears.
   - Open the same show in a second browser or on a phone. A seat held in one appears taken in the other within about 5 seconds.
   - **Cinemas** → search "ravi" → **Ravi Theatre** → **Seat map** opens seats (not the government link). Reloading the page keeps you on the same screen.
   - **తెలుగు** switches the app to Telugu.
   - Optional API check: `https://<staging>/wp-json/tbz/v2/movies` returns six demo films.
6. **Data.** Demo shows are created for today and the next 3 days (India time) and renewed daily. They are renewed by WP-Cron and also on the first visit of the day, so they never run out. **Tools → TBZ Booking App → Free all demo seats** clears demo holds and bookings from the seat maps. **Switch the app off** stops the app and its API without deactivating the plugin.

**Roll back to 0.7.11.** Go to **Plugins → Add New → Upload Plugin**, choose `TBZ-Booking-Preview-0.7.11.zip` and select **Replace current with uploaded**. The 0.7.11 plugin ignores the new `wp_tbz_v2_*` tables and the two `tbz_v2_*` WP-Cron events. `/tbz-app/` and the `[tbz_booking_app]` shortcode stop working, so unpublish that page or switch it to draft. Everything from 0.7.11 keeps its data. Uploading 0.7.12 again restores the app with the same demo bookings. This roll back and forward was tested automatically.

**Known limits (0.7.12).** Live seat updates use polling every 5 seconds, because PHP hosting cannot hold server-sent event connections open. With *Plain* permalinks a reload of a deep link inside the full-screen app shows a "not found" page. Open `/?tbz_app=/` again or switch to pretty permalinks. For WordPress in a sub-folder, pretty permalinks are required (the app files are re-based into `wp-content/uploads/tbz-app/`). The API is public, like any demo booking site. Anyone can hold demo seats, and holds end after 7 minutes. Full-page cache plugins must not cache `/tbz-app/` or `/wp-json/tbz/v2/`. The plugin sends `no-cache`/`no-store` headers, but check the cache plugin's exclusions if seats look stale. The 3D seat view arrives with the next rebuild of this ZIP (`cd platform && npm run build:wp-plugin`).

### Automated 0.7.12+ check (disposable WordPress)

`bash tests/integration/platform-v2/run.sh [ZIP]` (Docker, Node 22, `platform/node_modules`; default ZIP 0.7.18, version read from the file name) installs the exact ZIP into WordPress 6 + PHP 8.3 + MariaDB 10.11 with `WP_ENVIRONMENT_TYPE=staging`. It first installs 0.7.11 and upgrades to 0.7.12 the way the owner does. It then checks every `tbz/v2` route and 100 simultaneous holds on one seat (exactly one winner), and confirms 40 overlapping group holds share no seat. It covers expiry (a seat reads as free, confirm returns 410, the WP-Cron sweep), idempotent confirm, SHA-256-only token storage and the daily show refresh. The app checks cover files, MIME types, cache headers, path traversal and the shortcode page. Playwright runs the booking flow (0.7.13: QR ticket, then My bookings after a reload and the saved ticket), cinema → seat map, deep-link reload, live polling, the shortcode iframe and Telugu. The run then switches to plain permalinks and books through `/?tbz_app=/`, and finally rolls back to 0.7.11 and forward again. 0.7.14 adds: 20 parallel requests during the upgrade (no 500, 503 with `Retry-After` while upgrading), the 21st hold from one IP within a minute gets 429 (and the 31st confirm or release), unknown show seats 404, a production-mode block (holds, confirm, release and reads 403 `disabled`, `/tbz-app/` switched off until the option is set), and at the end deactivation (rewrite rule gone) and deletion (no `wp_tbz_*` tables, `tbz` options, cron events or uploads copies left). `node tests/integration/platform-v2/layout-parity.mjs` checks that the PHP seat-layout port matches `platform/shared/src/layout.ts` for every capacity up to 1,450 seats. Both run in CI in the Booking QA workflow (job `wordpress-app`).

## 0.7.19 startup and graphics recovery

Upgrade the main booking plugin to 0.7.19 and keep the 0.7.18 Demo Hall plugin active. A startup failure displays the browser's error and Reload booking. If the graphics context fails during the preview, the screen displays the error and preserves textual seat facts and a close control. The Apple mobile path initializes graphics on demand and uses the first Real Hall tier.

When investigating a reported conflict, compare the full-screen `/tbz-app/` route with the WordPress page that embeds the booking shortcode. The full-screen route uses the booking plugin's own HTML and scripts. Compare Theater Catalog enabled and disabled on a staging copy if the behavior differs on the same iPhone. Record the visible error, affected URL, and iOS version.

## 0.7.18 Real Hall staging packages

Run `npm run build:wp-plugin -- --version 0.7.18 --demo-hall --out <release-directory>` from `platform/`. The command writes the booking plugin ZIP and a separate demo hall ZIP. Install and activate both plugins. The companion supplies a same-site asset URL for the synthetic hall and keeps the archives individually under the standard PHP 2 MiB upload limit.

In the demo, open an upcoming **TBZ IMAX Hyderabad (demo)** show, select a seat, and tap **View from seat**. The viewer should progress past the still into the splat canvas. Set `WP_HALL_ASSETS=installed` when running the WordPress Playwright Real Hall test against both installed ZIPs. This checks the actual file responses from the companion.

## Acceptance on Hostinger staging

Use the private [Hostinger staging site](https://staging.tfibuzzzone.com/). Confirm the WordPress container reports `WP_ENVIRONMENT_TYPE=staging` and record the current plugin version, deployable ZIP checksum, and a rollback reference before replacing the plugin. Keep the production WordPress.com site outside this test.

1. Verify the installed version in Plugins. Open the [existing booking draft](https://staging.tfibuzzzone.com/wp-admin/post.php?post=6&action=edit), check that it contains `[tbz_booking]` and remains a draft, and check its preview on desktop and mobile at normal and enlarged text sizes.
2. Use the fictional show to exercise selection, a competing hold from a second reviewer, release, expiry, and confirmation after a reload. Use the administrator reset for that show and check it restores confirmed seats while preserving held seats and preset blocks. Keep the disposable integration scripts above on an isolated test database. Their forced expiry step updates test records directly.
3. In **Tools → TBZ Seating Charts**, test private CSV import, review, and layout pinning. When an operator supplies a current chart and test allocation, use the reviewed chart and operator show reference for the real pilot rehearsal on staging.
4. Assign a [separate customer tester](TBZ-Operator-Pilot-Intake.md#customer-checkout-on-staging). Run the [hosted Razorpay Test Mode flow](TBZ-Operator-Pilot-Intake.md#razorpay-hosted-test-mode-on-staging) and record the provider payment reference, captured amount, show, pinned layout and allocated seats. Reload the customer receipt and verify the same ticket reference with the operator's box office. Record the operator's verification reference and date.
5. Repeat with unpaid, failed, duplicate and late outcomes. Confirm an expired capture cannot issue a ticket, a repeat of a valid payment cannot issue a second ticket, and a provider refund is reflected in reconciliation and ticket verification. A manually reconciled sandbox transaction and an automated refund flow each need their own verification evidence.

Record results and remaining blockers in the session handoff. Keep credentials and personal details out of the evidence. Record physical Android and iOS results using the [native device checks](https://github.com/tfibuzzzone-star/tbz_booking/blob/development/native-mobile/mobile/README.md#device-acceptance). Keep live sales disabled until separately approved.

## Shared mobile staging

WordPress plugin 0.7.6 registers the mobile endpoint and pairing screen when `WP_ENVIRONMENT_TYPE=staging`. Keep the existing HTTPS `basic_auth` protection on the staging site, including the WordPress REST URL. In the staging Caddy site's existing `reverse_proxy` block, strip the edge login header before the request reaches WordPress.

```caddyfile
reverse_proxy wordpress:80 {
    header_up -Authorization
}
```

Apply that directive to the current upstream block and preserve its other settings. Caddy authenticates the HTTPS browser login. WordPress receives the short-lived pairing in `X-TBZ-Mobile` and the seat attempt key in `X-TBZ-Hold`. If request headers are logged in the proxy or upstream, redact both custom headers and `Authorization`.

Use **Tools → TBZ Mobile Preview** as a staging administrator to pair the app with the existing `[tbz_booking]` draft. Verify requests with a missing browser login receive 401 and requests with only the correct browser login receive 403. Verify the pairing expires or stops working after rotation or revocation. Complete cross-device acceptance from the [shared staging checklist](../mobile/README.md#shared-staging-demo).

For the disposable local integration suite, install the native npm dependencies and set `TBZ_TEST_STAGING=1 TBZ_TEST_MOBILE=1` when running `tests/demo-inventory.cjs`. The suite runs the same native transport against the disposable site. To exercise actual Caddy Basic Auth in that fixture, set `TBZ_TEST_MOBILE_PROXY` to the local test proxy configured with the synthetic browser credentials in the suite.

## Hosted payment fixture

For the hosted-payment scenario, use a fresh isolated WordPress database, set its environment to `staging`, and install `tests/fixtures/razorpay.php` as a must-use plugin in that installation only. Give the test WordPress process `TBZ_RAZORPAY_TEST_KEY_ID=rzp_test_Fixture` and `TBZ_RAZORPAY_TEST_KEY_SECRET=test-fixture-only`. The fixture intercepts Razorpay HTTP calls. Run `TBZ_TEST_RAZORPAY=1 node tests/layout-library.cjs` with the fixture accounts above. The fixture checks the link body, repeated preparation, unpaid status, late capture rejection, idempotent capture verification, and ticket lookup after a partial or full refund or provider outage. Refunded seats remain booked.

Run the same suite without the flag, fixture, or key variables to exercise the local simulation. Keep the fixture outside the deployed plugin and never use real payment credentials for this test.

## Operator box-office fixture

On a disposable staging WordPress site, create a subscriber for the test operator. Add an `operator` object with `login` and `password` for that test user to the permission-restricted `accounts.json`. Run `TBZ_TEST_BOX_OFFICE=1 node tests/layout-library.cjs`. Also set `TBZ_TEST_RAZORPAY=1` when using the hosted fixture. The suite checks the separate operator role, missing nonce, assigned show, repeat verification, access revocation and retained history. The hosted variant also checks verification before and after a refund. [Hostinger operator acceptance](TBZ-Operator-Pilot-Intake.md#operator-box-office-verification-on-staging)

The hosted fixture also opens a separate browser session and reconciles a saved test payment with no browser hold key. It checks the same ticket is returned on retry and that a released hold and refunded capture issue no new ticket. [Staging payment recovery walkthrough](TBZ-Operator-Pilot-Intake.md#recover-a-razorpay-test-payment)

The refund assertions cover explicit administrator consent, refusal for active or confirmed holds, and an interrupted provider response followed by a retry. The provider fixture reports how many refund requests it received and how many refunds it created. The retry must keep that second count at one.

## Separate customer checkout fixture

Alongside the administrator and editor, create distinct `customer` and `operator` accounts with `login` and `password` in the local fixture file. Run `TBZ_TEST_CUSTOMER=1 TBZ_TEST_BOX_OFFICE=1 node tests/layout-library.cjs` on staging. Add `TBZ_TEST_RAZORPAY=1` and the hosted fixture setup to cover payment. The customer test assigns a single show, checks nonces, access to other shows, unallocated seats, operator role separation and revocation. It confirms a booking, restores its receipt after a page reload, then passes the reference to the separate box-office account. [Hostinger walkthrough](TBZ-Operator-Pilot-Intake.md#customer-checkout-on-staging)

## Native pilot transport fixture

Use the separate customer and operator accounts and the hosted fixture settings above. Set `TBZ_TEST_NATIVE_PILOT=1 TBZ_TEST_CUSTOMER=1 TBZ_TEST_BOX_OFFICE=1 TBZ_TEST_RAZORPAY=1` when running `node tests/layout-library.cjs`. The test uses the app's transport to request the assigned show, hold and release seats, recover the browser attempt and verify a payment using the same staging reservation. It checks pairing rotation and expiry during a hold, recovery with a replacement for the same account and show, access to another show, the private cache header, a repeated verification and revocation. The operator records the result through the separate box-office account. The test supplies a local provider fixture and a loopback WordPress transport.
