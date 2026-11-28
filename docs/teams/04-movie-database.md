# Team 04 · Movie Database

**Owns:** Single film template (Cinema Dossier) · film records (1,686) (see `../plan/02-ownership-map.md`).
**Developer:** Dev-04. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Every film page is a trustworthy, beautiful dossier: correct facts, linked cast, sourced numbers, honest Pending states.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-04 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (13: P0 3, P1 8, P2 2)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| M-01 | Baseline audit of film template on 10 sample films | P1 | X-02 | Defects logged as tasks |
| M-02 | Remove duplicate plugin output (fix at source, not CSS hiding) | P1 | M-01 | Server HTML has each section once on 10 sample films |
| M-03 | Hero with no-art fallback; facts block (language, release, runtime, director) | P0 | H-02 | Facts sourced or 'Not yet verified'; film title uses the display token 96/52 px |
| M-04 | Cast and crew section with two-way profile links | P1 | C-02 | 100% of credited people in sample link correctly |
| M-05 | Place Box Office panel component (owned by Team 05) | P1 | B-04 | Panel identical to hub figure for sample films |
| M-06 | Place Critic/Audience Meter component (owned by Team 06) | P1 | R-02 | Thresholds respected; no false zeros |
| M-07 | Official trailer, click-to-load, 16:9 | P1 | M-03 | Only official channel embeds; no autoload |
| M-08 | Deduplicate film records, batch 1 (non-destructive) | P1 | X-02 | Duplicates become private redirects; Data-18 verifies |
| M-09 | Deduplicate film records, batch 2 | P2 | M-08 | Same as M-08 |
| M-10 | Enrich empty film records from approved sources | P2 | M-08 | Every new fact has a source; Data-18 verifies |
| M-11 | 'Not yet verified' display for unknown fields | P1 | M-03 | No blank or guessed fields on sample |
| M-12 | Source attribution block on every film page | P0 | M-03 | Every figure and fact links to its source with Last verified |
| M-13 | Replace hardcoded figures found by B-02 in film bodies with the shared component (change-set) | P0 | B-02,B-04 | 0 hardcoded figures in film bodies; change-set verified by Data-18 |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.

## Artwork / goal extension (review required)
M-01/M-03/M-10/M-12 must incorporate canonical movie poster/backdrop inventory, rights clearance, responsive media, coverage and approved fallback per [12-artwork-and-media](../plan/12-artwork-and-media.md). Dev-04 owns film asset references; Dev-08 owns people portraits.
