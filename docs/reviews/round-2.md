# Plan review, round 2 (28 Nov 2026)

**Scores:** Rev-14 **7.3/10** (from 4.3), Rev-15 **7.2/10** (from 4.3). **Verdict: NOT 10/10.**
- No critical findings remain.
- Rev-15's checks of all 82 tasks found no cycles and no missing IDs, and the priority counts matched.

## Findings and fixes

| # | Sev. | From | Finding | Fixed in |
|---|---|---|---|---|
| 1 | High | Rev-15 | Checkpoints and lock renewal can't reach the Orchestrator while an agent runs; record edits go straight to live | `03` Checkpoints (worker checkpoint files polled every 10 min); `03` Drafts §6 change-set files applied by Int-19; `06` detection and rollback rows |
| 2 | High | Rev-15 | No defined staging → production path for templates and styles | `03` Drafts §7: copy approved markup/JSON + hash; full staging sync forbidden |
| 3 | High | Rev-14 | No component specs; no ticker or cards in mockups; risk of two card designs | `01` Components table; H-05 uses Dev-07's card (depends on E-03); Home mockups now show the ticker, trending cards, source badges, trade table and meters |
| 4 | Medium | Rev-15 | Orchestrator lease too short; no fencing | `03` Orchestrator lease: 75 min, token, pushed every 15 min, checked before every write |
| 5 | Medium | Rev-15 | Platform tasks owned by a verify-only role | `02` Platform row: Int-19 authors, Orch-16 checks and releases |
| 6 | Medium | Rev-15 | B-02/B-04 overlap other teams; T-03 duplicates A-04 | B-02 report-only, new M-13 and H-05 do the fixes; B-04 builds the component and places it on Dev-05's own hubs; T-03 removed |
| 7 | Medium | Rev-15 | States missing (READY, QA PARTIAL, ROLLBACK, SPLIT, team status) | `03` state table and team status |
| 8 | Medium | Rev-15 | Critical path ignored; QA maths optimistic | `04` QA at 26 slot-min/task gives 4.6/h, effective about 3.5/h, 45–55 tasks; critical-path table and fast-track |
| 9 | Medium | Rev-15 | Worldwide vs India gross basis | `05`: worldwide = india_gross + overseas_gross, same basis |
| 10 | Medium | Rev-14 | Film title 64 vs 96 | M-03 and mockup both use display 96/52 |
| 11 | Medium | Rev-14 | Mockup sizes don't match roles; audit checks scale only | Mockups rebuilt with `data-token` on every element; `01` audit checks each element against its role |
| 12 | Medium | Rev-14 | Spacing scale contradictions | `01` 4 px-base scale incl. 56; mockups use only scale values; audit checks spacing |
| 13 | Medium | Rev-14 | No Last verified or source on figures in the mockups | Every figure in all 3 mockups has a source badge and a last-verified line |
| 14 | Medium | Rev-14 | 44 px rule vs inline links, breadcrumbs, search | `01`: inline-link exemption (WCAG 2.5.8), standalone links/inputs 44 px; breadcrumb nav; search field 44 px |
| 15 | Medium | Rev-14 | Focus ring invisible on gold | `01` obsidian ring on gold; `.on-gold` rule in the mockups |
| 16 | Medium | Rev-14 | `line-strong` fails on surface | Changed to #6A6D76 (3.6:1 on surface) |
| 17 | Medium | Rev-14 | No language switch, Telugu mockup or mobile footer | `01` language switch spec; switch in all 3 mockups; Telugu section in Home; Noto Sans Telugu loaded; mobile footer added |
| 18 | Low | Rev-15 | P0 depends on P1 | `04` priority inheritance; M-03 raised to P0 |
| 19 | Low | Rev-15 | Phase 9 trigger undefined | `07`: starts when all P0/P1 are COMPLETED or BLOCKED, or at hour 18 |
| 20 | Low | Rev-15 | "Side by side" vs "expandable" | `00` wording matches `05` |
| 21 | Low | Rev-15 | Recovery times unmeasured | `06` labelled as estimates, measured in Wave 0 |
| 22 | Low | Rev-14 | Footer links to unpublished pages; Corrections; #2A2210 not a token | `01`: hide unpublished links, `#corrections` anchor, `ember` token |
| 23 | Low | Rev-14 | Page 8 ambiguity | `02`: page 8 is the Telugu-language landing page; Telugu Cinema news stays in the Newsroom |
| 24 | Low | Rev-14 | Mobile chips repeat the menu | `01`: documented as an intentional quick-access row |
