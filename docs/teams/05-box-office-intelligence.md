# Team 05 · Box Office Intelligence

**Owns:** Box Office 11 · Telugu Box Office 119 · This Week 1070 · AOT 120 · box-office records · panel component · Trade Explorer (see `../plan/02-ownership-map.md`).
**Developer:** Dev-05. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Every box-office number on the site is identical everywhere, defined, sourced, time-stamped, or honestly Pending.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-05 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (8: P0 6, P1 2)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| B-01 | Data dictionary fields in box-office records (scope, currency, cutoff, source type, last verified) | P0 | — | All fields present; Data-18 verifies schema |
| B-02 | Scan all film bodies, meta and home tiles for hardcoded figures (report only; opens fix tasks for the owning teams: M-13, H-05) | P0 | B-01 | Scan report lists every hardcoded figure with page ID and field |
| B-03 | Fix AOT page 120 injected figure | P0 | B-02 | Server and rendered HTML show only record-driven or Pending values |
| B-04 | Build the shared box-office component (source badge, summary card, trade table) and place it on Dev-05's own hubs 11, 119, 1070 | P0 | B-01 | Component matches the spec; hub figures equal the records for every film |
| B-05 | Conflicting-source display ('Other reported figures') | P0 | B-04 | Primary chosen by rule; others listed with source and cutoff |
| B-06 | Source link and 'Last verified' on every figure | P0 | B-04 | 100% of displayed figures carry both |
| B-07 | Trade Explorer uses only eligible records | P1 | B-04 | No ineligible rows; no-data state when empty |
| B-08 | Pending states on all hubs | P1 | B-04 | Pending badge + reason; no zeros |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.
