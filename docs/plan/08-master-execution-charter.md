# 08 · Master execution charter — proposed extension to Round 5
Date: 28 Nov 2026. Status: DOCUMENTED / REVIEW REQUIRED / DEVELOPMENT NOT AUTHORIZED by this extension. Existing Round 5 is retained; it approves the original plan and four mockups only. This extension adds acceptance requirements to the existing 82 tasks, not a second competing backlog. Before development, Orch-16 must reconcile these requirements into task cards, estimate capacity and obtain fresh Rev-14/15 review plus owner approval. Existing operations may monitor and maintain agreed workflows; no new build or deployment based on this extension until approval.

## North star
Make TFIBuzzZone the most trusted and engaging Telugu-first global cinema platform, aspiring to exceed IMDb's catalog, Box Office Mojo's trade intelligence, Rotten Tomatoes' transparent ratings, Letterboxd's discovery and cinematic experience, and leading international entertainment publications' editorial quality within the target market. Internal 10/10 is an evidence-based release gate, not proof of global ranking. English global UI and Telugu-language experience. No fabricated data, no unlicensed reuse, Coming Soon stays ON.

## Project structure and ownership
Existing docs/plan/00–07 and docs/teams/00–10 remain binding. This file, 09-data-source-runbook, 10-newsroom-editorial-design and 11-operations-acceptance supplement them. Resolve any contradiction before dispatch; stricter source and safety rules apply. Logical roles do not imply independent continuously running processes. Claude retains single writer of register and release control; ChatGPT independently checks and routes issues through GitHub issue #1, not a second production writer.

| Team / primary owner | Work and method | Output / acceptance |
|---|---|---|
| 00 Int-19 | inventory plugins, logs and backups; stage and verify reversible release | X tasks; staging, rollback snapshots, actual sync evidence; Orch-16 reviews Int-19's work |
| 01 Dev-01 | shared tokens, homepage hero, navigation, source-aware components; apply on staging | H tasks; consistent theme, tile values match canonical records, five widths |
| 02 Dev-02 | newsroom research, editorial calendar, visual story briefs, approved post bodies | N tasks plus 10-newsroom; original sourced articles, rights checks, human approval |
| 03 Dev-03 | article templates, story formats, poster/still components, reading rhythm, share previews | A tasks plus 10-newsroom; rendered mobile/desktop comparisons, no redundant UI |
| 04 Dev-04 | import cleared film facts; validate IDs, aliases, years, languages, credits and release status | M tasks; idempotent batches and dossier completeness report |
| 05 Dev-05 | collect official box office, normalize basis, build canonical reporting records and shared view | B tasks; reconcile tile/dossier/hub/trade; no invented values |
| 06 Dev-06 | critic directory and discovery, approved score import, reader consent/moderation and separate meters | R tasks; threshold, dedupe, calculation and clearance tests |
| 07 Dev-07 | reusable film card, search, year/genre/language/actor/director filters | E tasks; known-answer queries, paging and no duplicate cards |
| 08 Dev-08 | person IDs, filmographies, credits and cleared photos | team 08 tasks; reciprocal film/person links and dedupe |
| 09 Dev-09 | release dates, official trailers, countdowns and featured Varanasi coverage | team 09 tasks; verified date and timezone, official player |
| 10 Dev-10 | Telugu experience, legal drafts, social handoff, arcade UI only | T tasks; Telugu legibility, approval gates, no game activation |
| QA-11 / QA-12 / QA-13 | functional / visual-accessibility / regression-performance testing respectively | independent logs and screenshots, actual revision IDs |
| Rev-14 / Rev-15 | each scores all 7 original rubric dimensions; lead visual / functional respectively | both 10/10, no open critical/high/medium defects |
| Data-18 | verify sources and record change sets; never author them | source URL, clearance, cutoff, validation result |
| Rel-17 | diagnose failures, checkpoint restart once then backup under lease | failure/recovery record, no double writes |
| Orch-16 | priority, dependencies, ACK, register and fencing; owner escalation | canonical register, weekly/monthly roadmap, sign-off |
| Int-19 | compare before apply, backup, approved hash, smoke and rollback | tested artifact equals deployed artifact; release within Coming Soon |

## Dispatch and gates
1. Wave 0: verify credentials/connector scope, source register 939, reporting 627, staging, rollback, browser availability, current counts, capture baseline. Create register only through Orch-16. Reconcile extended requirements and review plan first.
2. Prioritize P0 integrity/security/consent and blockers; then shared style and data components, catalog, ratings, newsroom/article, discovery, social. Development only in private drafts/staging; no parallel writes to same page/record; no full staging-to-live sync.
3. Each assignment must include task ID, owner, scope, dependency, requirements, source/clearance, acceptance, rollback, draft revision/hash, checkpoint, evidence and next receiver. ACK repeats goal/criteria; QA fails return to developer; both independent reviewers must pass before release. Retest changed revisions and dependent pages.
4. Follow 03/06 for timeboxes, ACK retries and leases; hourly is maximum scheduled check here, not one-minute restart guarantee. Backups are role substitutions, not extra concurrent capacity. No completion deadline promise.
5. Phase integration: 14 cross-page checks in 07 plus editorial benchmark criteria in 10. Owner explicitly authorizes public launch; no posts/spend before approval.

## Proposed dual-platform coordination extension
See [15-cross-platform-orchestration.md](15-cross-platform-orchestration.md) and [16-cross-platform-drill.md](16-cross-platform-drill.md). Role ownership becomes transferable between Claude and ChatGPT only after independent pre-production review, owner authorization and successful isolated failover drills. Until that activation, the existing single-writer/operations rules remain binding. No automatic production takeover on lease expiry; external write fencing or confirmed manual serialization is required.
