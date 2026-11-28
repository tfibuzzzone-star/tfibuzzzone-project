# Team 02 · Newsroom

**Owns:** Newsroom 15 · Bollywood 9 · Hollywood 10 · OTT 12 · Analysis 14 · post bodies (see `../plan/02-ownership-map.md`).
**Developer:** Dev-02. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Readers find fresh, approved, well-organised news fast; nothing unapproved is ever published.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-02 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (6: P1 2, P2 3, P3 1)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| N-01 | Newsroom feed layout with category filter chips | P1 | H-02 | Token audit passes; chips ≥ 44 px; newest first |
| N-02 | Category pages 9, 10, 12, 14 use one consistent template | P2 | N-01 | Same layout and tokens on all four |
| N-03 | Editorial approval workflow: draft → editor review → approved flag | P1 | — | No post reaches publish without the approved flag; tested with 2 drafts |
| N-04 | Prepare 'December lineup' draft for editorial approval (sourced) | P2 | N-03 | Every claim sourced; stays draft until owner/editor approves |
| N-05 | Pagination and empty states on news lists | P2 | N-01 | Empty copy shown; pagination keyboard-accessible |
| N-06 | Private editorial calendar page for scheduling | P3 | N-03 | Private; lists scheduled and pending-approval posts |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.

## Expanded acceptance (pre-development review required)
Apply [global newsroom/editorial design](../plan/10-newsroom-editorial-design.md) to N-01–N-06, especially ten-publication benchmarking, visual-first content briefs, three private sample stories, clearance, attribution and human approval. Dev-02 owns post bodies and hub; Dev-03 owns article templates, Dev-01 global tokens. No new work before 08/11 go/no-go.
