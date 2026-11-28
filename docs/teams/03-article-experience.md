# Team 03 · Article Experience

**Owns:** Single post template · breadcrumbs plugin settings · related posts · share previews (see `../plan/02-ownership-map.md`).
**Developer:** Dev-03. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Every article is comfortable to read on a phone, correctly attributed, and shares with the right preview.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-03 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (6: P1 2, P2 4)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| A-01 | Single post template on tokens (h1/h2/body/small, 68-character measure) | P1 | H-02 | Token audit passes on 3 sample posts |
| A-02 | Breadcrumbs consistent on posts and pages | P2 | A-01 | Home › Section › Title on all sampled pages |
| A-03 | Related articles block (same category, approved only) | P2 | A-01 | 3 related, no drafts, no self-link |
| A-04 | Open Graph and X card previews | P2 | A-01 | 10 posts preview correctly (title, 16:9 image, description) |
| A-05 | Image placement and ratio rules in articles | P2 | A-01 | 16:9 card images; alt text rule followed |
| A-06 | Mobile readability pass (320/375 px) | P1 | A-01 | No overflow; body 16 px / 1.6; tap targets ≥ 44 px |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.

## Expanded acceptance (pre-development review required)
Apply [global newsroom/editorial design](../plan/10-newsroom-editorial-design.md) to A-01–A-06: benchmark evidence, visual rhythm, article format mockups, accessible responsive poster/still/graphic components, rights, social previews and measured performance. Dev-03 owns templates only, Dev-02 owns copy, Dev-01 owns tokens. No new work before 08/11 go/no-go.
