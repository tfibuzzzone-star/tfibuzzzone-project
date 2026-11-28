# Team 09 · Upcoming Releases

**Owns:** Upcoming 938 · Varanasi 568 (see `../plan/02-ownership-map.md`).
**Developer:** Dev-09. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Fans always know what's coming and exactly how certain each date is.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-09 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (4: P1 2, P2 1, P3 1)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| U-01 | Upcoming list with confirmed vs unconfirmed date labels | P1 | H-02 | Every date labelled with source |
| U-02 | Varanasi hub: confirmed-only wording, click-to-load official trailer | P1 | U-01 | Wording matches source; no autoload |
| U-03 | Release calendar view | P2 | U-01 | Keyboard and mobile usable |
| U-04 | Countdowns only for confirmed dates | P3 | U-01 | No countdown on unconfirmed dates |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.
