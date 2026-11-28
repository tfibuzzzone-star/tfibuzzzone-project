# Plan review, round 1 (28 Nov 2026)

**Reviewers:** two fresh agents with no part in writing the plan.
- **Rev-14:** design, usability, mobile.
- **Rev-15:** function, data, reliability.

**Scores:** Rev-14 **4.3/10**, Rev-15 **4.3/10**. **Verdict: NOT 10/10.**

## Findings and where each is fixed

| # | Sev. | From | Finding | Fixed in |
|---|---|---|---|---|
| 1 | Critical | Rev-14 | Mockups don't use the approved palette | `design/*.dc.html` recoloured to tokens; `01-design-system.md` |
| 2 | Critical | Rev-14 | Page 135 has two owners | `02-ownership-map.md` (Team 07 only) |
| 3 | Critical | Rev-14 | Pages 8 and 11 have two owners | `02-ownership-map.md` (each ID once) |
| 4 | Critical | Rev-15 | No draft or staging; "tested = released" unprovable | `03-workflow.md` Drafts (private drafts, staging site, revision ID + hash) |
| 5 | Critical | Rev-15 | Orchestrator single point of failure; register on a WP page | `03-workflow.md` register in repo, compare-and-set, Orchestrator lease; `06` role backups |
| 6 | High | Rev-14 | Navigation has two owners | `01`/`02`: Dev-01 owns header and nav; Int-19 checks |
| 7 | High | Rev-14 | No Telugu font | `01`: Noto Sans Telugu, `lang="te"`, Telugu scale |
| 8 | High | Rev-14 | Type scale vs mockups conflict | `01`: display, lead, wordmark, nav tokens; mockups resized |
| 9 | High | Rev-14 | Image standards incomplete; debug label | `01`: ratio table, no-art fallback; label removed |
| 10 | High | Rev-14 | White on Crimson fails contrast | `01`: text on crimson is obsidian; mockups fixed |
| 11 | High | Rev-14 | Loading and empty states unspecified | `01`: Loading, empty and pending states |
| 12 | High | Rev-14 | Pages with no owner (Games, About, legal, footer) | `02-ownership-map.md` |
| 13 | High | Rev-14 | Teams 02–10 have no plans | `docs/teams/00`–`10` (82 tasks) |
| 14 | High | Rev-15 | 19/32 agents vs about 10 concurrent | `04`: 10-slot formation; roles rotate; limit reported |
| 15 | High | Rev-15 | Throughput maths inconsistent | `04`: one model, 55–70 of 82 tasks |
| 16 | High | Rev-15 | No box-office definitions | `05`: data dictionary |
| 17 | High | Rev-15 | No conflicting-source rule; no Last verified | `05`, `00` |
| 18 | High | Rev-15 | Data-18 self-approves | `02`/`05`: owners author, Data-18 verifies, Rev-15 samples |
| 19 | High | Rev-15 | No Phase 11 report | `07`: 15 items, classifications, joint sign-off |
| 20 | High | Rev-15 | No Phase 9 review | `07`: 14 checks, reopening rule |
| 21 | Medium | Rev-15 | Sync evidence fields missing | `05`: 8 fields |
| 22 | Medium | Rev-15 | Rating formulas and eligibility missing; link-only effect | `05`: Ratings |
| 23 | Medium | Rev-15 | Inconsistent or missing states | `03`: canonical state table |
| 24 | Medium | Rev-15 | Task card missing fields | `00`: task card fields |
| 25 | Medium | Rev-15 / Rev-14 | Write and release ownership conflicts | `02`/`03`: devs write drafts only; Int-19 releases; Orch-16 checks Int-19's own work |
| 26 | Medium | Rev-15 | Recovery gaps (detection claim, lock leases, idempotent creates, template rollback, DEPLOYMENT FAILED) | `03`, `06` |
| 27 | Medium | Rev-15 | No reviewer backup; one-reviewer floor | `04` floor keeps both; `06` Rev-14b/15b with calibration pack |
| 28 | Medium | Rev-15 / Rev-14 | Field Core Web Vitals impossible in Coming Soon | `01`: Lighthouse lab thresholds |
| 29 | Medium | Rev-14 | Mobile mockup 390 px; no tablet breakpoints | `01` breakpoints; mobile mockup 375 px |
| 30 | Medium | Rev-14 | Mobile chips under 44 px; mobile nav incomplete | Mockup chips 44 px; all 6 nav items |
| 31 | Medium | Rev-14 | Nav labels conflict | `01` canonical labels (EN + TE); blueprint and mockups aligned |
| 32 | Medium | Rev-14 | Accessibility criteria untestable (ticker pause, focus, skip link, alt text, axe) | `01` Accessibility; mockups have skip link and focus ring |
| 33 | Medium | Rev-14 | Role and capacity wording conflicts; Anton tabular figures | `02` both reviewers score all 7; Inter tabular for figures |
| 34 | Medium | Rev-14 | Goal card incomplete; "English-language" vs Telugu-first | `00` goal card; blueprint wording aligned |
| 35 | Low | Rev-15 | ACK resend timing | `03`: 5 min, 10 min, failed at 15 min |

The superseded files `runbook-home-and-movies.md`, `agent-operating-model.md` and `teams/01-homepage-team.md` were removed to end the contradictions. Their history stays in git.
