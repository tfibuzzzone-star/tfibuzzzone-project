# Dev-04 cinema dossier — isolated implementation candidate

Owner instruction: implement immediately; keep Coming Soon on; no other team's component edits. GOAL.md and 00-goal-card acknowledged. Candidate only, not release authorization or 10/10. No production mutation. Existing live template observed hash b98ad778d5ba3855b6f7b3eeac9c9be1003ac90e. WordPress staging list rejected the current plan (requires Atomic hosting and staging entitlement).

## Implemented
Scoped mobile-first PHP renderer and styles, post-context binding, strict official video URL parser with user-triggered player, deny-by-default asset clearance hooks, genre-based related titles, stable credit IDs and published person links, existing critic/collections shortcode delegation (RRR record 226 confirms both names), safe Pending states, anchor navigation and source-reference display. Template markup is intended for single-tfbz_movie only, on approved isolated staging. It does not render legacy post content to avoid duplicated sections; migration must explicitly preserve verified unique editorial material before replacement.

## Unresolved dependencies / release blockers
- WordPress runtime and browser tests: staging unavailable. No verified 375/1440 screenshots, 5-width checks, axe, Lighthouse, or independent review.
- Dev-05 must confirm canonical shortcode parity with tile/hub, supply approved compact worldwide summary and interactive daily/regional outputs. Current candidate links to a single report rather than calculating a second total.
- Dev-06 must supply approved generic audience component and review existing critic shortcode output. Source register 939 prohibits external score reuse; current audience deliberately Pending. No voting activation.
- Data-18 must supply verified fact-level evidence, media clearance filters, exact timestamp, authorized portraits/posters and official channel evidence. No guessing from modified dates or media URLs.
- Dev-02/03 must provide verified film-linked news; gallery metadata missing. Legacy content preservation, global design token audit, localized markup, shared card integration and complete credits remain unverified.
- Do not activate plugin or switch template on production. Orch-16/Int-19 must confirm lease, rollback, test candidate and release exact approved revision. QA-11/12/13 and Rev-14/15 independent acceptance required.
- Existing template's fixed recommendations, hardcoded Pending box-office detail and external trailer link are replaced in candidate, not in live site.

## Test
`php -l development/movie-dossier/cinema-dossier.php`
`php development/movie-dossier/test.php`
`node --check development/movie-dossier/dossier.js`

Test fixture is synthetic and never used as production data. CI results are separate evidence.
