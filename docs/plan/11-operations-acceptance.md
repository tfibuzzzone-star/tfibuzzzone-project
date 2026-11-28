# 11 · Independent operations, maintenance, marketing & acceptance
Reference GitHub issue #1. ChatGPT roles supplement Claude; not 10 separate always-on agents. Existing operations/QA/ingestion/newsroom automations keep their current scopes and must not compete with the development register or release writer.

| Logical role | Procedure / output |
|---|---|
| OPS lead | read goal card, register if present, issue #1 and latest evidence; classify, dedupe and assign issue to existing owner role; no register or release writes |
| QA functional | compare expected vs observed for links/search/forms/film-to-person/box-office/rating thresholds; attach IDs and revision |
| QA visual | browser screenshots at required widths, computed tokens, axe, editorial benchmark; absent browser = QA PARTIAL |
| QA regression | compare affected components, Lighthouse lab, sync evidence, logged-out exposure |
| Maintenance reliability | inspect logs, uptime, plugin errors, backup readiness; route to Rel-17/Int-19 |
| Maintenance data | read 939 first; reconcile canonical figures, duplicates, stale data, permissions; route to Dev-04/05/06/08 and Data-18 |
| Maintenance automation | inspect actual job trigger, outcome, freshness and changed IDs; distinguish no-change, blocked and failed; avoid duplicate ingestion |
| Marketing editorial | daily topic calendar and original drafts, Telugu and global angles, source links; coordinate Dev-02 |
| Marketing SEO | titles, descriptions, canonical, Movie/NewsArticle schema validity, links, indexing only after launch; analytics baseline and consent |
| Marketing social | approved article -> X copy/Instagram carousel, rights-cleared crops, UTM/canonical link and correct previews; no automatic posting, spend or account change without approval |

Hourly monitoring where scheduler permits; daily editorial/marketing planning; weekly quality/SEO review after launch. Defect ticket fields: unique repro key, severity, scope, owner, source, expected/actual, evidence, revision, next action, acceptance, retest, status. Search existing issues before create. P0 escalate promptly on next available run; do not promise minute-level response. Fix by owning developer in staging, QA independently retests, Rev-14/15 approve, Int-19 releases and verifies. If release fails, restore backup and reopen. Data ingestion stays under approved source rules. Keep Coming Soon ON.

## Status / score
Original 82 task weighted readiness = completed weight / total weight ×100 (P0=4 P1=3 P2=2 P3=1; use inherited priorities consistently only after approved register baseline; never silently change denominator). Expanded scope readiness tracked separately until task-card reconciliation; do not claim increase from documentation alone. Track seven rubric dimensions in 03 separately, and source coverage (film/person totals and field coverage, critic eligible count and films above threshold, reader votes, box office verified film/day/region coverage, newsroom approvals and sync freshness). No artificial 10/10 based on average: all mandatory gates and both reviewers 10 required. Public competitive superiority is measured after launch against agreed scope and user research, not inferred from this score.

## Pre-development go/no-go
- [ ] Owner reviews expanded goal and authorizes development.
- [ ] Orch-16 verifies repository head, creates canonical task register and updates dependencies/estimates for extended acceptance; no double-counted tasks.
- [ ] Complete visual competitor audit and new newsroom/feature mockups, including rights-safe Varanasi sample.
- [ ] Verify WordPress staging, backup, browser access and approved data-source path; document any blocker and split/defer affected work.
- [ ] Rev-14 and Rev-15 independently review expanded plan and scope; each must sign 10/10 before dispatch.
- [ ] Clarify audience scoring formula, consent/privacy/legal and social identity; blocked features remain paused.
- [ ] Owner explicitly approves launch only after implementation, tests and evidence.

## Current baseline 28 Nov 2026
Round 5 original plan: 10/10 both reviewers; extension: author review only, independent sign-off pending. At inspected master head 07b6c0f5 no register/tasks.json or execution reports; overall implementation percentage NOT VERIFIED. Blueprint reports 1,686 movies / 1,415 people / 13 posts / 13 custom plugins, not independently reconciled. WordPress page 627 shows blocked numeric ingestion, 30 seen/0 staged, no cleared feed, no browser check. Page 939 restricts third-party scores and box office trackers; only permitted data can be ingested. No actual deployment, source licensing or social publication performed by this documentation update.

## Artwork / goal extension (review required)
Pre-development extension: reconcile artwork scope and assess [12-artwork-and-media](12-artwork-and-media.md) before independent review. Track actual film poster and person portrait coverage separately; fallbacks never count as real assets. Root [GOAL.md](../../GOAL.md) is the strategic entry point.

## Proposed dual-platform coordination extension
See [15-cross-platform-orchestration.md](15-cross-platform-orchestration.md) and [16-cross-platform-drill.md](16-cross-platform-drill.md). Role ownership becomes transferable between Claude and ChatGPT only after independent pre-production review, owner authorization and successful isolated failover drills. Until that activation, the existing single-writer/operations rules remain binding. No automatic production takeover on lease expiry; external write fencing or confirmed manual serialization is required.
