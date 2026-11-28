# 07 · Cross-page review (Phase 9) and final report (Phase 11)

## Phase 9: cross-page integration review (hours 18–22)

**Starts** when every P0 and P1 task is COMPLETED or BLOCKED, or at hour 18, whichever comes first. P2 and P3 work still running is included in a second pass if it finishes by hour 22.
**Owners:**
- Int-19 runs the checks.
- QA-11, QA-12 and QA-13 execute them.
- Rev-14 and Rev-15 score the result.

| # | Check | How | Pass rule |
|---|---|---|---|
| 1 | Shared navigation and design consistency | Token audit on every public page at 320/375/768/1024/1440; side-by-side screenshots | 0 token violations; reviewers agree pages read as one site |
| 2 | No conflicting CSS | Search page and global CSS for overrides of tokens; computed-style diff of header and footer across pages | No page-level overrides of global tokens |
| 3 | No broken links | Crawl all public pages and links (logged in, Coming Soon on) | 0 broken internal links; external 4xx listed |
| 4 | Film-to-person relationships | Sample of 100 films: every credited person links to the right profile and back | 100% correct in sample; any error opens a task |
| 5 | No duplicate or conflicting box-office displays | For every film with records: tile = film page = hub = Trade Explorer | 100% match |
| 6 | Rating aggregation integrity | Recompute meters from records; check thresholds and Pending states | Recomputed = displayed; no false zeros |
| 7 | Search and filtering accuracy | 30 scripted queries and filter combinations with known answers | 30/30 correct |
| 8 | Article-to-social sharing | Share previews (Open Graph, X card) for 10 posts | Correct title, image, description |
| 9 | English and Telugu navigation | All 6 nav items in both languages; Telugu renders in Noto Sans Telugu with `lang="te"` | All resolve; no missing glyphs |
| 10 | Mobile and desktop compatibility | Screenshots at all breakpoints for every public page | No overflow, overlap, or cut-off text |
| 11 | Plugin integration stability | No duplicate plugin output; no PHP notices or console errors | 0 errors |
| 12 | Scheduled automation execution | One complete sync run with all 8 evidence fields | Captured |
| 13 | No unintended public exposure | Logged-out crawl of the site | Only the Coming Soon page is reachable; all 40+ internal pages private |
| 14 | Coming Soon remains ON | Logged-out visit | Coming Soon shown |

**Reopening rule:** any failure opens a task for the owning team (`02-ownership-map.md`). That team's page status goes back from COMPLETE to IN PROGRESS until the fix passes Gates A–C and this check re-runs.

**Final approval:** the Chief Orchestrator **and** both independent reviewers jointly sign the final acceptance report.

## Phase 11: final report to the owner (template)

**Sign-off:** Orch-16 ______ · Rev-14 ______ · Rev-15 ______ · Date ______

| # | Item | Content |
|---|---|---|
| 1 | Overall verified readiness | % of tasks COMPLETED, weighted by priority (P0 × 4, P1 × 3, P2 × 2, P3 × 1) |
| 2 | Each page team's completion | Table of teams 01–10: % tasks completed, status |
| 3 | UI/UX review score per page | Rev-14 and Rev-15 scores per public page |
| 4 | Functional QA result | QA-11 pass/fail per page, with defect counts |
| 5 | Automated data ingestion status | The 8 sync evidence fields, or why missing |
| 6 | Box-office reconciliation status | Films checked, matches, conflicts shown, Pending count |
| 7 | Critic and audience rating status | Films with published meters vs Pending, and why |
| 8 | Defects found and resolved | By severity: found, resolved, open |
| 9 | Agent failures and recoveries | Every INTERRUPTED: cause, restart or backup, time lost |
| 10 | Backup agents activated | Count and which roles |
| 11 | Publishing and deployment status | Releases, DEPLOYMENT FAILED + rollbacks, Coming Soon still ON |
| 12 | Outstanding blockers | Every BLOCKED/WAITING-EXTERNAL item with what unblocks it |
| 13 | Links to reviewed pages | Live (logged-in) and draft/staging links |
| 14 | Evidence | Index of screenshots, audit tables, logs in the repository |
| 15 | Final recommendation | Accept / accept with conditions / do not accept yet |

**Classification for the whole site and for each team:**
- **VERIFIED 10/10:** all mandatory gates passed with evidence.
- **READY FOR OWNER REVIEW:** all critical requirements pass; non-blocking improvements documented.
- **PARTIALLY COMPLETE:** some tasks remain open.
- **BLOCKED:** an external dependency or unresolved failure prevents acceptance.
- **NOT VERIFIED:** not enough evidence for a completion claim.

VERIFIED 10/10 is never reported when any task, test or evidence is missing. The report states the environment's limits:
- at most 10 concurrent agents
- no live heartbeat
- hourly scheduling only
