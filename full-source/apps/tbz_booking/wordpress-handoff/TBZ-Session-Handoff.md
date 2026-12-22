# TBZ movie booking app · Checkpoint 2

4 December 2026 · Blueprint ready for owner review

## Project goal

TFI Buzz Zone is building a companion app for cinema tickets. The directory should cover every operating theatre and multiplex screen in Andhra Pradesh and Telangana. The foundation is WordPress on Hostinger. First release is for testing. Live sales follow verification of layouts, inventory and booking confirmation with participating operators.

The working structure is state → district → city, town or village → theatre → named screen → dated seating plan → section or level → row → group of seats between aisles → individual seat. Each show uses one exact layout version and has its own prices and seat availability. Historical bookings retain their original plan.

## This session

- Created [TBZ-WordPress-Hostinger-Blueprint.md](TBZ-WordPress-Hostinger-Blueprint.md) for owner review. It covers directory behavior, layout import and review, show-specific inventory, temporary seat holds, expiry, competing checkout requests and operator confirmation. Mobile web first and a five-minute test hold are proposed choices.
- Created this updated handoff in `TBZ-Session-Handoff.md`.
- Rechecked public sources for the five existing leads. Added Ramesh Theatre’s CBC ID and found a possible CBC match for JM Cinemas. Reviewed the YSR district entries for those named leads and the Hyderabad sources for Prasads. Present-day district boundaries and a complete district inventory remain open. No internal TBZ venue IDs have been assigned.
- Coverage stands at **5 venue leads, 1 screen identified in a public source and 0 layouts verified by an operator**. The one named screen is Prasads Screen 1. A full roster and current operating status are still pending. Operator contacts, accounts created and deployments are all at zero.

## Venue leads and unresolved facts

| Place and venue | Recorded facts and external IDs | Open items |
| --- | --- | --- |
| Kadapa, Andhra Pradesh · Ravi Theatre | CBC lists YSR district, ID `TH20140009790` and 464 reported seats. | Current operating status, street address, locality, PIN, named screens, licence capacity and layout. |
| Kadapa, Andhra Pradesh · Ramesh Theatre | CBC lists YSR district, ID `TH20140002431` and 725 reported seats. BookMyShow lists Urlagattu Podu, Ganagapeta, PIN 516001. | Confirm that both listings identify the same current venue, along with operating status, screen roster, licensed capacity and layout. |
| Kadapa, Andhra Pradesh · Mukta A2 Cinemas, RSR Square Mall | BookMyShow lists R S Road, Dwaraka Nagar, PIN 516001. | Current operating status, external venue ID, named rooms, licensed capacities and layouts. |
| Kamalapuram, Andhra Pradesh · JM Cinemas (Pradeep Theatre) | BookMyShow lists Khajipeta Kamalapuram Road, PIN 516289. CBC lists Pradeep Picture Palace in Kamalapuram under YSR district, ID `TH20140005357`, with 408 reported seats. | Confirm the possible match before attaching the CBC ID or 408 seats to JM Cinemas. Check the current administrative district, operating status, screens, capacities and layouts. |
| Hyderabad, Telangana · Prasads Multiplex | BookMyShow lists IMAX Road, NTR Marg, Khairtabad, PIN 500063. Hyderabad Theatres reports 364 seats in 13 rows for Screen 1 and dates its own check to 19 November 2026. | Confirm current operating details and administrative district, the full screen roster, licensed capacities, exact printed seats, aisle positions and current maps with the operator. |

The capacity figures above come from public listings. Keep them separate from licensed capacity and verified seat counts. Directory addresses are leads awaiting operator confirmation. The Kamalapuram match is the unresolved identity question found this session.

## Sources reviewed 4 December 2026

