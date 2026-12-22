# TBZ Booking handoff

## The story so far, in everyday language

TFI Buzz Zone wants people in Andhra Pradesh and Telangana to book the exact cinema seat they choose. Imagine a customer in Kadapa picking a cinema, show and seat. The row label, seat number and aisle on the phone must match the auditorium. The cinema must also recognize the booking when the customer arrives.

The owner chose a separate private GitHub repository for the booking app. WordPress on Hostinger is the planned backend. This repository is the shared working record for the agents who build, review and approve each stage.

## What we know about theatres

The earlier planning conversation identified five candidate theatres. Their names, operator permissions and exact seat plans have not been verified in this repository. Before importing a real screen, obtain the operator’s current plan, town or city, state, address and PIN. Count seats by row, mark gaps and aisles, reconcile the total, and record who verified the plan and when. A cinema listing alone cannot establish its seat map or inventory rights.

## Where the work starts

The first milestone is an installable WordPress demonstration with fictional inventory. Choosing seats and confirming a demo reservation gives the team a way to test the journey before connecting a theatre. A demo confirmation does not collect payment or grant admission.

For the next agent, start at [README](README.md), follow [agent assignments](AGENTS.md) and [project rules](RULES.md), and check the [blueprint](docs/BLUEPRINT.md) and [QA record](docs/QA.md) before describing anything as ready. The first live milestone requires an operator-approved pilot screen and a reliable way to coordinate availability with the box office. Record evidence for that milestone in GitHub.

## Regional catalogue development · 4 December 2026

The [theatre research list](catalogue/research.json) records one sourced venue in each state. Both need operator evidence before any real screen is offered. The [sample catalogue](catalogue/example.json) shows both state branches down to individual seats. Within each layout, list rows from top to bottom as drawn on the operator plan and positions from left to right. Preserve printed labels and insert a position wherever an aisle or physical gap occurs. Use a new layout ID when the plan changes.

From the repository root, run `python3 catalogue/validate.py catalogue/example.json` and `python3 -m unittest discover -s catalogue`. These development checks run separately from the WordPress demo. A passing check confirms structural consistency only. The next data task is to obtain one dated operator seat plan, confirm its orientation relative to the screen, reconcile the physical seat count and have it independently reviewed. The next hosting task is a private staging deployment. The owner deferred phone testing after the Playground upload returned an expired-link message.

## Deployed WordPress snapshot · 4 December 2026

The [WordPress handoff](wordpress-handoff/README.md) preserves the implementation currently installed on tfibuzzzone.com. Use its latest [checkpoint](wordpress-handoff/TBZ-Session-Handoff.md) to resume work on WordPress draft 9082. The historical implementation at the repository root and its release evidence remain available for comparison.

- Outcome and scope. Preserve the deployed 0.4.0 source, catalogue snapshots, test fixtures, plugin package and account handoff.
- Owner. Agent 1, this Codex session.
- Evidence. The original isolated WordPress and MariaDB checks are recorded in the snapshot. The 0.4.0 ZIP and source were checked when packaging the handoff.
- Review and approval. This commit archives a checkpoint. It proposes no software release and carries no new independent release approval.
- Next action. Obtain the first operator’s chart and test inventory, then run the booked-seat and payment pilot with ticket confirmation.

## Local staging rehearsal of the 0.1.0 root demo · 5 December 2026 (historical)

The owner chose Hostinger for the private staging site. While that site is being created, the pending browser checks ran on a local WordPress copy built from the Compose files. The [rehearsal record](docs/REHEARSAL-2026-12-05.md) lists the environment, measurements and results. The booking journey, keyboard use, automated accessibility rules, competing holds and five-minute expiry all passed there. Three interface issues were found and changed on branch `qa/staging-rehearsal-2026-12-05`: a heading outline after tapping, small phone seats and a repeated conflict message. The ZIP in `dist/` still contains the reviewed 0.1.0 files.

Next actions, in order:
1. A separate session reviews the branch as Agent 5 and Agent 6 decides whether to merge and repackage it.
2. The owner creates the Hostinger staging WordPress site, ideally on a temporary Hostinger domain first, and sends its address. Then install the plugin, publish the page and repeat `tests/browser/*.cjs`, the deployment walkthrough and a real-phone screen-reader check there.
3. Agent 2 obtains one dated operator seat plan for the first pilot screen.
