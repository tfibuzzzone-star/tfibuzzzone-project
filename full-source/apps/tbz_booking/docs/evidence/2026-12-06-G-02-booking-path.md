# G-02 / G-01 / G-03 / G-13 / G-19: booking path home → film → show → seat → review

- **Targets ([docs/GOAL.md](../GOAL.md))**: 2 (≤ 4 taps home → review; time to hold two seats < 40 s; sticky bar with seats, total, Continue), 3 (skeletons, prefetch, CLS ≤ 0.05), 13 (every error state offers a recovery action), 19 (no account wall before the seat map), 1 and 16 (mood colour, larger artwork; every new string in English and Telugu).
- **Date**: 6 December 2026. **Agent**: Agent 4 · App developer.
- **Before**: `main` at `ee329e2`. **After**: branch `dev/wave1-booking-path` (commits from `535c083`; app code measured is the code in plugin release 0.7.16).
- **How**: `node platform/e2e/support/measure-booking-path.mjs <web url> --runs N --path card|hero --network 4g --cpu 4` (added in this change). A scripted Playwright run waits for each next control, then taps it (no reading time), so the number is the app's own share of "time to hold two seats": network + rendering. "Held" = the Confirm button is enabled (the seats are held on the server). CLS is summed over the whole run with a `layout-shift` PerformanceObserver; home LCP from `largest-contentful-paint`.
- **Device / browser**: headless Chromium 158.0.8127.36 (Playwright 1.63.0), viewport 390 × 844 (mobile, touch, unless noted), shared 4-vCPU Intel Xeon 2.1 GHz cloud container (load average about 4 during the "after" runs because other agents were testing in parallel; "before" ran on a quieter machine).
- **Network profile "4G mid-range Android"**: Chrome DevTools emulation, 150 ms RTT, 9 Mbit/s down, 1.5 Mbit/s up, CPU slowed 4×. Servers: the E2E API (`tbz_e2e_a4`, seeded demo data) and the static web export on 127.0.0.1.

## Paths and taps

| Path | Before | After |
| --- | --- | --- |
| Home film card → film page show → Best seats (2) → Hold/Continue | 4 taps to two seats held, **no review step** (Confirm sat in the seat-map bar) | **4 taps to the review step** with two seats held |
| Featured film: home hero "Next shows" time → Best seats (2) → Continue | not possible (hero only linked to the film page) | **3 taps to the review step** |
| Picking seats by hand (card path) | 5 taps (card, show, seat, seat, Hold) | 5 taps (card, show, seat, seat, Continue) |

Review step: seats, per-tier price breakdown (n × price), booking fee "None", total (equals the sticky-bar total, checked by `e2e/booking-path.spec.ts`), cinema + screen + locality, date + time + format + language, hold timer, and four plain rules: demo with no payment, seats kept until the timer ends, change or release at no cost, no account needed. Primary action Confirm; secondary Change seats (releases the hold, keeps the picks).

## Time to hold two seats (scripted, no think time)

| Run set | Runs | Median held (ms) | Range (ms) | Median seat map visible (ms) | Median CLS | Home LCP (ms, typical) |
| --- | --- | --- | --- | --- | --- | --- |
| Before, card path, 4G + CPU 4× | 5 | **6 171** | 5 954 – 6 413 | 5 481 | 0.017 | ≈ 3 240 |
| After, card path, 4G + CPU 4× | 9 | **5 647** | 4 753 – 6 918 (first 5 runs) | 4 913 | **0** | ≈ 2 850 |
| After, hero path, 4G + CPU 4× | 5 | **4 689** | 4 424 – 4 949 | 4 098 | **0** | ≈ 2 690 |
| After, card path, 4G + CPU 4×, 1 280 px | 5 | 5 456 | | 4 856 | 0 | |
| Before, card path, no throttling | 5 | 2 704 | | 2 531 | 0.007 | |
| After, card path, no throttling | 5 | **1 995** | | 1 789 | 0 | |

Raw "before" runs (card, 4G): 6 171, 6 062, 5 954, 6 413, 6 208 ms held; seat map 5 649, 5 444, 5 477, 5 822, 5 481 ms. Raw "after" runs (hero, 4G): 4 689, 4 722, 4 424, 4 949, 4 520 ms held.

Result: the scripted share of "hold two seats" is about 5 s on emulated mid-range 4G, so the < 40 s median target is left to human reading and choosing time; it still needs the tester study (9/10 unaided) that GOAL target 2 asks for. CLS on the booking path went from 0.017 to 0 (target ≤ 0.05): pass. Home LCP ≈ 2.7–2.9 s on emulated 4G with 4× CPU is above the 2.0 s target: open (the 1.1 MB entry bundle of React Native Web + Expo Router dominates; see next steps).

