# Team 08 · Cast & Crew

**Owns:** People 136 · person records (1,415) · single person template (see `../plan/02-ownership-map.md`).
**Developer:** Dev-08. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Every person page is accurate, sourced and connected both ways to their films.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-08 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (8: P1 3, P2 5)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| C-01 | Person template on tokens; 4:5 photo or no-art fallback | P1 | H-02 | Token audit passes |
| C-02 | Two-way filmography links (person ↔ film) | P1 | C-01 | 100-film sample: all links correct both ways |
| C-03 | Enrich empty profiles, batch 1 (approved sources) | P2 | C-01 | Every fact sourced; Data-18 verifies |
| C-04 | Enrich empty profiles, batch 2 | P2 | C-03 | Same as C-03 |
| C-05 | Verified photos only (cleared) or fallback | P1 | C-01 | 0 uncleared photos |
| C-06 | People directory 136 cards and search | P2 | C-01 | Token audit passes; search finds known names |
| C-07 | Deduplicate person records (non-destructive) | P2 | C-02 | Duplicates become private redirects |
| C-08 | Biography sourcing check | P2 | C-03 | Every biography sentence traceable to a source |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.

## Artwork / goal extension (review required)
C-01/C-05/C-06 must incorporate genuine rights-cleared star cast and crew portraits, canonical person ID, source/credit and responsive 4:5 crops per [12-artwork-and-media](../plan/12-artwork-and-media.md). Dev-08 owns person asset references; film credits consume them.
