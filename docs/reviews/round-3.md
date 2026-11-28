# Plan review, round 3 (28 Nov 2026)

**Scores:** Rev-14 **8.2/10** (from 7.3), Rev-15 **8.1/10** (from 7.2). **Verdict: NOT 10/10.** No critical or high findings.

## Findings and fixes

| # | Sev. | From | Finding | Fixed in |
|---|---|---|---|---|
| 1 | Medium | Rev-15 | 45-minute lease threshold left in 04 and 06 | Both now 75 minutes with a new token; 06 delay 75–135 min |
| 2 | Medium | Rev-15 | Evidence-only tasks forced through release states; no reviewers in Wave 0 | `03` evidence-only track; `04` Wave 0 includes Rev-14 + Rev-15 (10 slots) |
| 3 | Medium | Rev-15 | H-02 not gated on staging (X-02) or the style rollback (X-03) | H-02 depends on H-01, X-02, X-03; X-02/X-03 dispatched as P0 |
| 4 | Medium | Rev-15 | "M-12 chain" wrongly listed as H-02-independent | `04` lists only the truly independent chains |
| 5 | Medium | Rev-15 | Change-set applied without checking live values | `03` §6 compare-before-apply; a mismatch means DEPLOYMENT FAILED |
| 6 | Low | Rev-15 | H-02 audit on "Home draft" | Audit on the staging Home at 5 widths |
| 7 | Low | Rev-15 | X-02 author named as auditors | Int-19 named |
| 8 | Low | Rev-15 | Inherited priority not shown | Team tables show "P1 → P0" |
| 9 | Medium | Rev-14 | About 70 text elements without a role | Every text element tagged; `tools/token_audit.py` reports 0 issues on all 4 mockups |
| 10 | Medium | Rev-14 | Source badges and ticker links under 44 px | Badge + last-verified line form one 44 px link everywhere; ticker links 44 px |
| 11 | Medium | Rev-14 | Home hero no longer 1.43:1 | `aspect-ratio:1.43/1` restored; `01` defines hero ratios per context |
| 12 | Medium | Rev-14 | Dossier header and footer inconsistent; no mobile film page | Dossier has the shared search and footer; ticker is Home-only (`01`); new `FilmDossierMobile.dc.html` |
| 13 | Medium | Rev-14 | Telugu text in nav and buttons has no token | `te-nav` token; elements tagged; Telugu CTA 16/15 px |
| 14 | Medium | Rev-14 | Mobile header overflows at 320 px | 16 px side padding and 4 px gaps (about 304 px total); rule in `01` Shared page frame |
| 15 | Low | Rev-14 | Cast initials and grey tiles break the no-art rule | Gradient tiles, names beside them |
| 16 | Low | Rev-14 | Fallback title specified three ways | `01`: display in a hero, poster-title on a card, none on person tiles |
| 17 | Low | Rev-14 | Mobile Verified badge without source | Full "✓ Verified · [Producer]" on mobile |
| 18 | Low | Rev-14 | No Telugu section on mobile | Telugu band added to Home mobile |
