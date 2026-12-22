# Staging rehearsal on a local WordPress copy · 5 December 2026

The owner chose Hostinger for staging, and that site had not yet been created. To start the pending checks in [QA](QA.md), this rehearsal ran them on a WordPress copy made with this repository's Compose files, using real Chromium browsers. This copy has no Hostinger network path, CDN or caching. Treat its timings as a lower bound and repeat every section on Hostinger.

## Environment

| Item | Value |
| --- | --- |
| Base revision | `9e04a0823eccec2e1959cf996e21f22e8ffa1b63` (main), then the changes listed below |
| WordPress | `wordpress:6-php8.3-apache` with `mariadb:10.11`, Twenty Twenty-Five, pretty permalinks, page `/tbz-booking/` containing the Shortcode block `[tbz_booking]` |
| Browser | Playwright Chromium. Phone runs used the iPhone 13 profile (390 × 844, touch) with 150 ms latency, 1.6 Mbit/s down and four-times CPU slowdown. Desktop used 1366 × 900 without throttling |
| Scripts | [`tests/browser/suite.cjs`](../tests/browser/suite.cjs), [`expiry.cjs`](../tests/browser/expiry.cjs), [`fit.cjs`](../tests/browser/fit.cjs) with axe-core 4.10.2 |
| Runs | One run per check on the final revision. Earlier runs on the base revision found the issues below |

## Results on the final revision

| Check | Observation | Result |
| --- | --- | --- |
| Phone journey: show list, seat map, select A1 and A2, hold, review, confirm | Receipt shows a `DEMO-` reference, show, time and seats A1, A2. Hold took 266 ms and confirmation 255 ms on the throttled profile | Passed |
| Desktop journey with B4 and B5 | Same states and receipt. Hold 61 ms, confirmation 49 ms | Passed |
| Page timings, phone (throttled) | First byte 153 ms, largest contentful paint 472 ms, show list visible 927 ms, layout shift 0 | Measured locally only |
| Page timings, desktop | First byte 35 ms, largest contentful paint 72 ms, layout shift 0.033 | Measured locally only |
| Accessibility scan (axe-core, WCAG 2.0/2.1 A and AA rules) on show list, seat map, review and receipt, phone and desktop | 0 violations on all 8 screens | Passed for automated rules |
| Keyboard only: Tab to a show, Enter, Tab to a seat, Space, Tab to Hold, Enter, Tab to Confirm, Enter | Each step reachable. Focus ring 3 px solid `#975413`. Focus moves to the new heading after each step | Passed |
| Two sessions with stale maps: A holds C3 and C4, then B tries C4 and C5 | B returns to the seat map with "Someone else selected one of those seats. Refresh the plan and choose again." C4 shows as held; C5 remains available | Passed |
| A confirms, then B reopens the show | C3 and C4 shown as booked | Passed |
| Two sessions click Hold on D1 at the same moment | Exactly one reaches review; the other returns to the map | Passed |
| Hold expiry: A holds City of Lanterns E8 at 16:31:09 UTC and leaves it | During the hold B sees "E8, held". After 303 s A's page returns to the seat map with "The hold expired. Choose your seats again." B then sees "E8, available" and holds it. This run loaded the base revision's script; the changes on this branch do not touch the timer or hold code | Passed |
| Seat map fit | iPhone 13 (390 px): seats 30 × 40 px, no sideways scroll. Pixel 7 (412 px): 33 × 41 px, no scroll. iPad Mini: 44 × 44 px. 320 px wide phone: 24 × 40 px and the seat map scrolls sideways inside its card, as before this change | Improved; 320 px still scrolls |

## Issues found and changed on this branch

1. **Heading outline after tapping.** The script moves focus to each new heading so screen readers announce the step. With a mouse or finger, the theme drew a box around that heading. The stylesheet now hides the outline for this programmatic focus unless the browser reports keyboard focus (`:focus-visible`).
2. **Small seats on phones.** Seats were 26 × 35 px on a 390 px phone and the map used about two-thirds of the card. Seats now size from the seat map's own width (CSS container units) with the previous viewport sizing as a fallback, and the card's inner padding is smaller below 480 px. A 320 px phone still scrolls the map sideways.
3. **Repeated conflict message.** The server already says "choose again", and the client added "Please select your seats again." The client now adds its hint only when the server message lacks "again". The existing UI smoke test still passes in both URL formats.

Changed files: `tbz-booking/assets/app.css` and `tbz-booking/assets/app.js`. `tbz-booking.php` is unchanged. The downloadable `dist/tbz-booking.zip` is unchanged and still matches the reviewed 0.1.0 files in [RELEASE](RELEASE.md). Before packaging, raise the asset version in `tbz_enqueue_assets()` so browsers fetch the new CSS and JavaScript. Then rebuild the ZIP and record new checksums.

## Still required on Hostinger

- Fresh installation timed by a first-time installer, following [DEPLOY](DEPLOY.md).
- The same checks through Hostinger's HTTPS, caching and CDN, including the REST cache exclusions.
- A real iPhone and Android phone, and VoiceOver or TalkBack reading the seat labels and receipt.
- Field timings on a mobile network for the targets in the [blueprint](BLUEPRINT.md).

## Review status

Author of this rehearsal and of the three changes: a Claude Code session acting for Agent 4 (customer experience) and Agent 5 (QA). Under [AGENTS](../AGENTS.md), a different session must review these changes as Agent 5, and Agent 6 must approve them before they are packaged.
