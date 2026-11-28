# 12 · Movie posters, star cast & crew portraits and media operations
Status: planning extension only; subject to fresh independent review and owner approval before development. Existing 82-task scope to be reconciled by Orch-16; no duplicate owners or unapproved writes. Follow 01 design tokens, 05 data rules, 09 data runbook, 10 editorial standards and live Source Register 939.

## Asset specification (existing approved dimensions)
| Asset | Ratio / minimum source | Display and placement |
|---|---|---|
| Film primary poster | 2:3, 600 × 900 | Movie directory, homepage/trending cards, search, dossier, upcoming, review cards; preserve title block, no stretch |
| Film backdrop/hero | 1.43:1 master, 2400 × 1678 | Desktop homepage frame hero; content-height responsive dossier hero and mobile; preserve focal point |
| Cast or crew portrait | 4:5, 480 × 600 | Person directory, person page, film credits and filmography; face upper third, no crop that hides face |
| Still/trailer thumbnail | 16:9, 1280 × 720 | Film media gallery, articles, official trailer click-to-load |
| News card | 16:9, 960 × 540 | Newsroom, category and related story cards |
| Social crop | 1200 × 630 and 1080 × 1350 | Approved X link previews and Instagram creatives; safe crop, credit/rights and no misleading labels |

Star cast means lead actors, supporting actors and credited performers; crew includes directors, producers, writers, composers, cinematographers, editors and other verified roles. Use authentic photos, never AI-generated likenesses presented as actual photos, and never match a face by resemblance alone. Verify identity by credited source and canonical person ID. Use unique correct film ID, language/version, release year and official artwork designation. No poster substitution with unrelated movies or generic art.

## Source selection & rights
Read page 939 before every batch. Official press kits require written per-file permission and credit; approved official YouTube video embeds remain unmodified, not permission to extract and republish stills. Wikidata facts clearance does not license images. Wikimedia Commons or other explicitly licensed media may be proposed only after human clearance of source and each file's commercial reuse, attribution and derivative terms in 939; not automatically approved. Studio/distributor, actor/crew official channels, photographer/agency and publicist press kits are candidate discovery channels, not automatic permission. TMDB production use not cleared; IMDb datasets prohibited for project; do not scrape or hotlink unauthorized imagery from Google Images, social posts, film sites or trackers. Do not misrepresent fair use as guaranteed. Record licence and removal conditions; no copying or release until clearance.

## Asset catalog contract
asset_id, entity_type, canonical film/person ID, asset_type, variant/language, original URL, publisher/rights holder, permission or licence reference, permitted uses (site/social/crop), credit, clearance status, acquired/verified date, expiry, original width/height, aspect ratio, checksum, focal point, alt text, caption, optimized media ID/URL, usage page IDs and revision, replacement/takedown history. Store actual licence evidence privately; never commit credentials, private correspondence or unlicensed media. One canonical primary poster per film and portrait per person, additional variants explicitly labelled; component owners consume record reference, not independent hardcoded images.

## Acquisition workflow
1. Dev-04/08 inventory all film/person records; classify real cleared, missing, wrong/duplicate, broken, low-resolution, clearance pending, revoked. Produce counts with denominators and priority queues (homepage, active/upcoming releases, featured films and credited leads, then all historical records).
2. Find candidate assets only from source-approved channels; match identity/film, verify resolution, attribution and written rights. Data-18 verifies independently; missing clearance remains pending, not published.
3. Prepare approved originals and responsive variants in private staging; preserve aspect ratio and focal point, use WebP/AVIF where supported with compatible fallback, explicit width/height and srcset, lazy load below fold, priority only hero, avoid excessive payload and duplicate downloads. Never upscale to claim original quality. Use existing design tokens for consistent cards.
4. Create change-set with old/new media references, asset ID and proof, never upload uncleared assets; QA checks staging and Data-18 confirms rights; both reviewers sign off; Int-19 performs compare-before-apply, approved release and read-back. Rollback restores previous media references.
5. Every component reads canonical asset ID: Dev-01 Home; Dev-07 Explorer; Dev-04 dossier and cast cards reference Dev-08 profiles; Dev-08 people templates; Dev-09 Upcoming; Dev-02 news/post bodies; Dev-03 article layouts and previews; Dev-05/06 box office/reviews cards reference Dev-04 poster. Dev-10 and marketing use approved social crops only. No duplicate asset ownership.
6. QA verifies actual HTTP/media rendering, image dimensions, correct title/person attribution, captions, accessibility and mobile/desktop crop; sample at all five widths plus full inventory check for missing/broken/uncleared assets. If rights revoked, quarantine, remove from every usage and invalidate caches under release owner; record incident and retest. Scheduled maintenance audits availability/expiry and reports gaps, does not auto-publish new unreviewed assets.

## Agent task mapping (augment existing cards)
| Agent | Task reference / scope | Acceptance |
|---|---|---|
| Dev-04 | M-01, M-03, M-10, M-12: film poster/backdrop inventory, enrichment and rights metadata | 100% of released posters match canonical film and cleared usage |
| Dev-08 | C-01, C-05, C-06: portrait catalog, cast/crew profile and directory | 100% of released portraits match person, are cleared, correct crop |
| Dev-01, Dev-07 | H-05, E-03: shared homepage and movie cards | Same poster as dossier, no distortion or duplicate download |
| Dev-02 / Dev-03 | N-04, A-01, A-04, A-05: article imagery, poster/still balance, share assets | Relevant distinct visuals, credit and rights proof, approved fallback |
| Dev-09 | Upcoming and Varanasi art | Official assets only, correct release/version |
| Data-18 | Every asset change-set | Identity and rights evidence verified; no self-approval |
| QA-11 | Functional image checks | Zero broken or mismatched images on accepted pages |
| QA-12 | Crop, responsive design, alt text, contrast | Five widths, no overflow or stretched images; screenshots |
| QA-13 | Regression/performance | Existing Lighthouse thresholds and no CLS regression |
| Rev-14/15 | Independent review | Both 10/10 per original gates |
| Int-19 / Rel-17 | Approved deploy, rollback, expiry/takedown | Read-back, cache invalidation and incident log |
| Operations & marketing | Daily gap/rights checks and cleared social package | Report actual counts; owner/editor approval before publishing |

## Coverage and acceptance
Report all-catalog denominators separately for film posters and people portraits, and counts for cleared/displayed, pending permission, no source, wrong/broken, and priority coverage. Proposed target: 100% of records with available rights-cleared assets display correctly; pursue full real-art coverage across all records, but no artificial 100% when permission is missing. Never count fallback as real artwork. Before declaring accepted: zero unauthorized, wrong, broken, distorted or unrelated images; all displayed assets rights-verified and correct; all missing assets have approved token-gradient fallback with tracked reason, never the basic grey MOVIE POSTER placeholder. Outstanding artwork gaps are transparently reported and assessed against acceptance scope by both reviewers. No new production changes authorized by this plan.
