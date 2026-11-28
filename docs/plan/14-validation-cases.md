# 14 · Acceptance test specification (pre-production)
All examples below are synthetic fixtures, not real film figures or successful execution logs. QA-11/12/13 execute later, Data-18 verifies approved-source fields, Rev-14/15 review evidence. Store fixture ID, expected/actual, environment, revision/hash, timestamp, tester and outcome; BLOCKED is not PASS. Never commit user PII, real credentials or unauthorized artwork.
 
| ID | Scope / owner | Fixture and expected result |
|---|---|---|
| D01 | Movie Dev-04 | same QID twice -> one record; same title/year different language or uncertain remake -> manual review, no blind merge |
| D02 | People Dev-08 | identical name distinct person IDs -> separate profiles; reciprocal credit and role preserved |
| D03 | Film/people | missing date/runtime/biography -> Pending or Not yet verified; never invent; repeated change-set idempotent |
| D04 | Art Dev-04/08 | wrong film/year/person, revoked rights, broken URL or insufficient pixels -> quarantine/approved fallback; not counted in real-art coverage |
| D05 | Art | cleared 600×900 poster and 480×600 portrait -> canonical reference displayed in all relevant components, correct crop/alt/credit, no stretch |
| B01 | Box office Dev-05 | 60 crore India gross + 40 crore overseas gross, identical cutoff/basis -> 100 worldwide if derived allowed; net excluded from gross addition |
| B02 | Box office | worldwide-only 100 -> retain 100, components Pending; daily 10 vs cumulative 100 -> separate metrics; previews excluded from opening day |
| B03 | Box office | same film/scope/cutoff official producer 100 vs licensed provider 98 -> 100 primary, 98 attributed alternative; different cutoff -> history, not same-period disagreement |
| B04 | Box office | Home, dossier, hub and Trade Explorer same canonical key -> identical amount/label/source/cutoff; stale cache -> fail, invalidate/recheck |
| B05 | Box office | no cleared numeric source -> Pending with reason, no import; confirmed zero only if genuine approved source explicitly reports zero |
| R01 | Critics Dev-06 | four eligible numeric reviews -> Pending; five cleared distinct reviews 60/70/80/90/100 -> 80/100 mean |
| R02 | Critics | 3/5 -> 60 when source explicitly uses 0–5 scale; 7/10 -> 70 on 0–10 scale; unclear or different lower bound -> document source-specific normalization and exclude until approved |
| R03 | Critics | duplicate syndicated/byline, link-only, revoked rights, nonnumeric score -> excluded; recalculate after removal, Pending below five |
| R04 | Readers | 99 eligible votes -> Pending (no provisional numeric band); 100 only after approval/consent/moderation -> compute approved formula; duplicate/edit/deletion/rejection update count exactly once |
| R05 | Readers | proposed formula fixture v=100, m=100, R=8 on 1–10 and C=6 on same scale -> weighted 7/10 -> 70/100 if owner approves x10 mapping; no site-wide baseline -> Pending until defined |
| R06 | Readers | unverified email, no consent, spam, rate limit/burst trigger -> hold/exclude; no reader identity leaks in GitHub/logs; deletion and moderation verified |
| N01 | Newsroom Dev-02 | unapproved story, draft link, unsourced claim, uncleared image -> blocked; original approved sample -> eligible for release after gates |
| A01 | Article Dev-03 | 3 formats, proper heading hierarchy, 40–50% visual area target for features, source/credit, no duplicate links, five widths, no overflow |
| A02 | Article/social | 16:9 card, 1200×630 OG, 1080×1350 social crop distinct; test 10 approved articles; correct title/description/image; no unapproved posting |
| E01 | Explorer Dev-07 | known 30 filter combinations + 20 search queries, pagination max 48 cards, valid links, keyboard reset, accurate empty state |
| U01 | Upcoming Dev-09 | unconfirmed or conflicting date -> labelled status, no countdown; confirmed original source -> countdown with stated timezone; correction invalidates cache |
| T01 | Telugu Dev-10 | Noto Sans Telugu, lang=te, no missing glyphs, full English/Telugu nav, 320px no overlap; legal pages remain draft until approval |
| Q01 | QA-12 | 320/375/768/1024/1440 widths, 400% reflow, axe zero serious/critical, keyboard and 44px controls with approved inline exception |
| Q02 | QA-13 | lab Lighthouse mobile >=90, LCP <=2.5s, CLS <=0.1, TBT <=200ms; browser unavailable -> QA PARTIAL; no field CWV claim |
| O01 | Int-19 | changed live old-value mismatch or hash mismatch -> abort, rebase or rollback; preserve other teams' records; no blind retries |
| O02 | Int-19 | poll with 30 seen/0 changed -> SUCCESS_NO_CHANGE or BLOCKED_SOURCE by reason, not successful import; real change requires all 8 evidence fields |
| O03 | Orch-16/Rel-17 | stale lease/failed ACK -> existing recovery policy, single active writer, checkpoint resume and backup, no minute-level guarantee |
| O04 | Security | logged-out access -> only Coming Soon; private ops and draft URLs not exposed; role access, secret/PII redaction, input validation, backup restore checked |
| M01-MKT | Marketing | article approval absent, wrong brand, rights absent or Coming Soon -> no post/spend/traffic campaign; draft plan only |
 
## Metrics and repeatability
Coverage: all canonical film records denominator; all canonical person records denominator; count approved/displayed vs rights pending vs no source vs invalid/broken; approved asset coverage = correctly displayed eligible / eligible assets; report overall real asset coverage separately. If denominator zero, N/A, not 100%. Rating coverage = films meeting eligible threshold / catalog and priority subset. Box office coverage = verified comparable records / scoped film-period-market requirements; record missing reasons. Source freshness = last successful verification and reporting cutoff, not last poll. Weighted readiness = original completed task weights / original total 224; expanded denominator frozen independently. Only verified COMPLETED tasks count. Test fixtures and document coverage do not count as production tests.
