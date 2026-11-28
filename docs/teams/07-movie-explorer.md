# Team 07 · Movie Explorer

**Owns:** Movies directory 135 · Search 1071 · Compare 1079 · movie card component · filters (see `../plan/02-ownership-map.md`).
**Developer:** Dev-07. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Anyone can find any film or person in seconds, on any device, with filters that are always correct.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-07 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (8: P1 6, P2 2)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| E-01 | Server-side actor/director filter terms (replace 935/445 snapshot) | P1 | X-02 | Filters list all terms dynamically; 30 known queries correct |
| E-02 | Backend pagination for 1,686 films | P1 | E-01 | Pages load ≤ 48 cards; keyboard-accessible pager |
| E-03 | Movie card component per the component spec (used by Home, directory, search, upcoming) | P1 → P0 | H-02 | Token audit by role passes; 2:3 poster or fallback; whole card one link |
| E-04 | Filter combinations correctness (year, language, genre, actor, director) | P1 | E-01 | 30/30 scripted combinations correct |
| E-05 | Loading and empty states for directory and search | P2 | E-03 | Empty copy and reset button shown |
| E-06 | Search 1071: films and people results, relevance | P1 | E-01 | Top result correct for 20 known queries |
| E-07 | Compare Films page polish | P2 | E-03 | Token audit passes; figures from shared component |
| E-08 | Mobile filter UI (sheet, 44 px controls) | P1 | E-03 | Usable at 320 px; no overflow |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.
