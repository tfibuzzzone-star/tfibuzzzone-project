# TBZ Booking

## Goal

Build the world's best cinema-booking website and apps (web, iPhone, Android, Windows, Mac) for Telugu cinema, Andhra Pradesh and Telangana first: premium, fast and fair on the first try, Telugu and English, with a near-exact 3D view from every seat. The full brief with 20 measurable targets is in **[docs/GOAL.md](docs/GOAL.md)**.

## Start here

New to the project, person or AI? Read these in order. The new booking platform lives in [`platform/`](platform/); the WordPress demo described further down is the older version.

1. [docs/GOAL.md](docs/GOAL.md): the goal and its 20 measurable targets.
1. [AGENTS.md](AGENTS.md): how the 8 agents work and how changes reach `main`.
2. [PLATFORM-HANDOVER.md](PLATFORM-HANDOVER.md): goal, decisions, status and the "Next action".
3. [docs/TASKS.md](docs/TASKS.md): task board (done, in progress, next).
4. [docs/RUNBOOK.md](docs/RUNBOOK.md): install, run and test everything, step by step.
5. [docs/DEBUGGING.md](docs/DEBUGGING.md): symptom → cause → fix, logs, database, screenshots.
6. [docs/TECH-STACK.md](docs/TECH-STACK.md): every tool, its version, why it is used and its cost.
7. [docs/TESTING.md](docs/TESTING.md): all test commands (added by the QA agent in task T-022).

TBZ Booking is a movie-seat booking project from TFI Buzz Zone. Its first audience is Andhra Pradesh and Telangana. The WordPress plugin in this repository lets a visitor try the booking flow using sample shows and seats. A demo confirmation has no admission value and no money changes hands.

## Run the demo

1. Open a WordPress staging site where you can install plugins.
2. Download the [ready-to-install ZIP](dist/tbz-booking.zip), then upload and activate it in WordPress.
3. Create a page, add the Shortcode block, paste `[tbz_booking]`, and publish it on staging.
4. Open that page as a visitor, select a show and seats, and complete a demo booking.

The [installation guide](docs/DEPLOY.md) covers the exact clicks, what success looks like, and how to undo the installation. Allow one hour for a first staging walkthrough if WordPress, HTTPS and administrator access are already available. Actual time depends on the host.

## Find your starting point

| If you are… | Start here |
| --- | --- |
| Picking up the project history and current status | [Master handoff](HANDOFF.md) |
| Comparing leading cinema booking experiences | [Reference products](docs/BENCHMARKS.md) |
| Setting up the booking page | [Installation and acceptance checks](docs/DEPLOY.md) |
| Continuing as a project agent | [Agent roles and handoffs](AGENTS.md) |
| Reviewing or approving a change | [Rules and evidence](RULES.md) |
| Adding a real theatre, planning payments or extending the service | [Architecture and delivery roadmap](docs/BLUEPRINT.md) |
| Looking for the installable source folder | [WordPress plugin](tbz-booking/) |

The customer journey can be tried on a compatible WordPress server. Real sales require verified venue layouts, a live inventory agreement and payment operations. Track those milestones separately from the staging demo.

[Independent test results](docs/QA.md) · [Release decision and reviewed file checksums](docs/RELEASE.md)

## Regional theatre catalogue

See the [seat layout intake guide](catalogue/README.md) and the [directory research records](catalogue/research.json) for Andhra Pradesh and Telangana.
