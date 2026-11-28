# 09 · Data acquisition, source register and pipelines
Source of truth: private WordPress page 939 (read before each batch). Snapshot inspected 28 Nov 2026; modified 27 Nov 2026. A candidate source is not an approved feed. No bypassing restrictions, access controls or licence requirements.

| Source | Allowed currently | Owner / next step |
|---|---|---|
| Wikidata | cleared CC0 facts, automated import | Dev-04/08: query stable QIDs, source statements, timestamps, dedupe |
| Original makers/distributors announcements | cited factual editor entry, not automatic numeric feed | Dev-05/09: original dated URL, market, basis and cutoff, Data-18 review |
| Official YouTube channels | unmodified official embed by video ID | Dev-04/09/02: verify channel and availability |
| Own editorial reviews and reader votes | first-party, publish only after moderation and approvals | Dev-06; voting paused until consent and moderation QA/owner go-ahead |
| Official press kits | per-file written permission and credit | Dev-02/04/08/09: rights evidence; otherwise use no-art fallback |
| TMDB | not cleared for production | Dev-04: commercial licence request proposal |
| Sacnilk | citation link only; no bulk copying | Dev-05: permission/licence request; do not use as numeric import |
| Publisher critic scores (100+ sites) | link-only, scores hidden | Dev-06: opt-in per publisher, record written scope |
| Review RSS | internal discovery only, subject to feed terms; no public headline reuse | Dev-06: permission check; link to verified review |
| Letterboxd-based entry | hide | Dev-06: replace only with cleared alternative |
| IMDb datasets | not allowed for this commercial project | never use |
| BookMyShow, Box Office Mojo, Bollywood Hungama, TOI and other external scores/trackers | not established as cleared numeric providers here; no import or publication without explicit register clearance | Dev-05/06: propose licence; do not assume public = reusable |

## Common data contract
Source register entry: source_id, publisher, canonical URL, owner, allowed data fields, allowed use (automatic/manual/link-only/blocked), rights proof reference, expiry/terms, last checked, approval by human owner/editor. No secrets, personal reader details or copied article bodies in GitHub. Each record stores stable internal ID, source ID/URL, source publication/cutoff, retrieved_at, last_verified_at, approved_by, run ID, version and state (candidate, validated, approved, published, quarantined). Unknown is Pending with reason. Do not timestamp a failed check as verified.

## Film and person pipeline (Dev-04/08)
Inventory existing records; batch from approved sources, Telugu-first 2010–2026 then backfill and new releases. Store internal film ID, source QID where present, original/alternate title, release date/year and region, language, genres, runtime, synopsis written originally from verified facts, director, cast/roles and crew, person IDs, poster rights reference, official trailer ID, source per field. Match external IDs first; normalized title + year + language is candidate only, manually review ambiguity. Non-destructive dedupe with redirect and credit preservation. Validate dates, types, links and reciprocal credits; stage change-set old/new values; Data-18 verifies; QA sample 100 film links and check all batch IDs for uniqueness; Int-19 applies with compare-before-write and read-back. Weekly expansion and daily release check. Report actual coverage by year/language and missing fields; no fabricated synopsis/credits.

## Box office (Dev-05)
Read page 939 then check active releases and original producer/distributor claims hourly. Store canonical film ID, source, metric, region/market, scope, currency, original amount, INR crore, exchange rate/source/date if relevant, daily vs cumulative, previews vs opening day, release date and reporting cutoff. Never conflate net/gross/share or different cutoff dates. Worldwide equals India gross + overseas gross only with matching definitions/cutoff; if only worldwide is published retain it without guessing parts. AP/TS subregions Nizam/Andhra/Ceded only where source explicitly supplies them; do not double count. Preserve conflicting reports with attribution; use approved producer > distributor > licensed provider for equivalent basis and latest cutoff within rank, disclose conflicts. Manual editor entry remains manual; no automatic numeric claim unless source specifically cleared for it. Shared tfbz_bo_report view drives Home, dossier, hubs and Trade Explorer. QA compares each same-scope displayed number and timestamp, checks no false zero, mixed basis or hardcoded stale tile. Cache invalidation and read-back mandatory.

## Critics (Dev-06)
Build genuine critic/publisher directory, aim for 200+ candidate entries, never invent; fields critic ID, byline, outlet, source URL, independence/affiliation, permission status, scale and dates. Discovery from permitted RSS and official review links; exact film match + canonical review URL; dedupe syndication and same critic/film; distinguish text-only and numeric. Numeric reuse requires written permission and register clearance. Normalize explicitly defined scale to 0–100; equal-weight mean of eligible independent reviews; publish only at >=5. Link-only reviews do not count. Publish count, scale, date and sources, no fabricated sentiment. Data-18 checks rights and arithmetic; QA tests 4/5 reviews, duplicate, missing scale, revoked permission and corrections. Candidate count is not coverage.

## Readers (Dev-06)
First-party consented verified-email ratings only under current register; one eligible moderated rating per film per user, rate limits and burst hold per 05. Keep identifiers restricted to WordPress, never GitHub. Until owner approves formula and voting release, Pending. Existing proposed Bayesian formula in 05 uses m=100 and site-wide mean; specify and test 0–100 conversion and cold-start before approval. At <100 eligible votes do not show an official numeric meter (including provisional bands); resolve any current UI discrepancy via QA. No imported BMS/IMDb/Sacnilk/TOI/Letterboxd votes without rights and approved methodology; prevent double counting across platforms. Test 99/100, duplicate, rejected, edit, deletion and abuse. Show count and methodology.

## Automation and monitoring
Hourly Source Sync and scheduled jobs: record trigger, source, discovered count, validation, changed IDs, cache action, frontend before/after and log status (all eight from 05). Distinguish SUCCESS_CHANGED, SUCCESS_NO_CHANGE, BLOCKED_SOURCE, FAILED, QA_PARTIAL; successful poll is not successful import. Report last actual numeric change and source cutoff separately from last check. Preserve last verified record if stale and label freshness; never replace with fabricated zero. Retry only safe idempotent work, backoff and escalate after 3 hourly retries. Five-minute refresh requires a separately proven site scheduler/feed; not promised by ChatGPT. Reporting page 627 on 28 Nov showed 30 seen/0 staged and no numerical writes, no cleared feed; not evidence of automated collections.

## Artwork / goal extension (review required)
Film and person asset metadata, per-file licence proof, canonical media references and coverage audit must follow [12-artwork-and-media](12-artwork-and-media.md). Fact-source clearance is not image clearance.
