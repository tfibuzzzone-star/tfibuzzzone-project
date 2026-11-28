# Team 06 · Ratings & Reviews

**Owns:** Reviews 13 · AOT meters 64 · critic review records · meter component · Critics program draft 1064 (see `../plan/02-ownership-map.md`).
**Developer:** Dev-06. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Ratings are only ever shown when they are real, eligible and above threshold; otherwise users see an honest Pending.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-06 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (7: P0 3, P1 2, P2 1, P3 1)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| R-01 | Full catalog scan for uncleared numeric ratings (backlog P0-02) | P0 | — | Scan report: 0 uncleared numeric scores displayed |
| R-02 | Meter thresholds (5 critics, 100 readers), Pending copy, no false zeros | P0 | R-01 | Recomputed = displayed on sample; Pending where below threshold |
| R-03 | Rating forms: consent text, privacy notice, moderation queue (backlog P0-03) | P0 | T-05 | Voting stays paused until QA passes and owner approves |
| R-04 | Critic links list on film pages (link-only sources) | P1 | R-01 | Links open publisher pages; no reused scores |
| R-05 | Audience formula implemented behind an owner-approval flag | P1 | R-02 | Formula matches 05-data-rules; flag off until approved |
| R-06 | Reviews page 13 layout on tokens | P2 | H-02 | Token audit passes |
| R-07 | Critic profile pages (directory, links only) | P3 | R-04 | Private until owner approves |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.
