=== TBZ Cinema Booking Preview ===
Contributors: tfibuzzzone
Requires at least: 6.0
Tested up to: 6.9
Requires PHP: 7.4
Stable tag: 0.7.19
License: Proprietary (TFI Buzz Zone). Bundled fonts: SIL Open Font License.

Fictional cinema booking demo for Andhra Pradesh and Telangana. Demo films, demo shows and illustrative seat maps; no payment is taken.

== Description ==

* `[tbz_booking_app]` embeds the new TBZ booking app: home, films, cinema directory (1,492 public listings plus 2 fictional demo cinemas), every cinema opens a seat map, live seat map per show, best seats for me, 7-minute seat hold, confirm, ticket with QR code, My bookings saved on the device, Telugu and English.
* The app also runs full screen at `/tbz-app/` (or `/?tbz_app=/` with plain permalinks).
* The app talks to the REST namespace `tbz/v2` on this site. Seats are locked in InnoDB transactions, so a seat can never be held or booked twice.
* `[tbz_booking]` keeps the earlier 0.7.x preview, staging pilot, box office and Razorpay Test Mode features unchanged.
* The app and the tbz/v2 API run on staging, development and local sites (WordPress environment type, `WP_ENVIRONMENT_TYPE`). On a production site they start switched off; an administrator can switch on "TBZ Booking App (demo)" in Tools → TBZ Booking App.
* Tools → TBZ Booking App shows the address, the environment, the demo data status and lets an administrator switch the app on or off.

== Installation ==

1. Plugins → Add New → Upload Plugin → choose `TBZ-Booking-Preview-0.7.19.zip` → Install Now → Activate (or Replace current with uploaded).
2. Settings → Permalinks → Save Changes (refreshes the `/tbz-app/` address).
3. Create a page with the shortcode `[tbz_booking_app]` and view it.

== Changelog ==

= 0.7.19 =
* Booking shows recovery controls and the browser's reported error for failed app startup, JavaScript render errors and WebGL failures. A lost graphics context leaves the textual seat facts and the seat map available.
* iPhone and iPad use the first Real Hall tier and initialize the viewer when opened. The existing 0.7.18 Demo Hall companion remains compatible.

= 0.7.18 =
* App: Real Hall View (RH-02 to RH-05). On a screen with a hall capture, "View from seat" opens the captured hall (Gaussian splat) from the seat's seated eye level: a preview picture at once, then the hall, then full detail. The hall is darkened for a show and lit by the trailer on the screen (lights-up switch), sound comes from the screen and turns with the head (tap Sound), and on phones moving the phone looks around ("Look around by moving your phone"). Comfort notes in English and Telugu: screen size, look-up and turn angles, heads in front. Halls without a capture, or browsers without WebGL 2, keep the drawn 3D view.
* Install and activate the optional TBZ Booking Demo Hall plugin ZIP to enable the synthetic Real Hall preview. The assets are delivered separately to fit the WordPress upload limit. The drawn 3D view serves other halls.

= 0.7.17 =
* App speed (G-03): the home, film and show pages paint from the page itself and the first API answer, before the app's JavaScript has loaded (about 1–2 s instead of 6–8 s on a mid-range phone over 4G); the app takes over without anything moving. The seat map is one light drawing that answers a tap within a frame, and seats tapped before the app finished loading stay picked. Web fonts load after the page is on screen.
* App accessibility (G-10): the seat map zooms (− / + buttons and two-finger pinch) to seats of at least 44 × 44 px and pans; seats stay checkboxes with "checked" state and spoken labels for screen readers and keyboards.
* App resilience: a "busy" answer from the server is retried automatically (after Retry-After) before a plain message with Try again appears; when the live seat stream is refused or drops, seat status is polled instead.

= 0.7.16 =
* App: booking path home → film → show → seats → review in at most 4 taps (3 from the featured film's next shows on the home page). Continue holds the seats and opens a review step with seats, price breakdown, cinema, time and plain rules (demo, no payment, no account) before Confirm.
* App: mood colour per film (from the poster when one exists), larger artwork and a premium home hero; skeleton loaders instead of spinners; the next screen's data is prefetched; the page paints before the fonts finish loading and no longer shifts while loading.
* App: every error (offline, not found, seat just taken, hold ended, 429 too many tries, 503 upgrading, 403 switched off) shows a plain message in English and Telugu with a button that fixes it. Search box on the home page and search in the header open /search.

= 0.7.15 =
* Fix: the plugin ZIP is under 2 MB (was 5.1 MB), so it uploads on hosts with upload_max_filesize = 2M. The app now ships only the ten font weights it uses, as WOFF2 files (Inter: Latin and UI symbols; Noto Sans Telugu: every glyph). No feature changes.

= 0.7.14 =
* Security: holds, confirmations and releases are rate limited per visitor IP address (20 holds, 30 confirmations, 30 releases per minute), then HTTP 429 `rate_limited` with Retry-After. Only REMOTE_ADDR is used; sites behind a trusted proxy can use the filter `tbz_v2_client_ip`.
* Security: the app and the tbz/v2 API are on only where `wp_get_environment_type()` is staging, development or local, or after an administrator switches on "TBZ Booking App (demo)" in Tools → TBZ Booking App (confirmation required on production). Otherwise /tbz-app/ shows a "switched off" page and tbz/v2 answers 403 `disabled`.
* Fix: the schema upgrade after a ZIP upload runs under a database lock in one request; other visitors get 503 with Retry-After instead of an error page. A failed upgrade is logged and retried at most once an hour. The theatre directory is replaced in one transaction.
* Fix: GET /shows/{id}/seats answers 404 for an unknown show; theatre search uses one prepared query.
* Fix: deactivation removes the /tbz-app/ rewrite rule; deleting the plugin removes its tables, options, cron events and the app copies in uploads (uninstall.php); copies of older versions are cleaned up.
* Fix: sub-folder and plain-permalink copies rewrite only the exact base path in quoted URLs.
* New table wp_tbz_v2_rate (schema 2).


= 0.7.13 =
* New: My bookings at /tbz-app/bookings (header link next to Cinemas). Confirmed bookings are saved in the browser (localStorage) and listed upcoming first, past below.
* New: the ticket shows a QR code (encodes TBZ:<reference>) and opens from the saved copy at /tbz-app/ticket/<reference> without calling the API.
* New: "Add to Home Screen" tip on the ticket. Still a demo ticket, not valid for entry.
* Unchanged: tbz/v2 API, tables, [tbz_booking], staging pilot, box office and Razorpay Test Mode.

= 0.7.12 =
* New: the TBZ booking app (platform/app web export) runs inside WordPress at /tbz-app/ and through [tbz_booking_app].
* New: REST namespace tbz/v2 with the platform API contract (regions, theatres, layouts, movies, shows, seats, holds, confirm, release).
* New: tables wp_tbz_v2_* created on activation or upgrade; demo shows generated for today and the next 3 days (Asia/Kolkata) and refreshed daily.
* New: Tools → TBZ Booking App admin page.
* Unchanged: [tbz_booking], tbz/v1 routes, staging pilot, box office and Razorpay Test Mode.

= 0.7.11 =
* Native pilot checkout resumes with a replacement pairing for the same show and customer.