## What changed and why it moves the numbers

- **Fewer, clearer steps (target 2)**: home hero shows the featured film's next shows (one tap to its seat map); film page lists only upcoming shows, nearest first; Continue holds the seats and opens the review at once (optimistic), Confirm unlocks when the hold arrives. The sticky bar always shows the seats, "n seats", the live total from the first tap and the next action.
- **Speed (target 3)**: a response cache with prefetch (`cachedApi`/`prefetch`/`peek` in `src/lib/api.ts`): the app shell starts loading the film list and the featured film's shows before the home screen code arrives (`warmStart`); film cards prefetch on hover/focus/press-in; the film page prefetches its nearest show's seats; show buttons prefetch on hover; the show page renders from the prefetched data on its first frame and refreshes seat status in the background (without re-rendering the map when nothing changed). Web fonts use `font-display: fallback` and the app no longer waits for all ten font files before painting. The 3D seat view and the ticket/QR load on demand (`React.lazy`).
- **No layout shift**: poster boxes and the hero's "Next shows" row have fixed sizes before data arrives; `public/index.html` removes the 8 px body margin that shifted the page when styles loaded.
- **Skeletons everywhere**: home, film, show, cinemas and the generic loading state are skeletons (`Bone`/`Skeleton` in `src/components/ui.tsx`, pulse off with reduced motion). No spinner remains on a page load.
- **Recovery (target 13)**: `src/lib/errors.ts` maps every failure to a plain EN/TE title and body; `ErrorState` always has a recovery button. Seat-map failures appear in the sticky bar with one fixing button: 409 seat taken → "Choose other seats" (picks the next best free block), 410 hold ended → "Choose seats again", 429 → "Try again", 503 upgrading → "Try again", 403 switched off → "Back to shows", 409 show started → "Back to shows"; offline → "Try again"; 404 film/show/cinema/seat map → "See all films" / "Find a cinema". Empty states (no films, no shows, no cinemas) have a button too.
- **Guest (target 19)**: no sign-in anywhere before or after the seat map; checked by text on every step of the flow in `booking-path.spec.ts` ("guest flow: no account wall").
- **Visual (target 1)**: mood colour per film from the poster's dominant hue (`src/lib/posterColor.web.ts`, canvas; needs CORS on the image host) or the generated palette when there is no poster; used for the hero gradient, glow behind the large poster and the show header. Larger artwork (home hero poster 240 px desktop / 118 px phone, film page 260 / 132 px).
- **Search entry**: a search box on home (`search-entry`) and a search button in the header (`nav-search`) open `/search` (route built separately).

## Initial JavaScript

| | Before | After |
| --- | --- | --- |
| Runtime + common + entry (raw) | 1 218 909 bytes | 1 236 429 bytes |
| Entry (gzip) | 297 672 bytes | 297 632 bytes |

Initial JS stayed the same size (+17.5 KB raw in the shared chunk for skeletons, error states and the cache); routes are already split per screen, and the 3D view (855 KB `viewer` chunk + 8.5 KB `SeatView` chunk) loads only when opened.

## Tests

- `platform/e2e/booking-path.spec.ts` (16 tests): 4-tap card path with review contents, 3-tap hero path, sticky-bar total from the first tap and Change seats, skeletons on home/film/show, recovery buttons for 409/410/429/503/403/offline/404 film/show/cinema (faked with `page.route`), guest flow with no account wall, search entry points, Telugu review on a 390 px phone with no sideways scroll.
- `a11y.spec.ts` adds the review step page. `seatview.spec.ts` M-7 check now waits for the live seat refresh (the map is hidden during the review step).

## Screenshots (not in Git)

Taken at 390 px (2× device scale) and 1 280 px from the "after" build: home skeleton, home, film, seats, review, 409 recovery, 404 film, Telugu review. Paths are listed in the pull request.

## Next steps

- Home LCP: the 1.1 MB entry bundle (React Native Web, Expo Router, React) is the floor; options are static rendering of the home shell (`web.output: "static"`), or an HTML/CSS skeleton in `public/index.html` so the first paint does not wait for JavaScript.
- API responses are not compressed (`/v1/movies/<id>` is 42 KB of JSON): gzip/brotli on the API is a Backend task.
- The < 40 s and 9/10-unaided targets need a moderated tester run.
