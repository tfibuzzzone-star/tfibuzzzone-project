# 02 · Ownership map (every page and component has exactly one owner)

"Owner" means the only developer who authors changes to it, in a draft. Live pages are changed only by the Release step (`03-workflow.md`). Any ID not listed here may not be edited by anyone without the Orchestrator first adding it to this map.

## Public pages

| Page ID | Page | Owner team | Developer |
|---|---|---|---|
| 7 | Home | 01 Homepage | Dev-01 |
| 15 | Newsroom | 02 Newsroom | Dev-02 |
| 9 | Bollywood | 02 Newsroom | Dev-02 |
| 10 | Hollywood | 02 Newsroom | Dev-02 |
| 12 | OTT | 02 Newsroom | Dev-02 |
| 14 | Analysis | 02 Newsroom | Dev-02 |
| 135 | Movies directory | 07 Movie Explorer | Dev-07 |
| 1071 | Search films and people | 07 Movie Explorer | Dev-07 |
| 1079 | Compare Films | 07 Movie Explorer | Dev-07 |
| 11 | Box Office | 05 Box Office | Dev-05 |
| 119 | Telugu Box Office | 05 Box Office | Dev-05 |
| 1070 | Box Office This Week | 05 Box Office | Dev-05 |
| 120 | AOT Box Office | 05 Box Office | Dev-05 |
| 13 | Reviews | 06 Ratings & Reviews | Dev-06 |
| 64 | AOT Critics & Audience Meters | 06 Ratings & Reviews | Dev-06 |
| 136 | People | 08 Cast & Crew | Dev-08 |
| 938 | Upcoming Releases | 09 Upcoming | Dev-09 |
| 568 | Varanasi (2027) | 09 Upcoming | Dev-09 |
| 8 | Telugu-language landing page (Telugu script; not a news category; Telugu Cinema news posts stay in the Newsroom feed) | 10 Telugu & Social | Dev-10 |
| 160 | Games (Cinema Arcade) | 10 Telugu & Social | Dev-10 |
| 164 | FRAMEBREAK | 10 Telugu & Social | Dev-10 (no gameplay activation; early access stays as is) |
| 1 | About | 10 Telugu & Social | Dev-10 |
| 297 | Editorial Standards & Corrections | 10 Telugu & Social | Dev-10 |

## Draft pages (human-gated: owner details and legal review required)

| Page ID | Page | Owner team | Developer |
|---|---|---|---|
| 298 | Privacy Policy | 10 | Dev-10 prepares; owner approves |
| 924 | Terms of Use | 10 | Dev-10 prepares; owner approves |
| 925 | Cookie Policy | 10 | Dev-10 prepares; owner approves |
| 926 | Copyright and Takedown | 10 | Dev-10 prepares; owner approves |
| 927 | Advertising and Affiliate Disclosure | 10 | Dev-10 prepares; owner approves |
| 928 | Contact | 10 | Dev-10 prepares; owner approves |
| 1064 | Critics and Contributors Program | 06 | Dev-06 prepares; owner approves |

## Templates, shared components and records

| Item | Owner team | Developer |
|---|---|---|
| Global styles (fonts, colours, type scale), header, footer, navigation, mobile menu | 01 Homepage | Dev-01 |
| Single film template (`single-tfbz_movie`, Cinema Dossier) | 04 Movie Database | Dev-04 |
| Film records (`tfbz_movie`, 1,686) and their taxonomies | 04 Movie Database | Dev-04 |
| Single post / article template, breadcrumbs plugin settings, related posts, share previews | 03 Article Experience | Dev-03 |
| Post bodies (news articles) | 02 Newsroom | Dev-02 (human editorial approval before publish) |
| Box-office records (`tfbz_bo_report`), collections shortcode / panel component, Trade Explorer | 05 Box Office | Dev-05 |
| Critic review records (`tfbz_critic_review`), Critic and Audience Meter component (patterns 782–785) | 06 Ratings & Reviews | Dev-06 |
| Movie cards component, filters, search index settings | 07 Movie Explorer | Dev-07 |
| Person records (`tfbz_person`, 1,415), single person template | 08 Cast & Crew | Dev-08 |
| Arcade and FRAMEBREAK plugin settings (read-only except copy) | 10 Telugu & Social | Dev-10 |
| Private ops and log pages (40+) | Orchestrator (16) | Visibility only; no content edits |
| Platform: staging site, rollback baselines, visibility crawl, sync evidence (tasks X-01 to X-04) | 00 Platform | Int-19 authors; **Orch-16** does the integration check and release for this work, never Int-19 itself |

Components are placed on other teams' pages by those teams (for example, Dev-04 places Dev-05's box-office panel on the film template). The component's code and data stay with its owner.

## Shared roles (no page ownership; they verify, never author, except Int-19 on the Platform tasks above)

| Agent | Role | Verifies |
|---|---|---|
| QA-11 | Functional QA | Links, CTAs, filters, data consistency (tile = film page = hub), forms |
| QA-12 | UI/UX and accessibility QA | Token audit, screenshots at 320/375/768/1024/1440, axe-core, keyboard |
| QA-13 | Automation and regression QA | Regression on dependent pages, Lighthouse lab, scheduled-sync evidence |
| Rev-14 | Independent visual reviewer | Scores all 7 rubric dimensions, lead on visual, usability, mobile |
| Rev-15 | Independent functional and data reviewer | Scores all 7 rubric dimensions, lead on function, data, performance, integration |
| Orch-16 | Chief Orchestrator | Register, locks, dispatch, evidence completeness, final report |
| Rel-17 | Reliability, recovery, backup | Failure detection, restarts, backup handoff, lock leases |
| Auditor-A1…A5 (Wave 0 only) | Read-only auditors | Author only evidence-only tasks (H-01 baseline, audit reports); never write to the site |
| Archivist-30 | Site content export (read-only) | Writes only `site/` in the repository |
| Scribe-31 | Status reporting | Writes only `reports/` and `docs/decisions/` |
| Data-18 | Verified data and source integrity | Checks every record change against the Source Register; never authors records |
| Int-19 | Integration, deployment and release | Shared-component integration checks, release execution, rollback readiness, post-publish verification |

Both reviewers score every task on all 7 dimensions. "Lead" means that reviewer writes the detailed findings for those dimensions.