- Government directory for the Ravi, Ramesh and possible Pradeep records. [Central Bureau of Communication cinema directory](https://cbcindia.gov.in/hi/digital_cinema/)
- Public address and venue-name leads for Ramesh, Mukta A2, JM Cinemas and Prasads. [BookMyShow Kadapa](https://in.bookmyshow.com/kadapa/cinemas), [BookMyShow Prasads](https://in.bookmyshow.com/cinemas-list/prasads/hyderabad/prsd)
- Third-party Screen 1 information. [Hyderabad Theatres, Prasads Screen 1](https://www.hyderabadtheatres.com/screen/prasads-multiplex-screen-1/)
- The Form-B application checklist calls for a blueprint showing screen count and seating capacity. [Telangana TS-iPASS](https://ipass.telangana.gov.in/Information.aspx/UI/TSIPASS/UI/TSIPASS/UI/TSiPASS/Downloads.aspx)
- Platform references used in the blueprint. [WordPress plugin tables](https://developer.wordpress.org/plugins/creating-tables-with-plugins/), [WordPress REST endpoints](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/), [Hostinger staging](https://www.hostinger.com/support/5720286-how-to-create-a-wordpress-staging-environment-in-hostinger/), [Hostinger scheduled jobs](https://www.hostinger.com/support/1583465-how-to-set-up-a-cron-job-at-hostinger/)

## Next unfinished action

Review the draft with the owner before development. Confirm the first test scope, Ravi’s listing wording, the proposed hold duration and the first operator pilot. Following review, confirm the first operator’s screen roster and request a current box-office chart or export for one room. The statewide directory, booking database, inventory agreements and deployment are pending.

In the next session, record the date, districts and IDs checked, files changed, source links, unresolved facts, the three coverage counts and the next unfinished action.

## Checkpoint 3 · Development started · 4 December 2026

The owner asked to start development and see the draft. **TBZ Cinema · Booking Preview** now runs on port 3000 in the private Cloud workspace. [Open the working draft](https://5e421e5ac4408191bf45fb602762cc6a--3000--preview.chatgpt.site/).

- The searchable preview lists the same five venues, with Andhra Pradesh and Telangana filters. Ravi shows its reported 464 seats and CBC ID `TH20140009790` with seat selection unavailable. No new districts or source IDs were processed. Coverage is still five venue leads, one screen identified in a public source and zero operator-verified layouts.
- The fictional cinema demonstrates two show-specific floor plans, finding four consecutive seats within one aisle block, a five-minute hold, expiry, manual release and a simulated booking. Demo seat state resides in the browser page and resets on reload. No customer information or payment is collected.
- Source files live under `tbz/`. The WordPress package is [TBZ-Booking-Preview-0.1.0.zip](TBZ-Booking-Preview-0.1.0.zip). Its shortcode is `[tbz_booking]`. The Cloud preview serves the same template and assets. Desktop and mobile browser checks passed for the interaction flow. WordPress installation and theme compatibility still need verification on staging.
- Next unfinished item is to install and check the preview on a designated Hostinger WordPress staging site. Then implement server-side booking tables and hold transactions in a test environment, and secure the first operator's current chart and inventory agreement before any live booking work.

## Checkpoint 4 · WordPress draft installed · 4 December 2026

- Installed and activated TBZ Cinema Booking Preview 0.1.0 on the owner's connected WordPress.com site, `tfibuzzzone.com` (site ID 258869191).
- Created and read back [TBZ Cinema Booking Preview](https://tfibuzzzone.com/wp-admin/post.php?post=9082&action=edit), page ID 9082, as an unpublished draft containing the `[tbz_booking]` shortcode. The editor's Preview opens the page for a signed-in reviewer. The saved draft and plugin activation were verified through WordPress; the owner still needs to review the theme-rendered page.
- Requested native staging for this site. WordPress refused the request on the current Premium plan. Its plan catalogue lists staging on Business and Ecommerce. No plan change or separate site was made.
- Next unfinished action is to review the installed draft and establish a staging environment once a staging-capable plan or a separate authorized environment on the intended domain is available. Venue lead and layout counts remain at five and zero, respectively, with one named screen identified from a public source.

## Checkpoint 5 · Statewide theatre directory draft · 4 December 2026

- Captured the entire Andhra Pradesh and Telangana sections of the Central Bureau of Communication cinema directory. The two sections contained 1,730 unique source IDs (serials 3–1,348 and 7,675–8,058). Assigned 212 records to the other state where the area clearly identified it, while preserving the original source headings.
- The WordPress directory contains 1,492 provisional listing groups, with 1,033 in Andhra Pradesh and 459 in Telangana. These are leads, including possible duplicates, renamed and closed theatres, and older district labels. The grouped government records include 340 with an identifiable screen number. Prasads Screen 1 is a separate specialist-source lead. Operator-confirmed seating charts and active operator inventory remain at zero.
- Cross-checked 10 listings with BookMyShow, covering Kadapa/Kamalapuram, Vijayawada, Visakhapatnam, Tirupati, Hyderabad, Karimnagar and Warangal. This is public listing evidence. The Kamalapuram JM Cinemas versus Pradeep Picture Palace match remains unresolved. The YSR district portal places Kamalapuram Mandal in YSR Kadapa, and the Hyderabad district portal places Khairatabad in Hyderabad. Other historical area assignments need locality-by-locality reconciliation.
- Deployed plugin version 0.2.0 to the existing [unpublished TBZ WordPress draft](https://tfibuzzzone.com/wp-admin/post.php?post=9082&action=edit). Desktop and mobile tests covered paging, state and source-area filters, search by PIN and directory ID, grouping INOX GVK’s six source records in Telangana, Ravi’s pending seat map, and the fictional booking demo.
- Created [TBZ-Theatre-Directory-Draft.csv](TBZ-Theatre-Directory-Draft.csv) and [TBZ-District-Verification-Queue.csv](TBZ-District-Verification-Queue.csv) with all 28 Andhra Pradesh and 33 Telangana districts queued. The source extraction and build inputs are under `tbz/data/`. The updated installable package is `TBZ-Booking-Preview-0.2.0.zip`.
- Next unfinished action is the first operator verification pass in YSR Kadapa. Resolve duplicate and renamed venue identities, record source dates and verified current districts, confirm closures and operating status, then request the named screen roster and one current chart. No operator has been contacted this session.

Sources checked 4 December 2026. [CBC cinema directory](https://cbcindia.gov.in/hi/digital_cinema/), [BookMyShow Kadapa](https://in.bookmyshow.com/kadapa/cinemas), [YSR Kadapa revenue mandals](https://kadapa.ap.gov.in/revenue-mandalss/), [Hyderabad district revenue divisions](https://hyderabad.telangana.gov.in/revenue-divisions/), [Andhra Pradesh district register](https://igod.gov.in/sg/AP/E042/organizations), [Telangana district register](https://www.telangana.gov.in/about/districts/), [RBI notice on Markapuram and Polavaram](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13368)

## Checkpoint 6 · Server-side booking pilot · 4 December 2026

- Implemented an authenticated WordPress booking demo using InnoDB transactions. Editors reviewing draft 9082 can hold one to four fictional seats for five minutes, release them or confirm a simulated booking. Conflicting holds leave the whole group unchanged. WordPress issues one reference per confirmed attempt, and the browser can recover the same active hold after reload.
- Tested the plugin in an isolated WordPress 7.1.5 and MariaDB 11.4 instance with two separate editor sessions. Checks passed for authorization, a same-seat race, all-or-nothing group holds, request retries, release, expiry, independent show inventory and reload recovery. The standalone mobile demo also passed locally.
- Added the District showtime listing for Ravi A/C 4K Laser Dolby Atmos in Maria Puram, Kadapa, PIN 516001. District listed shows for 4–6 December. The government record is TH20140009790. The operator must still confirm the screen roster, licensed capacity and seating chart. The directory remains at 1,492 provisional listings and now has 11 public listing cross-checks. Zero operators have supplied seating charts or inventory access. [District’s Ravi Theatre listing](https://www.district.in/movies/ravi-theatre-kadapa-CD1060495), [Central Bureau of Communication cinema directory](https://cbcindia.gov.in/hi/digital_cinema/)
- Prepared the [operator pilot intake](TBZ-Operator-Pilot-Intake.md), [seat-layout CSV template](TBZ-Seat-Layout-Template.csv), and an offline validator at `tbz/data/operator-intake/validate_seat_layout.py`. The validator accepted a fictional layout and detected duplicate positions and printed seat labels.
- Remaining dependencies for a live pilot include an operator contact, the current chart and test inventory or exclusive seat allocation, and a payment provider sandbox. Real operator confirmation, payment processing and ticket issuance are pending. WordPress.com staging still requires a staging-capable plan. No operator has been contacted, and no plan was changed.
- Installed plugin 0.3.1 and checked that WordPress page 9082 remains a draft. The hosted JavaScript files matched the tested files, and the hosted booking route rejected anonymous access. Authenticated end-to-end checkout was verified in the isolated WordPress instance.

## Checkpoint 7 · Layout review and pilot show drafts · 4 December 2026

- Installed TBZ plugin 0.4.0. Administrators can open [Tools → TBZ Seating Charts](https://tfibuzzzone.com/wp-admin/tools.php?page=tbz-seating-charts) to import UTF-8 CSV charts, review mapped geometry, download the exact source file as text and approve a dated version. The library preserves revised drafts and allows one approval per screen, effective date and chart type. Fictional test charts are kept separate from operator charts.
- An approved operator chart can be linked to a pilot show draft with an operator reference, India Standard Time showtime and test price. The show retains the exact associated layout ID when a newer version is approved. Pilot show drafts have sales disabled.
- Isolated WordPress and MariaDB browser checks passed for administrator permissions, source preservation, duplicate seat rejection, geometry and aisle display, capacity discrepancy review, approval conflicts, precise local showtime and retry handling, and show-to-layout version pinning.
- No theatre data or operating statuses were changed this session. The 1,492-lead directory still has zero operator-verified layouts. The owner’s plan remains WordPress.com Premium, so native staging is still blocked. First real pilot depends on receiving an operator chart, test show and sandbox access or exclusive allocation, and payment sandbox access. The booking page remains unpublished.

## Checkpoint 8 · Operator allocation checkout rehearsal · 4 December 2026

- Installed and activated plugin 0.5.0. Under [Tools → TBZ Seating Charts](https://tfibuzzzone.com/wp-admin/tools.php?page=tbz-seating-charts), an administrator can open an existing pilot show draft’s checkout rehearsal. It renders that show’s pinned operator chart and requires a recorded operator test allocation before offering seats.
- Test seats use stable section, row and position keys. Only the allocated seats can be held. The rehearsal reuses the existing transactional hold and confirmation engine in a separate test namespace. References have no admission value, and pilot rehearsal writes do not reach an operator system or a payment provider.
- Isolated WordPress 7.1.5/MariaDB 11.4 browser tests passed for chart import and approval, piloted layout versioning, admin access, rejecting unallocated seats, competing holds, reload recovery and test confirmation. The existing editor draft booking checks also passed after the engine was shared.
- The WordPress booking page 9082 stays unpublished. There are 1,492 provisional listings and zero operator-verified charts. WordPress Premium still lacks native staging. Missing live dependencies are one operator’s dated chart, test show, allocation or sandbox connection, payment gateway sandbox, and actual operator-confirmed ticket issuance.
- The package is TBZ-Booking-Preview-0.5.0.zip. The portable Codex handoff includes this checkpoint. The previously verified tfi-buzz repository handoff branch is an older 0.4.0 snapshot. The hyphenated repository named tbz-booking still requires its full URL and access.

## Checkpoint 9 · Portable handoff resumed · 4 December 2026

- Reviewed the portable 0.5.0 handoff and verified the release ZIP's integrity. Started the standalone preview and checked that its main page, CSS, JavaScript and artwork return HTTP 200. JavaScript syntax checks passed for the booking, directory and rehearsal scripts. The WordPress integration suite was not rerun in this session.
- The public WordPress homepage returned HTTP 200. The editor for page 9082 redirected to WordPress sign-in. The draft and active plugin version are recorded in checkpoint 8 and await authenticated re-verification in this account. No WordPress writes were made.
- The archive contains the empty seat-layout template and the operator intake guide. It contains no completed operator chart, test-show record or test-seat allocation. The directory figures remain 1,492 provisional venue listings, 340 government records with a recognizable screen number, and zero recorded operator-verified charts.
- Rechecked Ravi Theatre's public listing for candidate venue TH20140009790. District still lists Maria Puram, Kadapa 516001. The listing has conflicting showtime text, so this check does not confirm an active show or operating status. [District's Ravi Theatre listing](https://www.district.in/movies/ravi-theatre-kadapa-CD1060495)
- The first unfinished step is to obtain the selected theatre's dated source chart, screen roster with licensed capacity, and one test show with sandbox access or a documented test-seat allocation. Ravi Theatre remains a candidate. No operator outreach was sent. A payment sandbox remains pending for an integrated pilot.

## Checkpoint 10 · Local WordPress verification and staging target · 4 December 2026

- Passed both 0.5.0 browser suites on a fresh isolated installation with WordPress 6.9.4, PHP 8.3.31, MariaDB 11.4.14, Chromium 156.0.8078.79 and Playwright 1.62.1. The demo inventory run covered admin and editor access, concurrent holds, atomic rollback, idempotent retries, release, expiry, independent show inventory and reload recovery. The seating charts run covered source preservation, approval, show pinning, administrator-only access, test allocation enforcement, conflicts and rehearsal confirmation. PHP lint passed for all five plugin PHP files. The disposable database and fixture accounts were removed after the run.
- Regenerated the directory and compared the bundled JavaScript and CSV to the handoff files byte for byte. All 16 catalogue tests also passed. Coverage is 1,492 provisional listings, 340 government records with a recognizable screen number and zero operator-verified charts.
- The owner chose a native staging copy of tfibuzzzone.com for site acceptance. Await its generated URL and authorized staging administration access. The previous handoff recorded a Premium plan. WordPress.com documents native staging for Business and Commerce. [Staging setup and acceptance steps](TESTING.md)
- The owner confirmed no operator or payment provider is in place. Added a corporate contact route for a second Kadapa venue candidate, a draft outreach message, and a payment sandbox candidate. No outreach was sent. [Pilot intake](TBZ-Operator-Pilot-Intake.md)
- Once staging is available, verify the cloned draft and test the installed theme and booking flows there. Then run the first operator and payment pilot with the selected cinema's approved chart, test show, allocation or sandbox, and payment test access. No production or GitHub changes were made.

## Checkpoint 11 · Movie-first staging preview · 5 December 2026

- The owner installed 0.5.0 on the separate Hostinger staging site and previewed [TBZ Booking Test, page 6](https://staging.tfibuzzzone.com/wp-admin/post.php?post=6&action=edit). The owner reported that a confirmed demo seat stayed unavailable after closing the demo and refreshing. The site's default theme constrained the layout. The owner requested a higher-quality movie and ticketing experience.
- Built a movie-first 0.6.0 preview with original generated film artwork, a responsive theatre finder and clearer seat selection. The custom WordPress shell applies only to authorized booking draft or private page previews. Existing test show keys, inventory tables and administrator rehearsal permissions are preserved. The package has no payment or operator system connection.
- Browser checks passed at 280, 320, 390, 768, 1280 and 1440 CSS pixels for the landing page, theatre details, complete seat grid, demo confirmation and focus return. Both WordPress integration suites passed using the exact extracted ZIP on WordPress 6.9.4, PHP 8.3.31, MariaDB 11.4.14, Chromium 156.0.8078.79 and Playwright 1.62.1. The WordPress suite now checks full-width desktop rendering and a complete 320px seat map.
- Agent 1 implemented and verified the preview in this Codex session. Agent 5 independently checked the responsive layout and keyboard booking journey and recommended staging-only review. Agent 6 verified that the ZIP matched its 20 source files and retained the permissions and test-inventory controls, and approved staging delivery conditional on the exact WordPress package tests. All those checks passed.
- Stage-only package SHA-256 is `382245076576ffe9870354f384dee557bfd4536c63d17ec6143a01eea363376f`. Live and Hostinger installations were not changed in this development session. On Hostinger staging, replace 0.5.0 with 0.6.0 and preview the same unpublished draft. The verified 0.5.0 ZIP is the rollback package. Actual staging visual review of 0.6.0 remains open.
- The mobile design runs in the browser. A native mobile app, verified operator layouts and showtimes, integrated payments and issued tickets remain outside this preview.

### Hostinger desktop visual check

The owner's screenshots show the 0.6.0 movie homepage and the full Ruby Screen seat chart on the authenticated Hostinger preview of page 6. The previous narrow WordPress content column no longer constrains the layout. The screenshots show the initial checkout state, before a new hold or confirmation. A 0.6.0 booking confirmation on Hostinger and a visual check on a real phone are still pending. The isolated WordPress 0.6.0 checkout suites passed as recorded above.

## Checkpoint 12 · View from seat and repeatable staging · 5 December 2026

- Developed 0.7.0 for the existing WordPress booking draft. Showtime cards show the auditorium, time and per-seat price. Once a customer selects a seat in the fictional checkout, **View from seat** opens an illustrated 3D perspective with a text description of its row, side and screen orientation. The picture changes with the selected position and is visibly marked as a simulation.
- On staging, an authorized administrator can reset confirmed demo bookings for one selected show. The transaction preserves active holds, blocked seats, the other show and the separate operator rehearsal. An invalidated confirmation token can't confirm again. Production and editor sessions cannot reset.
- WordPress integration passed for the exact 0.7.0 archive. Standalone Chromium passed at 280, 320, 390, 768 and 1440 CSS pixels. Agent 5 independently checked keyboard focus, separate front and rear views, label, current-show switching and fit on phone and desktop. Agent 6 verified the archive against all 21 source files and approved staging preview scope, conditional on the independent and WordPress verification, both completed.
- Stage-only archive SHA-256 is `d1e691abc3d41d2818b7e1a02fdfacad69a854d51dcba7eff55e0175f4be9c2b`. 0.6.0 is the previous verified plugin and rollback archive. No change was made to Hostinger staging or live WordPress in this session.
- The [seat-view product plan](TBZ-WordPress-Hostinger-Blueprint.md#seat-view-product-plan) defines Plan A for one verified Indian cinema and Pro for venue-approved measured models, reference imagery, seat comparison and independent test inventory. Actual venue geometry and a pilot remain dependent on an operator's approved chart, room dimensions and test-show allocation. A payment sandbox is still required before any real sales.
- A repeat-run test on the same exact archive passed 20 consecutive four-seat confirmations and show resets. The same seats reopened on each cycle without affecting the held seat or the separate show's confirmed seat in the isolation checks.

## Checkpoint 13 · Compare demo seat views · 5 December 2026

Added two-seat comparisons while retaining the verified 0.7.0 archive. Version 0.7.1 displays distinct seat views at the same time, side by side on wide screens and stacked on narrow phones, with a keyboard-accessible seat selector and text descriptions. Changing the show closes the view. The simulation uses the existing fictional layouts. No live inventory, operator, or payment code changed.

The exact 21-file release package passed the isolated WordPress checkout and operator rehearsal suites, including the 20 four-seat booking and reset cycles. Standalone comparison checks passed at 280, 320, 390, 768 and 1440 CSS pixels. Agent 5 independently verified the interaction and identified a label fix. Agent 6 verified the final archive at SHA-256 `0cc67c07b8387fb6a8e809ff03d23e35f5d3a735ed1769701f1373b3fb2a5d4d` and scoped delivery to staging. The Hostinger installation still awaits upgrade. Real auditorium views, integrated payment and a native mobile app remain open.

## Checkpoint 14 · Operator measurements in private rehearsal

Version 0.7.2 accepts an optional operator-supplied measurement file with the screen dimensions and measured seat locations for an imported chart. The administrator compares both sources before approval. The data is part of the pinned layout version, so later revisions do not modify existing shows. In a private rehearsal, allocated seats with measurements show a schematic of the screen, the distance, and the estimated viewing angle. Unmeasured seats show their status without an estimate. Physical obstructions, photos, payment, and live inventory are outside this build.

The exact ZIP passed both isolated WordPress suites, including invalid gap rejection, the administrator checkout rehearsal with measured and unmeasured selections, and the existing 20 booking/reset cycles. Agent 5 independently checked validation, keyboard interaction, displayed angles, and the absence of inventory writes from the viewer. Agent 6 verified 22 plugin files and the final SHA-256 `ad65398af8710dd44af9ae6e33c068835bd709af94d7f56ce94fbdf4190df5aa`. The build is available for staging review and has not been deployed to Hostinger or live WordPress. The next real-pilot dependency remains the selected cinema's chart, measurements and authorized inventory.

## Checkpoint 15 · Payment outcomes and rehearsal ticket verification

Version 0.7.3 adds an administrator-only simulated payment step after an allocated seat hold. The amount comes from the pinned price and the held seats. Declined and pending outcomes leave the active hold in place and issue no ticket. A simulated approval confirms through the existing rehearsal inventory transaction. A confirmed reference can be checked against the same pilot show to display the allocated seat labels, with no admission value. The simulation makes no external gateway calls.

The exact WordPress package passed both integration suites, including declined and pending results, approval, ticket verification and administrator access boundaries. Agent 5 independently reviewed the source and exercised the workflow with a mobile keyboard fixture. Agent 6 verified all 22 package files at SHA-256 `a4d8d9954aaf7cd0d382868cdc1f3a1dec75de35c2b72cd025bf0488c56937e7` for staging delivery. The package was not installed on Hostinger or production. A real pilot still requires a cinema's approved chart and allocation, provider sandbox access, and matching verification from the operator's box office.

## Checkpoint 16 · Hosted Razorpay Test Mode

Version 0.7.4 adds optional hosted Razorpay Test Mode checkout to the private administrator rehearsal. The server derives a unique provider reference from the active test hold and requests a full INR payment at the pinned seat price. Link creation can be retried with the same reference. The verification step checks provider capture and refund status before confirming a test ticket. Razorpay links have a separate lifetime of at least 16 minutes. The five-minute inventory hold stays in force, and a capture verified after release or expiry issues no ticket. The provider path is gated to staging and accepts test-mode credentials only.

The local simulation suite passed, and the exact 0.7.4 ZIP passed the isolated WordPress suite with both the hosted Razorpay fixture and the existing inventory checks. The hosted fixture checked repeat link preparation, a pending result, a late capture after release, a refunded capture, a valid capture and scoped ticket verification. A PHP gate check rejected live keys and production configuration. Agent 5 reviewed provider compatibility and WordPress boundaries. Agent 6 verified the final archive matched all 23 plugin files at SHA-256 `e331ccc58f5154880060aa2d4c76723389c9daa8bd63b47ca066377d4226030c` for staging delivery.

No actual Razorpay account or Hostinger site was changed. An account owner needs to confirm Razorpay Test Mode and securely configure its credentials on Hostinger staging. A cinema partner must still supply the approved chart, test allocation and box-office verification. Automated payment reconciliation and the native app remain open.

## Checkpoint 17 · Native mobile preview

Started the separate [Expo and React Native app](../mobile/README.md) on branch `development/native-mobile` while cinema operator and Razorpay Test Mode access remain pending. It imports the existing provisional theatre directory for offline discovery and uses the WordPress fictional show fixtures for a device-only booking flow. The app supports Android and iOS source targets, show selection, a five-minute hold, expiry, rehearsal confirmation and a demo reset. Native checkout is independent of live inventory and payments. Booking state resets when the app process restarts.

TypeScript and four directory and booking tests passed. Expo SDK 58 exported the exact final source for both iOS and Android as Hermes bundles. Agent 5 checked the source and booking tests. Agent 6 approved the source and bundle preview, limited to this fixture-only scope. The seat grid now uses 44 dp controls and scrolls sideways when required. Android Back closes theatre details by source implementation. Native device execution, screen-reader behavior, signed builds and store release have yet to be checked. No staging or production site was changed.

The next mobile action is to test on physical Android and iOS devices, then connect the app to an authorized booking API. The next website action remains a hosted Razorpay Test Mode transaction on Hostinger staging and a cinema pilot with approved seats and box-office verification.

## Checkpoint 18 · Device and staging acceptance preparation

Native commit `923537410c4094ff2a7aab77cf95886871b439e3` adds a build command for the offline Android preview and a [physical device checklist](../mobile/README.md#device-acceptance). Returning to the app rechecks the hold against the current time. Five native tests and TypeScript passed, including 20 booking and reset cycles on the same fixture seat with a fresh reference each time. Both Hermes targets exported. Physical Android and iOS execution remain pending.

Verified that the Hostinger staging URL prompts for authentication. Updated the private [website acceptance checklist](TESTING.md#acceptance-on-hostinger-staging) and redirected chart intake to the staging admin. Current staging plugin version and a hosted Test Mode transaction still require authorized access. The cinema operator's approved seating and box-office verification remain pending.

Reran the unchanged 0.7.4 plugin ZIP from checkpoint 16 against a disposable WordPress 6.9.4, PHP 8.3.31 and MariaDB 11.4.14 installation. Both integration suites passed with `TBZ_TEST_STAGING=1` and `TBZ_TEST_RAZORPAY=1`. Chromium verified desktop and mobile layout, competing holds, expiry, idempotent retries, editor denial and 20 consecutive four-seat confirmation and reset cycles. The provider fixture verified link reuse, late capture rejection, refunded capture rejection and rehearsal ticket verification. The disposable site was removed after testing.

## Checkpoint 19 · Private Android device preview package

Built the Android 0.1.0 device preview from commit `5669849cfea041b6f5103c6950bb3ad392c2996e` with Expo SDK 58 and Gradle 9.4.1. Expo prebuild applied the Android app configuration and `:app:assembleRelease` passed. The APK uses the Android Debug certificate and includes the offline Hermes bundle and all four supported Android ABIs. Android 7.0 or later is required. The package has backups disabled and omits the default overlay and legacy storage permissions.

Agent 5 (`preview_reviewer`) and Agent 6 (`preview_approver`) independently verified the exact archive, manifest, signature and bundled code and approved private device testing. GitHub's release attachment endpoint rejected the upload, so Agent 6 also approved a download-only branch in the private repository. The owner download is [TBZ Cinema Android Preview 0.1.0](https://github.com/tfibuzzzone-star/tbz_booking/blob/83d45f829196cab01a7470cce40b60bfa4942e24/TBZ-Cinema-Android-Preview-0.1.0.apk). The 67,672,251-byte APK is kept on the download branch. Its SHA-256 is `2c649f05edf250cbc5c082f1571416a0636bfc473c85cbb99a417f75d28d1785`. A fresh GitHub clone matched that checksum.

Run the [device checklist](../mobile/README.md#device-acceptance) on a physical Android phone. The iOS bundle still needs an installable signed preview and a device check. Native checkout still needs shared staging inventory and payment integration. The staging URL responded with an authentication challenge, so the installed plugin version remains unverified. No site rollout occurred. Real Razorpay Test Mode and an operator-backed box-office check remain launch dependencies.

## Checkpoint 20 · Refund checks during rehearsal ticket verification

WordPress 0.7.5 links the verified Razorpay Test Mode payment ID to the confirmed rehearsal attempt in the same InnoDB transaction as the seat confirmation. A payment ID can belong to one attempt. Repeating verification returns the same reference. Looking up a linked ticket fetches the current provider status and blocks verification after a partial or full refund or when the provider cannot verify payment. Refunded seats stay booked. Existing tickets without a payment link can still be looked up and show that Razorpay payment was unverified.

Source commit `ec53cbafe335e4b5cc2e37bf42ffefe3324e850b` produced the [0.7.5 staging ZIP](releases/TBZ-Booking-Preview-0.7.5.zip) at SHA-256 `c208280e834d511cae9c5a8c193981de0606080b7d74f081ef5ac3d61fab135f`. Its 23 plugin files match the committed source. Isolated WordPress 6.9.4, PHP 8.3.31, MariaDB 11.4.14 and Chromium passed the demo inventory suite with `TBZ_TEST_STAGING=1` and the hosted rehearsal suite with `TBZ_TEST_RAZORPAY=1`. Those checks cover 20 four-seat booking and reset cycles, retries, late captures, both refund cases and provider failure.

Upgrading an isolated database from the exact 0.7.4 package preserved a legacy ticket and its booked seat. The migration adds the payment linkage table. An attempt to reuse a provider payment on a second hold rolled back its seat confirmation, and the hold could then confirm with a distinct payment ID. The demo inventory and simulated payment suites also passed on this upgraded site with no provider credentials. The archived 0.7.4 ZIP is available as a rollback reference. A rollback to that version cannot check a linked ticket's refund status.

Agent 5 (`preview_reviewer`) and Agent 6 (`preview_approver`) independently matched the archive to source and checked the isolated test evidence on 5 December 2026. Both approved the package for private staging delivery. Site deployment and actual Razorpay account acceptance remain open.

Refunds are initiated in the provider's Test Mode dashboard. Verification queries the provider at lookup time. The active Hostinger plugin version, a real Test Mode payment and refund, a physical-device native check, and the cinema operator's approved allocation and box-office verification remain pending. Keep live sales disabled. [Native Android preview handoff](https://github.com/tfibuzzzone-star/tbz_booking/blob/development/native-mobile/wordpress-handoff/TBZ-Session-Handoff.md#checkpoint-19--private-android-device-preview-package)

## Checkpoint 21 · Native and WordPress share fictional staging inventory

Branch `development/shared-mobile-staging` combines WordPress 0.7.5 and the native app. Plugin 0.7.6 adds a 45-minute pairing key for an unpublished demo draft on staging. It stores the key hash and checks the issuing editor's permission on each call. App 0.2.0 sends requests to the fixed Hostinger staging HTTPS origin. App credentials and active attempt keys stay in memory. Browser and native requests lock, release and confirm the same server seat rows. The mobile route cannot reset inventory. Demo references carry no admission value.

At source `b08fdd21e561a2a4458560b3ddd7fdfd74d6d098`, the [plugin ZIP](releases/TBZ-Booking-Preview-0.7.6.zip) matches all 24 committed plugin files at SHA-256 `292dc5cb1e35de637206160b0586fac84412f1f0c9346dc08f1890894c73f7f8`. Gradle assembled the [Android 0.2.0 APK](https://github.com/tfibuzzzone-star/tbz_booking/blob/27737997d635a4292e7ddbdce174620a28b526e2/TBZ-Cinema-Android-Preview-0.2.0.apk) at SHA-256 `b5d822d69eb638b44801f7f5e17d90bf06c39941c9995d9694ca6e00e54525a7`. It uses the same debug signing certificate as app 0.1.0 and targets the same app ID. TypeScript, five native unit tests, the Android signature and both Hermes exports passed.

An isolated WordPress 6.9.4, PHP 8.3.31, MariaDB 11.4.14 and Caddy 2 run confirmed the edge 401 without its browser login and WordPress's 403 without pairing. The native transport confirmed a hold rejected by a competing browser, a shared booking and retry, release, key rotation, expiry and revocation. The existing 20-cycle reset check and hosted Razorpay fixture regression passed. A separate production configuration check confirmed the mobile route was absent.

Agent 5 (`preview_reviewer`) and Agent 6 (`preview_approver`) independently matched the artifacts and reviewed the Caddy and staging boundaries on 5 December 2026. They approved delivery in the private repository for staging and device tests. The APK is kept on the download-only branch. Neither artifact was installed on Hostinger or on a physical device.

The package and app require the [Hostinger staging configuration and physical device walkthrough](TESTING.md#shared-mobile-staging) for external acceptance. Hosted Razorpay Test Mode, operator-backed inventory and box-office verification remain pending. Shared native checkout uses fictional seats during this milestone.

## Checkpoint 22 · Assigned box-office operator checks

WordPress 0.7.7 adds **TBZ Box Office** for a separate staging account assigned to an allocated pilot show. The operator enters a TBZ rehearsal reference and checks the pinned seat labels and current Razorpay Test Mode status. The first successful check records the operator account and UTC timestamp. A repeat or simultaneous check preserves the first record. A later refund blocks current verification and the historical entry remains visible. The workflow accepts simulated rehearsal tickets and labels the absence of linked payment. Rehearsal tickets have no admission value.

Source `64e9dc51b69edf6c7f048bc3522e430aecbb6820` produced the [0.7.7 ZIP](releases/TBZ-Booking-Preview-0.7.7.zip) at SHA-256 `201410991dcd980deab61d7ec7a6ac3a08868d15abf17909b38314a229e5d330`. It matches all 25 committed plugin files. In disposable WordPress 6.9.4 with PHP 8.3.31, MariaDB 11.4.14, Chromium and Caddy, the hosted fixture passed role and nonce checks, show binding, concurrent first submissions, refund rejection, revocation and retained history. The shared mobile inventory, 20-cycle reset and hosted Razorpay regression checks also passed. A second site installed the exact ZIP and passed the operator and simulated-payment suites without Razorpay credentials. In a separate CLI process, production configuration rejected operator access changes and ticket checks.

Agent 5 (`preview_reviewer`) and Agent 6 (`preview_approver`) independently matched the ZIP to the source and verified the test results on 5 December 2026. They approved private staging delivery of the package. The [0.7.6 ZIP](releases/TBZ-Booking-Preview-0.7.6.zip) is the rollback reference. Version 0.7.7 creates separate access and check tables when the first operator is assigned. Neither Hostinger nor the live site was changed.

The next external acceptance uses an actual cinema operator's staging account and authorized show allocation, along with Razorpay Test Mode. Hostinger installation, a real sandbox capture and refund, the operator's first verification, and physical native acceptance remain open. The [operator walkthrough](TBZ-Operator-Pilot-Intake.md#operator-box-office-verification-on-staging) describes what to record. Keep live sales disabled.

## Checkpoint 23 · Native seat perspective assets

On branch `development/native-seat-views`, generated all 72 fictional Ruby and Amber seat perspectives as 720 × 396 WebP files from the existing WordPress renderer and layout data. The native build checks the inputs and requires all expected files. TypeScript passed and Chromium-rendered samples for a centre seat and an outer seat were inspected. The next action is to connect the perspectives and comparison to native seat selection. No new app package or WordPress rollout at this checkpoint.

## Checkpoint 24 · Native seat selection and comparison

App 0.3.0 adds **View from your seat** to both the offline and shared staging checkout. The user can view one selected seat or compare two distinct selected seats. Frames use the existing fictional auditorium perspective. The comparison falls back to a valid seat when availability changes. The native build uses the checked-in views without a browser at runtime.

The source tests cover valid and stale comparison selections alongside the existing discovery and rehearsal booking checks. The next action is to verify the 0.3.0 Android package and record its exact artifact. Physical devices, Hostinger staging rollout, a real provider sandbox transaction and an operator's box-office check are still pending. WordPress 0.7.7 remains the staging plugin for this work.

## Checkpoint 25 · Private Android seat-view preview

Source `e9f0ea09dde90898f1eb0f0c4b9c59f902c2ffb1` passed TypeScript and seven native tests. Expo SDK 58 exported both Hermes targets with all 64 distinct image files for the 72 seat positions. Gradle 9.4.1 built the signed [Android 0.3.0 APK](https://github.com/tfibuzzzone-star/tbz_booking/blob/c0c85b36eab8d25751bcd0a4e74071a156600060/TBZ-Cinema-Android-Preview-0.3.0.apk), SHA-256 `3c37e1016d7ebc81f2515251e3e0f01b279bb5ffb832eabc189f0c2a9af2ff38`. Archive and signature checks passed. The APK includes the comparison interface and all gallery frames for offline use. It uses the existing Android debug signer and requires Android 7.0 or later.

Agent 5 (`preview_reviewer`) and Agent 6 (`preview_approver`) independently verified the exact artifact and approved private Android device testing. The app uses the fictional auditorium model from the existing WordPress preview. Run the [physical device checks](../mobile/README.md#device-acceptance), then verify staging with the authorized operator and provider sandbox. No deployed site, real inventory or physical device was changed during this checkpoint.

## Checkpoint 26 · Payment recovery candidate

On `development/payment-recovery-staging`, plugin 0.7.8 adds durable, show-scoped Razorpay test payment references. An administrator can look up a payment in a new browser and reuse the existing seat-confirmation transaction. The candidate records the reference before contacting Razorpay and keeps only the hold hash, not the browser hold token. Retry, late capture and refund paths are in the isolated hosted suite.

The first Docker run hit the cloud disk limit. Reproducible Android build output was cleared and the WordPress fixture was rerun. At this source checkpoint the exact APK 0.3.0 and WordPress 0.7.7 remain the verified downloads. The next teammate should read the hosted recovery results, resolve any fixture failures, then run the upgrade check and review the 0.7.8 ZIP before delivery. Keep live sales disabled and retain the [credit handoff instructions](README.md#resume-after-a-codex-credit-or-session-interruption).

## Checkpoint 27 · Verified 0.7.8 payment recovery package

Source `9f8ea106645560753323af31443561c6e2e48193` produced the [0.7.8 plugin ZIP](releases/TBZ-Booking-Preview-0.7.8.zip) at SHA-256 `1fee097de56a661c77028049b1d5cf0e883aa18d4eb97cd6050c6ee917e581ff`. All 25 plugin files match the source. The hosted fixture on WordPress 6.9.4, PHP 8.3.31, MariaDB 11.4.14 and Chromium exercised an interrupted provider link response, recovery after moving to a different browser, repeat checks, editor and missing-nonce denial, and refusal to confirm after release or refund. Mobile pairing, the 20-cycle reset and box-office verification also passed. A separate site upgraded from the exact 0.7.7 ZIP to the exact 0.7.8 ZIP. It preserved a booked seat, ticket and payment ID and passed the simulated payment and box-office checks.

Agent 5 (`preview_reviewer`) and Agent 6 (`preview_approver`) independently checked the archive and test evidence on 5 December 2026. They approved delivery for private staging. The [0.7.7 ZIP](releases/TBZ-Booking-Preview-0.7.7.zip) is the rollback reference. This version adds a table for new payment references. The next external action is to install the verified ZIP on authorized Hostinger staging and verify a real Razorpay Test Mode capture from a second browser, followed by the authorized operator's rehearsal verification and a test refund. Hostinger installation and physical-device acceptance are pending. Live sales remain disabled.

## Checkpoint 28 · Test refund candidate

On `development/test-refunds-staging`, WordPress 0.7.9 adds an administrator action for a full Razorpay Test Mode refund of an ended, unconfirmed hold. The code checks the saved show reference and amount, closes an expired attempt under the same inventory row lock used by confirmation and reuses the provider's idempotency key if the request is retried. The baseline on this branch is the verified 0.7.8 staging ZIP and Android 0.3.0 preview.

At this source checkpoint, the hosted fixtures are running. The next teammate should check the interrupted-refund result, active and confirmed hold denials, show-scoped expiry check and package review before delivery. Follow the [credit handoff instructions](README.md#resume-after-a-codex-credit-or-session-interruption).

## Checkpoint 29 · Verified 0.7.9 test refund package

Source `29e093e9364df1ba5f9e2b7f004c7b970e894a5b` produced the [0.7.9 plugin ZIP](releases/TBZ-Booking-Preview-0.7.9.zip) at SHA-256 `884de5422359110242cbd63f1cfac809ee027e33553672daeebc6077e1e72986`. The archive matches all 25 plugin files. On disposable WordPress 6.9.4, PHP 8.3.31, MariaDB 11.4.14 and Chromium, the provider fixture recorded one refund across two requests after an interrupted response. The tests also rejected active and confirmed holds, verified show-scoped expiry and the stale-token denial, and passed shared mobile inventory, 20 booking-and-reset cycles, payment recovery and box-office regressions. A separate clean install of the exact ZIP passed the simulated checkout and operator suite. An isolated production-mode check denied the refund action with fixture Test Mode keys present.

Agent 5 (`preview_reviewer`) and Agent 6 (`preview_approver`) approved the exact archive for private staging delivery on 5 December 2026. Version 0.7.9 uses the 0.7.8 schema. Keep the [0.7.8 ZIP](releases/TBZ-Booking-Preview-0.7.8.zip) as the rollback package. The WordPress action covers full refunds for ended, unconfirmed holds. Use the Razorpay Test Mode dashboard for the confirmed-ticket refund and verify that the box office rejects the ticket afterward.

Run the [operator walkthrough](TBZ-Operator-Pilot-Intake.md) on authorized Hostinger staging once the assigned operator, approved show inventory and Razorpay Test Mode account are available. Verify one capture, cross-browser recovery and an operator check from the separate box-office account. Use a second, ended hold to verify the WordPress refund and record evidence for both flows. Physical Android and iOS checks remain open. This checkpoint used a provider fixture and made no Hostinger changes. Keep live sales disabled and credentials in the staging configuration.

## Checkpoint 30 · Separate staging customer checkout candidate

On `development/pilot-customer-staging`, WordPress 0.7.10 adds a customer tester account for one allocated show. The separate account uses the existing pinned layout, seat holds and Razorpay Test Mode path. It receives the reference for its own booking, which remains visible after a reload in the same browser tab. The box office verifies it independently. The checkout grant is revocable and scoped to staging, a single show and an eligible WordPress user. A customer tester cannot open ticket verification, chart administration or payment recovery.

The local fixture extends the existing suite to exercise two browser identities, denied cross-show and unauthenticated requests, allocation boundaries and revocation at mobile width. The next teammate should verify the finished fixture, repeat installation from the exact archive and get independent review before delivery. The verified rollback and staging package at this checkpoint is [0.7.9](releases/TBZ-Booking-Preview-0.7.9.zip). No Hostinger changes were made.

## Checkpoint 31 · Verified 0.7.10 customer checkout package

Source `f339211d0e05e8f59055598128ed396b121d1ceb` produced the [0.7.10 plugin ZIP](releases/TBZ-Booking-Preview-0.7.10.zip) at SHA-256 `71f05942433db5d9642d0eb3f268bd32db4cc31ab2d1454aaa209dbf22d1bf60`. All 26 archive files matched the source. An exact-package install on WordPress 6.9.4, PHP 8.3.31, MariaDB 11.4.14, Chromium 156 and Playwright 1.62.1 passed the hosted provider fixture and customer checkout at 390 px. The subscriber booked two allocated seats, reloaded the receipt and passed its reference to a separate box-office reviewer. The checks covered wrong show, unallocated seats, missing nonce, role conflicts and revocation. Production mode denied subscriber checkout even with a saved show grant. Payment recovery, refunds, mobile pairing and 20 booking-and-reset cycles also passed.

Agent 5 (`preview_reviewer`) and Agent 6 (`preview_approver`) independently verified the exact archive and its test evidence on 5 December 2026 and approved private staging delivery. Version 0.7.10 stores customer grants in existing WordPress user metadata and leaves booking schema unchanged. Use the [0.7.9 ZIP](releases/TBZ-Booking-Preview-0.7.9.zip) as the rollback reference. The checkout tests used fictional inventory and a local Razorpay fixture. Hostinger was untouched.

Start the external acceptance with an authorized Hostinger staging installation and a dated operator chart and allocation. Give the buyer and box-office tester separate staging accounts, configure Razorpay Test Mode privately and run the [customer checkout walkthrough](TBZ-Operator-Pilot-Intake.md#customer-checkout-on-staging). Record the actual sandbox capture, operator verification and refund result. Native 0.3.0 still uses fictional staging inventory. Physical Android and iOS acceptance and native operator checkout remain open. Keep live sales disabled.

## Checkpoint 32 · Native operator checkout candidate

On `development/native-operator-checkout`, WordPress 0.7.11 and native 0.4.0 add a paired checkout for one assigned staging show. The pairing is issued by the assigned tester, expires after 45 minutes and stays subject to the WordPress account's current assignment. Checkout uses the original allocation, hold owner and Razorpay Test Mode verification. The app shows the allocated rows and seat labels, opens the verified hosted link and displays the rehearsal receipt. The box office continues to check the same ticket reference.

At this checkpoint the exact checks are pending. The first hosted run exposed a TypeScript constructor syntax unsupported by the Node test runner. The syntax was corrected. Next, rerun the hosted transport and cross-client acceptance, export both native bundles, verify the versioned APK and WordPress ZIP, and obtain independent review. Continue to use the verified 0.7.10 and APK 0.3.0 packages until these checks pass. Keep sales disabled.

## Checkpoint 33 · Native operator checkout verification

Tested source `334a37143247e468f30807e4c8361cc1d64d2bd0` on 6 December 2026 (SGT). This revision resumes an existing checkout when a replacement pairing belongs to the same show and customer account.

The [0.7.11 WordPress ZIP](releases/TBZ-Booking-Preview-0.7.11.zip) at SHA-256 `79c337e7ba221db726ff4e5d9ed9c3539649ccce75680bdbe416d9c3b59c9b0b` contains 27 files. Every file matched the source and the exact package installed on a disposable WordPress 6.9.4 site with PHP 8.3.31 and MariaDB 11.4.14. All 12 plugin PHP files passed lint.

The hosted pilot suite passed using Chromium 156, Playwright 1.62.1, and the local Razorpay fixture. It verified pairing rotation and expiry, recovery with a replacement pairing, show binding and revocation, shared holds, interrupted payment recovery, refund retries and separate box-office verification. The inventory suite passed across browser and mobile through local Caddy, including 20 booking-and-reset cycles. A separate WordPress CLI process confirmed that the native pilot route was absent in production mode.

On Node 24.22.3, all seven mobile tests passed, TypeScript passed and Expo SDK 58 exported the Android and iOS Hermes bundles. Both URL forms passed the earlier booking UI smoke check, and all 16 catalogue tests passed.

Agent 5 (`/root/package_review`) independently matched the ZIP to Git and the installed files, repeated PHP lint, mobile tests, TypeScript and the Caddy and WordPress access checks, and recommended private staging development testing. Agent 6 (`/root/package_approval`) independently matched the archive to source and installation, verified the access checks and [0.7.10 rollback ZIP](releases/TBZ-Booking-Preview-0.7.10.zip), and approved this exact 0.7.11 archive for private staging development testing on 6 December 2026. The approval covers the WordPress package.

The 0.4.0 Android APK build and artifact checks were still running at this checkpoint. Hostinger installation, physical Android and iOS tests, actual Razorpay Test Mode acceptance and cinema operator verification are pending.

## Checkpoint 34 · Verified Android 0.4.0 preview

Gradle 9.4.1 and JDK 21 built the [Android 0.4.0 APK](https://github.com/tfibuzzzone-star/tbz_booking/blob/ab9e9d49c69f1507f961c0fe0bb803bd4575884d/TBZ-Cinema-Android-Preview-0.4.0.apk) from source `334a37143247e468f30807e4c8361cc1d64d2bd0`. Its SHA-256 is `eab3e5b6fa31f044f3ec692efcd0c61aec4aa70660f94479f2d285531fb1cbc0`. Archive and v2 signature checks passed. The app ID remains `com.tfibuzzzone.cinema.preview`, with version code 4, minimum API 24 and the same Android debug signing certificate as 0.3.0. The APK includes the Hermes pilot checkout bundle and all four supported ABIs.

Agent 5 (`/root/package_review`) independently verified the APK, manifest, signer, four ABIs and embedded pilot checkout and recovery code, and recommended private physical-device testing. Agent 6 (`/root/package_approval`) independently verified the artifact and approved that exact APK for private physical-device testing on 6 December 2026.

The next external acceptance is to read back the installed plugin on authorized Hostinger staging, run the [device checklist](../mobile/README.md#device-acceptance), and exercise native pilot checkout with an operator-approved chart and test allocation. Record an actual Razorpay Test Mode capture, refund and a separate operator's box-office verification. A signed iOS device build and physical Android and iOS results are pending.

## Checkpoint 35 · WordPress 0.7.12 runs the new booking app · 6 December 2026

Task T-050, Agent 3 (Backend developer) with Agent 7 (DevOps) packaging, Claude Code session. Branch `dev/t-050-wp-0.7.12`. Built from source `d02063694d3281a0ac2ec026c0f81c62da522020`, which includes the 3D seat view (T-030, PR #14) and the accessibility fixes (PR #13) from `main`.

The [0.7.12 WordPress ZIP](releases/TBZ-Booking-Preview-0.7.12.zip) has SHA-256 `d07c964ea35be4e78fd222e3ed583e36aedc61b0e3aec91e204556d9cbe89518`. It is 5,057,476 bytes and holds 89 files, 58 of them in `app/`. `cd platform && npm run build:wp-plugin` rebuilds it byte for byte. A fresh clone of that commit, after `npm ci`, produced the same SHA-256.

- **What it adds.** The new booking app (Expo web export of `platform/app`) is served by WordPress at `/tbz-app/`, at `/?tbz_app=/` with plain permalinks, and through the shortcode `[tbz_booking_app]`. A PHP API under REST namespace `tbz/v2` (`includes/platform-api.php`) follows the Node contract and its error codes. Data sits in 7 InnoDB tables `wp_tbz_v2_*` created by `dbDelta` on activation or on the first request after an upgrade. Holds lock rows with `SELECT … FOR UPDATE` in sorted key order and retry after a deadlock, all or nothing. Tokens are stored only as SHA-256, confirm is idempotent, and holds last 7 minutes (WP-Cron sweep plus read-time expiry). The 1,492 directory cinemas and 2 fictional demo cinemas come with the 6 fictional films. Demo shows run from today through 3 days ahead (Asia/Kolkata), renewed daily and on read. `includes/platform-layout.php` ports `illustrativeLayout` exactly. **Tools → TBZ Booking App** shows the status, refreshes data, frees demo seats and switches the app off. Seat updates come by polling every 5 s (`window.TBZ_CONFIG.live = 'poll'`); no PHP worker is held open. Everything is fictional demo data with no payment. The `[tbz_booking]`, `tbz/v1`, pilot, box office and Razorpay Test Mode code is unchanged.
- **Tests (local, 6 December 2026; Docker WordPress 6 / PHP 8.3 / MariaDB 10.11; Chromium with Playwright 1.63.0):** `bash tests/integration/platform-v2/run.sh` passed. It installed 0.7.11, upgraded to the exact 0.7.12 ZIP and confirmed that all 15 PHP files pass lint and that 7 InnoDB tables and the 2 cron events exist. All 28 `tbz/v2` route checks passed. Among them, 100 simultaneous holds on one seat gave exactly 1 × 201 and 99 × 409, and 40 overlapping group holds shared no seat. The expiry, idempotent confirm and SHA-256 token checks passed. 7 app-serving checks passed. 6 Playwright tests passed: the booking reference, the 3D view chunk loading under `/tbz-app/` and rendering, cinema → seat map with deep-link reload, live polling (another hold showed within 5.0 s), the shortcode iframe and Telugu. The plain-permalink booking passed, and so did rollback to 0.7.11 and forward. `layout-parity.mjs` found 1,451 identical capacities. The platform unit tests and `test:e2e` still pass with the normal build. CI runs these as Booking QA job `wordpress-app`.
- **Owner install:** [Install 0.7.12 on staging](TESTING.md#install-0712-on-staging-new-booking-app). Rollback: upload the 0.7.11 ZIP with **Replace current with uploaded**.
- **Limits:** WordPress must sit at the domain root, or use pretty permalinks in a sub-folder. With plain permalinks, reloading a deep link fails. The demo API is public. Polling replaces SSE. Full-page caches must exclude `/tbz-app/` and `/wp-json/tbz/v2/`.

Independent review (Agent 5, Agent 6) and installation on the owner's staging domain are pending. First unfinished action: the owner installs this exact ZIP on staging and follows the checklist, and QA repeats `run.sh` on the PR revision.

## Checkpoint 36 · WordPress 0.7.13 adds My bookings and the QR ticket · 6 December 2026

Task T-032, Agent 4 (App developer), Claude Code session. Branch `dev/t-032-bookings`. The plugin PHP is unchanged from 0.7.12 apart from the version; the app (`platform/app`) is rebuilt.

The [0.7.13 WordPress ZIP](releases/TBZ-Booking-Preview-0.7.13.zip) has SHA-256 `71ee3df412740d93a256d8ec495ff41470c4c2972697dd50dc7320aabc7a2faf`. It is 5,069,671 bytes and holds 91 files, 60 of them in `app/`. Rebuild: `cd platform && npm ci && npm run build:wp-plugin`. The 0.7.12 ZIP stays as the rollback point.

- **What it adds.** Confirmed bookings are saved on the device (web: `localStorage` key `tbz.bookings.v1`; native: AsyncStorage), with reference, show, film title in English and Telugu, cinema, screen, start time, seats, total and booking time. **My bookings** (`/tbz-app/bookings`, header link next to Cinemas) lists them upcoming first, past below. Each opens `/tbz-app/ticket/<reference>`, which renders from storage without calling the API. The ticket (`platform/app/src/components/Ticket.tsx`) has a QR code encoding `TBZ:<reference>` (MIT `qrcode` 1.5.4 core encoder, inline SVG on web), an "Add to Home Screen" tip on the web and the demo notice. Serialisation is in `platform/shared/src/bookings.ts`.
- **Tests (local, 6 December 2026):** `npm run test:unit` 38 pass (6 new storage-serialisation tests). Playwright e2e 10 pass, including the new `e2e/bookings.spec.ts` (book → QR ticket → My bookings → reload → ticket with the API blocked, Telugu, empty and corrupt storage). Accessibility 10 pass, with the new My bookings and ticket pages at 0 serious or critical. `bash tests/integration/platform-v2/run.sh` passed on the exact 0.7.13 ZIP: upgrade from 0.7.11, 28 `tbz/v2` checks (100 simultaneous holds → exactly 1 winner), 7 + 2 app-serving checks, 7 Playwright tests (the booking test now also checks the QR, My bookings after a reload and the saved ticket under `/tbz-app/`), plain permalinks, rollback to 0.7.11 and forward. The script now reads the version from the ZIP name.
- **Owner install:** [0.7.13: My bookings and QR ticket](TESTING.md#0713-my-bookings-and-qr-ticket). Rollback: upload the 0.7.12 ZIP with **Replace current with uploaded**.
- **Limits:** bookings live per browser; clearing site data removes them. Opening the site with no connection at all needs the PWA (not yet built).

First unfinished action: the owner installs 0.7.13 on staging (replaces O-004's 0.7.12), and the Reviewer checks the PR.

## Checkpoint 37 · WordPress 0.7.14 fixes the review findings M-1 to M-3 and L-1 to L-5 · 6 December 2026

Agent 3 (Backend developer), Claude Code session `session_01JCedvVemHBR7mrTVCqvCAC`. Branch `dev/review-fixes-backend`. Fixes the plugin findings of [review T-031](../docs/reviews/T-031-review-0.7.12-and-seatview.md); the app fixes (M-4 to M-7, L-7 to L-9) are a separate App developer change.

The [0.7.14 WordPress ZIP](releases/TBZ-Booking-Preview-0.7.14.zip) has SHA-256 `3edb94992471744ba56c3e3c35c090b3289c699dc91a794b780532680e0a6b83`. It is 5,076,555 bytes and holds 92 files, 60 of them in `app/`. (B-007: rebuilt from `main` after PR #20 so `app/` includes the app fixes M-4 to M-7 and L-7 to L-9; the first build, `2e9741ad…dfd5`, had the older app and was never handed to the owner.) Rebuild: `cd platform && npm ci && npm run build:wp-plugin`. The 0.7.13 ZIP stays as the rollback point.

- **M-1 rate limits.** `hold`, `confirm` and `release` are limited per client IP (20, 30 and 30 per minute; fixed window in the new InnoDB table `wp_tbz_v2_rate`, one atomic upsert per request, IP stored only as an HMAC). Over the limit: 429 `{"error":"rate_limited"}` with `Retry-After`. Only `REMOTE_ADDR` counts; filters `tbz_v2_client_ip` (trusted proxy) and `tbz_v2_rate_limit` / `tbz_v2_rate_window`. Expired buckets are removed by the 5-minute sweep.
- **M-2 staging only.** `TBZ_Platform_Api::enabled()` is on when `wp_get_environment_type()` is `staging`, `development` or `local`, or when an administrator switched on "TBZ Booking App (demo)" (option `tbz_v2_enabled` = `1`, `manage_options` + nonce, plus a confirmation checkbox on production). `0` switches it off anywhere. Off: `/tbz-app/` shows a 403 "switched off" page and every `tbz/v2` route except `/health` answers 403 `disabled`. Owner steps: [How to switch the app on for staging](TESTING.md#how-to-switch-the-app-on-for-staging).
- **M-3 locked upgrade.** `maybe_upgrade()` (on `init`) calls `install()`, which takes `GET_LOCK` (or an `add_option` mutex where `GET_LOCK` is unavailable) without waiting, re-checks the schema, catches every `Throwable` (logged, shown on the admin page) and backs off for an hour after a failure (administrators retry at once). Other requests during the upgrade: API and app 503 with `Retry-After: 30`, other pages unaffected. The directory import runs in one transaction. Schema version 2.
- **L-1** one `prepare()` per query in the cinema search. **L-2** `uninstall.php` drops all `wp_tbz_*` tables, `tbz` options and transients, the pilot user meta, the cron events and `uploads/tbz-app/`; failed copies remove their `.tmp` folder and older versions' copies are deleted. **L-3** deactivation removes the `/tbz-app/` rule, flushes and forgets `tbz_v2_rewrite_version`. **L-4** only the exact base path inside quotes or `url(...)` is rewritten (all 57 occurrences in the bundle; `/tbz-appendix` or unquoted text is left alone). **L-5** `GET /shows/{id}/seats` → 404 `show`.
- **Tests (local, 6 December 2026; Docker WordPress 6 / PHP 8.3 / MariaDB 10.11, `WP_ENVIRONMENT_TYPE=staging`; Chromium with Playwright 1.63.0):** `bash tests/integration/platform-v2/run.sh` passed on the exact 0.7.14 ZIP. Upgrade 0.7.11 → 0.7.14 with 20 parallel requests while the install ran (test hook `TBZ_V2_TEST_INSTALL_DELAY`): 6 × 200, 14 × 503 with `Retry-After`, no 500; then schema 2, no install error, 16 PHP files lint clean, 8 InnoDB tables, 2 cron events. 31 `tbz/v2` checks (the earlier 28, now including 404 for unknown show seats, plus: 21st hold → 429 `rate_limited` with `Retry-After` while `X-Real-IP`/`Client-IP` are ignored; another address can still hold; 31st confirm and release → 429). `wp eval` shows `X-Forwarded-For` is ignored by `client_ip()`. Production block: holds, confirm, release and reads 403 `disabled`, `/tbz-app/` 403 switched-off page, health `enabled:false`; after the option is set 200; staging with the app switched off 403. 7 + 2 app-serving checks, 6 + 1 Playwright tests, rollback to 0.7.11 and forward, then deactivation (rule gone) and `wp plugin uninstall` (no tables, options, transients, cron events, uploads copies or files). `layout-parity.mjs`: 1,451 capacities identical. In the test site a mu-plugin applies rate limits only to requests with `X-TBZ-Test-Limit`, so the 100-way concurrency checks stay unthrottled.
- **Limits:** the limits are per IP, so visitors behind one carrier NAT share a budget (20 holds a minute is well above a real customer's needs). A host whose proxy is not resolved into `REMOTE_ADDR` needs the `tbz_v2_client_ip` filter. Not tested: PHP 7.4, MySQL 8, Nginx/LiteSpeed, multisite uninstall.

First unfinished action: the Reviewer checks this PR; then the owner installs 0.7.14 on staging and follows [How to switch the app on for staging](TESTING.md#how-to-switch-the-app-on-for-staging).

## Checkpoint 38 · WordPress 0.7.15: plugin ZIP under 2 MB (B-008) · 6 December 2026

Agent 4 (App developer, with DevOps packaging), Claude Code session `session_01JCedvVemHBR7mrTVCqvCAC`. Branch `dev/b-008-zip-size`. The owner's staging upload of the 5.08 MB 0.7.14 ZIP failed with "exceeds the upload_max_filesize directive" (staging: `upload_max_filesize` 2M = 2,097,152 bytes, `post_max_size` 8M).

The [0.7.15 WordPress ZIP](releases/TBZ-Booking-Preview-0.7.15.zip) has SHA-256 `b1c3ab9885af46f2b8050a33de8443fe0f3bbf0d352a985a22a45ce0dbca8536`. It is **1,773,947 bytes** (was 5,076,555) and holds 75 files, 43 of them in `app/`. Same plugin code and app features as 0.7.14; only the packaging of the web fonts changed. Rebuild: `cd platform && npm ci && npm run build:wp-plugin` (reproducible; a second build gave the same SHA-256). 0.7.13 and 0.7.14 stay as rollback points.

- **Cause.** `app/_layout.tsx` imported the fonts from the package roots (`@expo-google-fonts/inter`, `…/noto-sans-telugu`), so Metro bundled all 18 Inter and 9 Noto Sans Telugu TTFs (3.77 MB compressed), although the app uses 5 weights of each.
- **Fix.** Fonts now come from `platform/app/src/lib/fonts.ts` (iOS/Android: per-weight subpath imports, the 10 full TTFs) and `fonts.web.ts` (web and WordPress: 10 WOFF2 files in `platform/app/assets/fonts/`, ≈ 471 KB). Inter is subset to Latin + Latin Extended, combining marks, punctuation, ₹ and the symbol blocks the UI uses; Noto Sans Telugu keeps every glyph and OpenType feature. The files are made by `platform/scripts/subset-fonts.sh` (fonttools; committed output, so builds and CI do not need it). `components/ui.tsx` is unchanged (same family names).
- **Savings.** Fonts in the ZIP 3.77 MB → 0.47 MB (−3.29 MB); everything else is the same size. The other big entries are unchanged: `entry-*.js` 297 KB and three.js `viewer-*.js` 200 KB compressed (already deflate level 9), the five `.webp` images 566 KB (already compressed; used by the `[tbz_booking]` pages), `directory.js` 47 KB compressed. Not needed for the target, so not touched: three.js tree-shaking, gzipping `directory.js`.
- **Guard.** Booking QA → `wordpress-app` has a new step "Release ZIP fits a 2 MB upload limit": it fails when the newest ZIP is over 1,992,294 bytes (1.9 MiB). `run.sh` now checks the app ships a WOFF2 font (`font/woff2`, immutable) and no TTF.
- **Tests (local, 6 December 2026):** `npm run test:unit` (19 + 20 pass), `npm run test:e2e` 12/12 (3D seat view at 390 and 1280 px, Telugu at 390 px), `npm run test:a11y` 10/10, `bash tests/integration/platform-v2/run.sh` on the exact 0.7.15 ZIP: all checks, upgrade 0.7.11 → 0.7.15, 6 + 1 Playwright tests on WordPress (incl. 3D view and Telugu), rollback and uninstall. Telugu renders with correct conjuncts at 390 px with the WOFF2 fonts.
- **Owner steps:** [0.7.15 in TESTING.md](TESTING.md#0715-plugin-zip-under-2-mb-b-008), including "If the upload fails" (Site Health → Info → Media Handling → Max size of an uploaded file; File Manager / SFTP into `wp-content/plugins/`).

First unfinished action: the owner uploads 0.7.15 on staging (Replace current with uploaded) and follows [How to switch the app on for staging](TESTING.md#how-to-switch-the-app-on-for-staging).

## Evidence checkpoint 1 · YSR Kadapa venue evidence

On 5 December 2026, branch `development/kadapa-venue-evidence` reviewed 59 existing Andhra Pradesh records selected from the historical YSR Kadapa, Rly Kodur and Porumamilla groups and added six public venue leads for follow-up. The [evidence sheet](data/verification/ysr-kadapa-2026-12-05.csv) retains source IDs and records 20 distinct public listings. Current district references account for 50 existing records in YSR Kadapa, five in Annamayya and two in Tirupati. Two generic Kodur labels need addresses. Possible aliases for JM Cinemas and SR Cinemas remain open. The [review notes](data/verification/ysr-kadapa-2026-12-05.md) explain the counts and link the administrative and registration sources.

Operating status and dated layouts remain pending with operators. Prioritize Ravi Theatre for pilot intake and check the unresolved Kodur addresses and the other rows without a reviewed public listing. This research checkpoint changed no booking code or site data.

## Evidence checkpoint 2 · Annamayya venue evidence

On 5 December 2026, branch `development/annamayya-venue-evidence` reconciled 24 existing theatre records with the current Annamayya district roster and captured three more public leads. The [evidence sheet](data/verification/annamayya-2026-12-05.csv) includes 20 distinct public listings and six historical registration IDs. Five existing records were also reviewed in checkpoint 22 and share those TBZ IDs. The [review notes](data/verification/annamayya-2026-12-05.md) document unresolved B. Kothakota aliases and two Madanapalle venue groupings. No operator-confirmed layouts were obtained.

Continue district review with the existing verification queue. Resolve the missing and ambiguous Annamayya listings and keep Ravi Theatre first for the separately authorized operating pilot.

## Evidence checkpoint 3 · Tirupati and Railway Koduru venue evidence

On 5 December 2026, branch `development/tirupati-venue-evidence` reviewed 36 existing directory records and documented one additional Railway Koduru lead. The [evidence sheet](data/verification/tirupati-2026-12-05.csv) records 31 existing Tirupati entries, four Gudur records for the Nellore review and one unresolved Kodur address. It captures 19 distinct public listings and reuses existing IDs for all four records overlapping the Kadapa pass. The [review notes](data/verification/tirupati-2026-12-05.md) document the updated Railway Koduru evidence, as well as unresolved venue and room groupings.

Hostinger staging returned HTTP 401 on the WordPress admin route. The 0.7.6 ZIP matches the package checksum from checkpoint 21. Authenticated installation, physical-device tests, Razorpay Test Mode and operator verification remain open. Continue the directory work with the open Tirupati records and the Nellore review, beginning with Gudur.

## Evidence checkpoint 4 · SPSR Nellore and Gudur venue evidence

On 5 December 2026, branch `development/nellore-venue-evidence` reviewed 52 existing Andhra Pradesh theatre records and captured four additional public leads. The [evidence sheet](data/verification/spsr-nellore-2026-12-05.csv) records 16 distinct public venue listings. It assigns 40 older records to current SPSR Nellore, seven to Tirupati and three to Prakasam, with two locations open. Eight IDs overlap the previous Tirupati review. [Review notes](data/verification/spsr-nellore-2026-12-05.md) document the two V Cinemas screen names at one Gudur address, older Gudur venue identities and the Siri Multiplex source IDs.

Current operating status and dated layouts still require operators. Continue public checks for the 27 Nellore records without a reviewed listing, and carry Kandukur and Singarayakonda into the Prakasam review.

## Evidence checkpoint 5 · Prakasam and Markapuram boundary review

On 5 December 2026, branch `development/prakasam-venue-evidence` reviewed 80 historical Prakasam records and added Yuvaraj Theatre in Kandukur as a lead. The [evidence sheet](data/verification/prakasam-2026-12-05.csv) documents 17 distinct primary public listings. Of the older records, 32 fall in current Prakasam, 22 in Markapuram and 17 in Bapatla. Nine localities still need confirmation. Three IDs overlap the Nellore sheet. The [review notes](data/verification/prakasam-2026-12-05.md) preserve open venue identities for Sri Koteswara, Ravi Priya and VNS.

No operator-confirmed seating chart was obtained. Carry the identified records to Markapuram and Bapatla and continue the remaining Prakasam venue checks.

## Evidence checkpoint 6 · Markapuram venue evidence

On 5 December 2026, branch `development/markapuram-venue-evidence` followed up 24 existing Prakasam source IDs and added Sai Balaji Theater as a Markapuram lead. The [evidence sheet](data/verification/markapuram-2026-12-05.csv) records 12 distinct public booking listings and three historical listings. Archive and booking evidence locate two previously unresolved records in Pamur and Kanigiri. The [review notes](data/verification/markapuram-2026-12-05.md) record the duplicated archive number AP-746 across Urvasi Mini Theatre and Rahath Talkies.

The connected WordPress account returned no sites for the exact Hostinger staging address. Authenticated staging, real sandbox payments and refunds, physical-device tests and operator confirmations are still pending. Continue the Bapatla review and operator follow-up when access is available.

## Evidence checkpoint 7 · Directory evidence rollup

On 5 December 2026, branch `development/directory-verification-progress` added a reproducible [coverage report](data/verification/README.md). It checks the original IDs and counts 231 distinct existing records reviewed out of 1,492 in the current snapshot. It also counts 16 new leads and 103 distinct primary public booking listing references. All six detailed evidence sheets cover Andhra Pradesh. Ten IDs remain without a current district assignment after combining the sheets. There are zero records with an operator-confirmed layout in the evidence. Validation covered overlapping IDs, repeated provider URLs, explicit district conflicts and invalid input.

Continue with Bapatla and schedule the detailed Telangana pass, starting in Hyderabad. External staging and operator-pilot acceptance are still open.

## Checkpoint 22 · Shared checkout recovery on mobile · 5 December 2026

This contribution starts from shared staging commit 61478076fd9f3f0ce96c7919efbbb80a71233c0e. It updates the Expo app, keeping the existing WordPress 0.7.6 API contract and approved Android 0.2.0 APK as the baseline.

- Shared checkout automatically reloads availability when the app returns to the foreground, the user returns to its tab, or the hold reaches its deadline. A refresh requested during a write uses the latest show and attempt when that request finishes.
- After an unresolved hold request, an empty status response keeps the original attempt key and seat group available for a deliberate retry. An explicit bad-seat or conflict response lets the reviewer refresh before choosing again. A confirmed reference stays visible after availability refreshes.
- Node 24.22.3 passed eight unit tests, including the transport tests for interrupted requests, repeated keys, conflict responses and wrong-show data. TypeScript passed. Expo SDK 58 exported both Android and iOS Hermes bundles.
- This is a development contribution pending independent review and physical Android and iOS acceptance on authorized Hostinger staging. Use the updated [mobile device test](../mobile/README.md#shared-checkout-recovery-on-a-phone). The app has not been repackaged, and WordPress deployment, real inventory and payment verification remain outside this change.

Owner for this contribution. Agent 1 and Agent 4, current Codex session. Independent reviewer and release approver pending. The existing 0.7.6 staging ZIP and Android 0.2.0 APK remain the reviewed baseline.

## Checkpoint 23 · Independent review and Android 0.2.1 source · 5 December 2026

Agent 5 independently reproduced a foreground refresh race in the draft mobile contribution. If a show was tapped before a busy render reached the screen, the older show's response could populate the newly selected show's seat map. The correction checks the in-flight request and hold synchronously before changing shows, and shows a snapshot only when its show ID matches the selected show. The last confirmed test reference is identified as historical.

Node 24.22.3 passed eight unit tests and TypeScript on the 0.2.1 source. Agent 5 exercised the revised source with a mocked React Native and transport harness. It covered the foreground show race, interrupted hold, same-key and same-seat retry, retained reference, tab refresh and expired-hold recovery. Review scope is private Android testing. WordPress plugin 0.7.6 remains the matching staging server package.

Hostinger staging returned an authentication challenge. The connected WordPress account could not list the Hostinger staging site. Native device testing, actual provider and operator verification remain pending.

The exact Android 0.2.1 APK from source a2f6bd88c10f331f66920e28791e0d7a141777af is available in the [private download branch](https://github.com/tfibuzzzone-star/tbz_booking/blob/040160cbc8d7def9063b933e50030f6789eda38f/TBZ-Cinema-Android-Preview-0.2.1.apk). Gradle 9.4.1 assembled it for four ABIs. SHA-256 is cb0befa27c5fc85c33542fe41873679e620a9a51de08ee1c4427b407b3474d66. Agent 6 verified that it contains the reviewed Hermes bundle, keeps the 0.2.0 certificate and permission set, and advances the Android version code from 2 to 3. Agent 6 approved private device testing only.

The matching WordPress 0.7.6 ZIP and the revised native transport passed a fresh isolated WordPress 7.1.5, PHP 8.3.37, MariaDB 11.4.14 and Chromium run covering mobile pairing, expiry, rotation and revocation, competing browser holds, confirmation, and 20 booking/reset cycles. The iOS Hermes bundle exported from the same source. Sign in to Hostinger staging and run the [physical device recovery checklist](../mobile/README.md#shared-checkout-recovery-on-a-phone) next. Keep the verified 0.2.0 preview as the prior package.
