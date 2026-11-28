# Team 10 · Telugu & Social

**Owns:** Telugu 8 · Games 160 · FRAMEBREAK 164 · About 1 · Editorial Standards 297 · legal drafts 298, 924–928 (see `../plan/02-ownership-map.md`).
**Developer:** Dev-10. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Telugu readers get a first-class experience, the site is legally ready for owner approval, and shares look right everywhere.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-10 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (8: P0 1, P2 4, P3 3)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| T-01 | Telugu page 8 in Noto Sans Telugu, lang="te", Telugu type scale | P2 | H-02 | No missing glyphs; line height 1.7 |
| T-02 | Telugu navigation labels (proposals for owner confirmation) | P2 | T-01 | Owner-confirmed labels or proposals clearly marked |
| T-04 | X / Instagram handoff package (owner connects accounts) | P3 | A-04 | Package ready; no posting without owner |
| T-05 | Prepare six legal drafts with placeholders for owner details (backlog P0-06) | P0 | — | Drafts complete except owner-only fields; stay draft until owner + legal approve |
| T-06 | About and Editorial Standards on tokens | P2 | H-02 | Token audit passes |
| T-07 | Games page 160 on tokens | P3 | H-02 | Token audit passes; games unchanged |
| T-08 | FRAMEBREAK page 164 on tokens (no gameplay activation) | P3 | H-02 | Page styled; gameplay state unchanged |
| T-09 | Public corrections log section on Editorial Standards | P2 | T-06 | Lists corrections with dates |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.
