# TBZ Cinema Booking · Codex handoff

Checkpoint of 5 December 2026. TFI Buzz Zone is building a cinema-ticketing website and mobile app for Andhra Pradesh and Telangana, beginning with one operator-verified cinema pilot.

## Resume after a Codex credit or session interruption

Connect GitHub to the new Codex account or workspace and grant access to the private **tfibuzzzone-star/tbz_booking** repository. The latest website, operator and native work are on [development/pilot-customer-staging](https://github.com/tfibuzzzone-star/tbz_booking/tree/development/pilot-customer-staging). GitHub access, Hostinger access, WordPress staging access, and Razorpay access are separate.

### Prompt to paste into the next Codex chat

> Continue TBZ Cinema Booking from the private GitHub repository `tfibuzzzone-star/tbz_booking`, branch `development/pilot-customer-staging`. Read the repository's `AGENTS.md` and `RULES.md`, this README, and the latest checkpoint in `TBZ-Session-Handoff.md`. Before starting, check for newer verified work and preserve any uncommitted edits in the workspace.
>
> Use only the private Hostinger staging site at `https://staging.tfibuzzzone.com/` and its existing unpublished **TBZ Booking Test** page, ID **6**, for rollout and testing. Production is `https://tfibuzzzone.com/`, with its separate unpublished booking draft, ID **9082**. Keep production sales disabled and leave the live site and draft untouched unless the owner explicitly authorizes a later deployment.
>
> WordPress **0.7.10** and native app **0.3.0** can use the same fictional staging seats. With authorized staging access, check the installed plugin version and follow `TESTING.md` for the Caddy and WordPress pairing setup. Configure Razorpay Test Mode through private server configuration. Assign a separate checkout tester to the approved show. Use one active hold to exercise capture, cross-session recovery and ticket verification by the separately assigned box-office operator. Use a separate ended, unconfirmed hold to exercise the full Test Mode refund. Keep all secrets and OTPs out of chat, Git, and logs.
>
> The first cinema pilot still needs an operator-approved dated seating chart, screen measurements, one test show, an authorized test-seat allocation or operator sandbox, and a box-office-verified test ticket. Ravi Theatre in Kadapa is a candidate awaiting operator confirmation. Once real inputs are available, validate the assigned seats and test payment, expiry, duplicate notices and refunds. The native app is in `mobile/`. Check shared fictional seats on physical Android and iOS devices before connecting operator inventory and payment.
>
> At each verified milestone, update `TBZ-Session-Handoff.md` with the revision, artifact, environment, commands and observed results, what remains, and the first unfinished action. Save the work to an appropriate private Git branch so a new session can resume after another interruption. Keep estimates separate from verified milestones and mark the overall project complete only when its end-to-end acceptance checks pass.
>
> If the owner reports 80% credit use or a usage warning is visible in the session, pause new development. Push the latest safe checkpoint, link any package and record its verification status, then give the next teammate the first unfinished action. Keep pushing at coherent milestones because account-level usage may be unavailable in the session.

## Current status

- **Security fixes (0.7.14)** [TBZ Booking Preview 0.7.14](releases/TBZ-Booking-Preview-0.7.14.zip) rate-limits the booking API, runs the app only on staging (or when an administrator switches it on), upgrades safely and cleans up on delete. [How to switch it on for staging](TESTING.md#how-to-switch-the-app-on-for-staging) and [checkpoint 37](TBZ-Session-Handoff.md#checkpoint-37--wordpress-0714-fixes-the-review-findings-m-1-to-m-3-and-l-1-to-l-5--6-december-2026).
- **My bookings and QR ticket (0.7.13)** [TBZ Booking Preview 0.7.13](releases/TBZ-Booking-Preview-0.7.13.zip) adds My bookings saved on the device and a QR code on the ticket. [What to check](TESTING.md#0713-my-bookings-and-qr-ticket) and [checkpoint 36](TBZ-Session-Handoff.md#checkpoint-36--wordpress-0713-adds-my-bookings-and-the-qr-ticket--6-december-2026).
- **New booking app on WordPress (0.7.12)** [TBZ Booking Preview 0.7.12](releases/TBZ-Booking-Preview-0.7.12.zip) runs the new TBZ booking app at `/tbz-app/` and through `[tbz_booking_app]`, with no Node server. It uses fictional demo shows and takes no payment. [Install steps](TESTING.md#install-0712-on-staging-new-booking-app) and [checkpoint 35](TBZ-Session-Handoff.md#checkpoint-35--wordpress-0712-runs-the-new-booking-app--6-december-2026).
- **Latest staging plugin** [TBZ Booking Preview 0.7.10](releases/TBZ-Booking-Preview-0.7.10.zip), built at commit `f339211d0e05e8f59055598128ed396b121d1ceb`. A real Razorpay Test Mode payment and a cinema operator's verification are pending.
- **Hostinger staging:** desktop screenshots confirmed 0.6.0 on the [unpublished staging draft](https://staging.tfibuzzzone.com/wp-admin/post.php?post=6&action=edit). The current installed version needs readback before rollout. The shortcode is `[tbz_booking]`.
- **Production** The separate WordPress.com booking draft remains unpublished. [WordPress.com booking draft](https://tfibuzzzone.com/wp-admin/post.php?post=9082&action=edit)
- **Cinema data:** 1,492 provisional venue listings and zero operator-verified charts in the last checkpoint. Continue the [district verification queue](TBZ-District-Verification-Queue.csv) and use the [operator intake guide](TBZ-Operator-Pilot-Intake.md) and [chart CSV template](TBZ-Seat-Layout-Template.csv).
- **Native mobile** Android 0.3.0 has an installable APK and iOS has a verified bundle export. The mobile client can exercise shared fictional staging seats and show or compare the offline seat perspectives. Physical Android and iOS acceptance and operator booking remain pending. [Native app handoff](../mobile/README.md)

## 0.7.10 staging preview

A WordPress subscriber can use **TBZ Test Checkout** for one assigned show and pass the booking reference to a separate box-office operator. The customer can recover the receipt by reloading the same browser tab. [Customer checkout walkthrough](TBZ-Operator-Pilot-Intake.md#customer-checkout-on-staging)

## 0.7.9 staging preview

A staging administrator can request a full Razorpay Test Mode refund for a captured payment whose hold ended without a ticket. The retry uses the same provider idempotency key. [Test refund walkthrough](TBZ-Operator-Pilot-Intake.md#recover-a-razorpay-test-payment)

## 0.7.8 staging preview

A staging administrator can find and reconcile a saved Razorpay test payment after the original checkout session closes. [Payment recovery walkthrough](TBZ-Operator-Pilot-Intake.md#recover-a-razorpay-test-payment)

## 0.7.7 staging preview

A separate assigned operator can verify and record a ticket for one pilot show. The record keeps the first check, operator and Razorpay payment status at that time. [Operator box-office walkthrough](TBZ-Operator-Pilot-Intake.md#operator-box-office-verification-on-staging)

## 0.7.6 staging preview

The WordPress pairing screen connects one unpublished demo page to the native app for 45 minutes. Website and mobile holds use the same server inventory. [Shared staging setup](TESTING.md#shared-mobile-staging)

## 0.7.5 staging preview

Successful Razorpay test captures are linked to the associated rehearsal tickets. Ticket lookup checks the current provider status and blocks verification for a partial refund, full refund or provider outage. Existing seats and ticket references survive the upgrade. [0.7.5 plugin ZIP](releases/TBZ-Booking-Preview-0.7.5.zip)

## 0.7.4 staging preview

The [0.7.4 plugin ZIP](releases/TBZ-Booking-Preview-0.7.4.zip) includes optional [Razorpay hosted Test Mode](TBZ-Operator-Pilot-Intake.md#razorpay-hosted-test-mode-on-staging) in the administrator pilot rehearsal. A server-verified capture for an active hold can confirm a test ticket. The provider path requires staging credentials. Unconfigured installations retain the local payment simulator.

## 0.7.3 staging preview

The [0.7.3 plugin ZIP](releases/TBZ-Booking-Preview-0.7.3.zip) adds simulated payment outcomes and a show-specific test ticket check to the administrator rehearsal. The checkout keeps approved, declined, and pending test results distinct. The verification result lists the allocated seats in the pinned layout and has no admission value.

## 0.7.2 staging preview

The [0.7.2 plugin ZIP](releases/TBZ-Booking-Preview-0.7.2.zip) accepts optional [operator auditorium measurements](TBZ-Operator-Pilot-Intake.md#optional-screen-view-measurements) alongside a seating chart. A private rehearsal can use the approved measurements to estimate the view of the screen from a measured test seat.

## 0.7.1 staging preview

The [0.7.1 plugin ZIP](releases/TBZ-Booking-Preview-0.7.1.zip) adds comparison of two selected seats. Open **View from seat** and select **Compare two seats**. The comparison uses the simulated auditorium and preserves the existing staging reset and booking flow.

## 0.7.0 staging preview

The [0.7.0 plugin ZIP](releases/TBZ-Booking-Preview-0.7.0.zip) adds showtime cards, an interactive simulated view from the selected demo seat and a staging administrator reset. Confirmed demo seats stay booked until an administrator selects **Reset demo bookings for this show** and confirms. The reset respects the selected draft and show, preserves active holds and preset blocks, and leaves the separate operator rehearsal intact. Hostinger staging must declare the WordPress environment type as `staging`.

[Plan A and Pro seat-view plans](TBZ-WordPress-Hostinger-Blueprint.md#seat-view-product-plan)

## 0.6.0 staging preview

The [0.6.0 plugin ZIP](releases/TBZ-Booking-Preview-0.6.0.zip) adds a movie-first homepage, theatre search and a responsive booking flow. The full-width template applies to authorized previews of draft or private booking pages. In the staging dashboard, upload the ZIP to replace 0.5.0 and preview the existing booking draft. The plugin continues to use the same test inventory and database tables.

## Start locally

Run `node preview-server.mjs` from this directory. It listens on port 3000, or the value of `TBZ_PREVIEW_PORT`. The standalone demo keeps fictional booking state in the browser. The authenticated database-backed demo runs in WordPress using the plugin source in [tbz-booking/](tbz-booking/). Install [the 0.7.10 plugin ZIP](releases/TBZ-Booking-Preview-0.7.10.zip) on an isolated WordPress installation or the authorized Hostinger staging site.

- To regenerate the theatre data from the captured sources, run `python data/build_directory.py`. It writes the bundled directory JavaScript and working CSV. The saved snapshots are for review and can be compared with fresh exports.
- The integration checks in [tests/](tests/) use isolated WordPress 6.9.4 with PHP 8.3 and MariaDB 11.4, using Chromium and Playwright. The scripts expect the fixture described in [TESTING.md](TESTING.md).
- [TBZ-Session-Handoff.md](TBZ-Session-Handoff.md) has chronological checkpoints and source links. [The blueprint](TBZ-WordPress-Hostinger-Blueprint.md) documents the record hierarchy, live booking design and remaining integration expectations. Earlier preview URLs may refer to a previous Cloud runtime.

Secrets, WordPress account sessions, isolated test databases and live site backups are outside this handoff. The repository includes generated demo artwork and public-source theatre data. Revalidate the directory and operator-approved layouts before relying on them for live booking.
