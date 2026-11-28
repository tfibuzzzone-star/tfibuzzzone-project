# Plan review, round 4 (28 Nov 2026)

**Scores:**
- Rev-15 **10.0/10**: no critical, high or medium findings.
- Rev-14 **9.2/10**: 2 medium and 3 low findings.

| # | Sev. | From | Finding | Fixed in |
|---|---|---|---|---|
| 1 | Medium | Rev-14 | Desktop Telugu switch under the `nav` token; te-nav weights inconsistent | Switch tagged `te-nav`, weight 600 on all Telugu controls |
| 2 | Medium | Rev-14 | Static audit checks size only; wrong weights (footer links, figure cells, table headers) | `tools/token_audit.py` now checks family, weight and line-height rules; footer nav 500, figure 600, new `table-head` token; all 4 mockups 0 issues on our checker and on the reviewer's own script |
| 3 | Low | Rev-14 | Line heights mostly unset | Every role element now has explicit size, line height and weight; helmet rules as backup |
| 4 | Low | Rev-14 | Mobile film page drops desktop content | Certificate badge, Overseas card, critic names, Coverage section and chip added; parity rule in `01` |
| 5 | Low | Rev-14 | Audit not part of a gate | `03` Gate A requires 0 issues from `tools/token_audit.py` |
| 6 | Low | Rev-15 | Goal-card example cites a non-existent task | Example is now H-05 (P0, after B-04 and E-03) |
| 7 | Low | Rev-15 | Effective P0 count is 20 | `04` expected outcome says 20 (15 + 5 inherited) |
| 8 | Low | Rev-15 | Auditors not in the roles table | `02` adds Auditor-A1…A5, Archivist-30, Scribe-31 |
| 9 | Low | Rev-15 | No scenario for staging BLOCKED | `04` and `06`: owner question at hour 1; reduced forecast otherwise |
| 10 | Note | Rev-15 | Mobile header padding 16 vs 20 | `01` documents the header exception |
