# Independent review and release checks

Agent 5 reviewed the written API and customer interface together. Review date: 4 December 2026. The repository is ready for a **demo installation trial**. Approval to accept real bookings remains pending.

| Check | Evidence | Result |
| --- | --- | --- |
| Browse a show, inspect seats, select an available seat, recover when it becomes unavailable, hold, review, confirm and return to shows | `node tests/ui-smoke.mjs` executes the shipped JavaScript with a simulated DOM and API | Passed for pretty links and plain WordPress permalinks |
| Prevent selecting booked seats and submitting an empty selection; show confirmation reference and seats | Same event test | Passed |
| Client and server agree on routes, request fields, returned fields, prices, status and expiry | Source review of plugin and JavaScript | Passed. Found late loading of the stylesheet; backend agent added early loading on shortcode pages and reviewer confirmed the change |
| JavaScript syntax, integration shell syntax, Python smoke syntax, Compose and workflow YAML parsing | Local command-line checks | Passed |
| WordPress activation, shortcode page and asset links, database contention, receipt replay, persistent seat status | GitHub workflow “Booking QA”, `tests/integration/run.sh` and `tests/staging_smoke.py` | Passed on GitHub Actions using disposable WordPress and MariaDB. [Run 2 evidence](https://github.com/tfibuzzzone-star/tbz_booking/actions/runs/47330897381) |
| Phone and desktop browser journey, automated WCAG scan, keyboard-only booking, stale-map conflict, simultaneous hold, five-minute hold expiry, seat-map fit on four screen sizes | [Local staging rehearsal, 5 December 2026](REHEARSAL-2026-12-05.md) with `tests/browser/*.cjs` in Chromium on a Compose WordPress copy | Passed on the local copy. Three interface issues found and changed on branch `qa/staging-rehearsal-2026-12-05`, awaiting independent review |
| Rendering on real devices, screen-reader behavior, latency under load and installation timing on Hostinger | Requires a staging URL, actual browser/device and test host | Pending |

## Repeat the checks

1. From the repository root, run `node tests/ui-smoke.mjs` with a current Node.js installation. The simulated API supplies a seat conflict and the test follows the customer back to selection.
2. On a computer with Docker Compose, Bash, Python 3, curl, Internet access to the image registry, and port 18765 free, run `bash tests/integration/run.sh`. This starts a separate WordPress site and MariaDB database, activates the plugin, publishes a shortcode page and books sample seats. It removes its disposable containers and volumes on exit. The GitHub workflow runs these same checks.
3. To repeat the API section against a separately provided **disposable demo**, run `python3 tests/staging_smoke.py 'https://YOUR-STAGING-SITE/wp-json/tbz/v1/' --disposable-demo`. Each run books two synthetic seats. Use the Compose test for repeatable runs from a clean database.
4. In staging, open the booking page on a narrow phone and a desktop. Complete the flow by keyboard, then with a screen reader. Check visible focus, spoken seat labels, scrolling, error feedback and the announced receipt. Leave a five-minute hold untouched and verify the seats become available to another browser.
5. Have a first-time installer follow the deployment guide on an approved Hostinger staging plan and record start time, finish time and blockers. Capture mobile loading and interaction timings under realistic network conditions. Record the observed values in the release evidence.

The automated UI test checks state and events. It provides no browser screenshots, assistive-technology certification or load measurements. For live availability, payments or tickets, complete the production gates in the blueprint first.

The first CI run exposed a missing WP-CLI invocation in the test setup. The corrected runner passed on commit `4908a83199b9f1ddaf647db0b79e1639c29a5609`. See [test environments](TEST-ENVIRONMENTS.md) for the proposed shared staging site.
