# Team 00 · Platform (run by Int-19, checked by Orch-16)

**Owns:** Staging site · rollback baselines · visibility · sync evidence (see `../plan/02-ownership-map.md`).
**Developer:** Int-19. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** The sprint is safe to run: staging exists, everything can be rolled back, nothing internal is public, automation is proven.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Int-19 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (4: P0 1, P1 3)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| X-01 | Logged-out crawl: only Coming Soon reachable; all 40+ internal pages private (backlog P0-01) | P0 | — | Crawl report: 0 exposed pages |
| X-02 | Create WordPress.com staging site from production | P1 → P0 | — | Staging reachable; matches production |
| X-03 | Rollback baselines: templates, global styles, plugin settings | P1 → P0 | X-02 | Every item has a backup reference in the register |
| X-04 | Capture one complete Hourly Source Sync run (8 evidence fields) | P1 | — | All 8 fields captured or BLOCKED with reason |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.
