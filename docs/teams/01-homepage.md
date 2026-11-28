# Team 01 · Homepage

**Owns:** Home 7 · global styles, header, footer, navigation, mobile menu (see `../plan/02-ownership-map.md`).
**Developer:** Dev-01. **Checks:** QA-11 functional, QA-12 UI/UX + accessibility, QA-13 regression + lab speed. **Scores:** Rev-14 and Rev-15, all 7 dimensions, both must give 10/10. **Data checks:** Data-18 (verifies, never authors). **Integration and release:** Int-19 (Orch-16 when the work is Int-19's own).

**Team goal:** Home and the shared design system read as one premium cinematic product, with every tile figure matching its film page.
Every agent on this team also carries the shared goal card (`../plan/00-goal-card.md`) and restates it in every ACK.

## Individual goals

| Agent | Individual goal |
|---|---|
| Dev-01 | Deliver each task below to DEV COMPLETE in its draft, with self-test evidence at 375 and 1440 px, inside the 45-minute time box |
| QA-11 | Prove every link, control and figure on this team's pages works and matches its source record |
| QA-12 | Prove the token audit, accessibility (axe-core 0 serious, keyboard) and all 5 breakpoints pass |
| QA-13 | Prove nothing on dependent pages regressed, and lab speed meets thresholds |
| Rev-14 / Rev-15 | Independently score each task 0–10 on all 7 dimensions with written findings |
| Data-18 | Verify every record change against the Source Register |
| Int-19 | Integration-check, take rollback copy, release the approved revision, verify live hash |

## Tasks (10: P0 1, P1 6, P2 3)

Scheduling: the Orchestrator dispatches READY tasks in priority order (P0 → P3) into the 4 developer slots (`../plan/04-formation-and-throughput.md`). A task is READY when its dependencies are COMPLETED. Each task: 30-minute target, 45-minute hard time box.

| ID | Task | Priority (→ dispatched as) | Depends on | Acceptance criteria (plus every applicable goal-card rule) |
|---|---|---|---|---|
| H-01 | Baseline (run inside Wave 0 by the auditors): screenshots at 5 widths, token audit, list of external/uncleared images | P1 → P0 | — | Baseline evidence stored; defects logged as tasks |
| H-02 | Apply design tokens in global styles on staging (colours, Anton/Inter/Noto Sans Telugu, type scale, spacing, radius, focus ring) | P1 → P0 | H-01,X-02,X-03 | Role-based token audit passes on the staging Home at 320/375/768/1024/1440; previous styles snapshot (X-03) exists |
| H-03 | Shared header, 6-item nav, language switch, 44 px full-screen mobile menu, footer links, skip link | P1 | H-02 | Keyboard tab-through passes; all links resolve (unpublished pages hidden); menu and language switch work at 320 px |
| H-04 | Frame Hero with no-art fallback; CTAs; no debug labels | P1 | H-02 | Hero uses cleared art or fallback; display 96/52 px; no overflow |
| H-05 | Trending row of movie cards using Dev-07's card component; figures from the shared box-office component (fix hardcoded tiles found by B-02) | P0 | B-04,E-03 | For every tile: tile = film page = hub figure, or Pending with reason; source + Last verified shown |
| H-06 | Breaking ticker per the component spec, from approved published posts | P1 | N-03 | Only approved posts; Pause/Play works; stops on hover/focus; no auto-rotation with reduced motion |
| H-07 | Featured stories and Varanasi spotlight (date shown as unconfirmed) | P2 | U-02 | Wording matches Upcoming page; images meet ratio rules |
| H-08 | Loading skeletons and empty states on Home | P2 | H-02 | Skeleton after 300 ms; no shimmer with reduced motion |
| H-09 | Accessibility and lab performance pass | P1 | H-03,H-04,H-05 | axe-core 0 serious; Lighthouse mobile LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms (lab) |
| H-10 | Telugu nav labels supported in header and menu (lang="te") | P2 | T-02 | Labels render in Noto Sans Telugu; no missing glyphs |

Record changes (films, people, box office, critic reviews, redirects) are always made through a change-set file, never directly on live records (`../plan/03-workflow.md`). Workflow, drafts, handoffs and gates: `../plan/03-workflow.md`. Failures and stuck tasks: `../plan/06-recovery-and-contingency.md`.
