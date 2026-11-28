# 05 · Data rules (box office, ratings, sources, automation)

**Authoring and checking:**
- Record **authors** are the owning teams: Dev-04 films, Dev-05 box office, Dev-06 critic reviews, Dev-08 people.
- **Data-18 verifies** every record change against the Source Register (page 939) and never authors.
- **Rev-15 audits** a 20% sample of Data-18's verifications.

## Box-office data dictionary (one definition, used by every tile, panel and hub)

| Field | Definition | Unit and format |
|---|---|---|
| `worldwide_gross` | `india_gross` + `overseas_gross`, both on the same gross basis (ticket sales as reported, including tax where the territory's gross includes it). If a source reports only a worldwide total, store it with its stated basis and do not derive the parts | Rs crore, 2 decimals |
| `india_gross` | Gross ticket sales in India, including GST | Rs crore |
| `india_net` | India gross minus GST and entertainment tax | Rs crore |
| `overseas_gross` | Gross ticket sales outside India, converted at the source's stated rate (or RBI reference rate on the reporting date if the source gives none, with the rate recorded) | Rs crore; original currency kept in the record |
| `opening_day` | First full day of general release (paid previews recorded separately as `previews`) | Rs crore, with the scope stated (India net, India gross or worldwide gross) |
| `regional` | Per state or territory (AP/TS, Karnataka, Tamil Nadu, Kerala, Rest of India, North America, UK, Gulf, Rest of World) | Rs crore, with scope |
| `daily` | One calendar day, with the date and scope | Rs crore |
| `currency` | Display currency is Rs crore; original currency and amount are stored | ISO 4217 code |
| `reporting_cutoff` | The date and time up to which the figure counts | ISO 8601, IST |
| `source_url`, `source_type` | Where the figure came from: `producer`, `distributor` or `licensed_provider` | URL, enum |
| `last_verified_at` | When Data-18 last confirmed the figure against its source | ISO 8601, shown as "Last verified {date, time IST}" |

**Display rules:**
- Every figure shows its scope label (for example "India net"), a source link and "Last verified".
- Tiles, film pages and hubs read the same `tfbz_bo_report` record via the shared component. QA-11 checks that the three match for every film shown.

## When sources disagree

1. Keep every attributed figure as its own record. Never average or merge them.
2. **Primary figure:**
   - The producer's official figure, then the distributor's, then the licensed provider's.
   - Among equals, the latest `reporting_cutoff`.
3. Show the primary figure, plus "Other reported figures (n)" that expands to show each figure with its source and cutoff.
4. If no source is approved for that film, show Pending with the reason.

## Ratings

**Critic Meter:**
- **Eligible review:** a review from a verified critic in the directory (`tfbz_critic_review`) **with a numeric score** whose publication and reuse are cleared in the Source Register.
- **Not counted:** reviews without a numeric score are listed as links but excluded from the calculation.
- **Score:** each score is normalised to 0–100, then the **simple mean** is taken (equal weight).
- **Published only at 5 or more eligible reviews.**
- **Current constraint:** the Source Register and backlog item P0-02 currently allow **link-only** critic sources (no numeric reuse). Until scores are cleared, the Critic Meter shows Pending with "Critic scores awaiting source clearance", and critic links are listed. This is correct behaviour, not a defect.

**Audience Meter:**
- **Eligible rating:** 1–10 from a reader who:
  - verified their email
  - consented to the privacy notice
  - has one rating per film
  - passed moderation
- **Published only at 100 or more eligible ratings.**
- **Formula** ("approved vote-weighted calculation"). Proposed for owner approval:
  - **Weighted score = (v ÷ (v + m)) × R + (m ÷ (v + m)) × C.**
  - v = eligible votes, R = film mean, m = 100, C = site-wide mean across all films.
  - Shown on a 0–100 scale.
  - Until the owner approves the formula, the meter stays Pending.
- **Anti-abuse controls:**
  - one rating per verified email per film
  - Akismet on submissions
  - rate limit: 5 ratings per hour per email or IP
  - moderation queue
  - bursts of more than 30 ratings for one film in 10 minutes are held for review
- **Voting state:** voting is currently paused (backlog P0-03). It stays paused until consent and moderation pass QA and the owner approves.

**False zeros:** never displayed. Below threshold, the meter shows the Pending copy from `01-design-system.md`.

## Film and person facts

- **Approved sources:**
  - Wikidata
  - official studio, producer and censor-board records
  - official trailer credits
  - anything else listed in the Source Register
- **Duplicates:** merged non-destructively. The duplicate becomes a private redirect, and its source links are kept on the surviving record.
- **Unknown fields** show "Not yet verified". Fields are never guessed.

## Scheduled automation evidence (Hourly Source Sync)

A run counts as evidence only if all eight fields are captured:
1. Trigger timestamp
2. Source accessed (URL or batch ID)
3. Records discovered
4. Validations performed (with pass/fail)
5. Records changed (IDs)
6. Cache invalidation done (which caches)
7. Frontend update verified (page URL + before/after value + screenshot)
8. Success/failure log entry

**Sprint target:** at least one complete real run is captured.

**Five-minute refresh** is not claimed: the fastest check this environment can schedule is hourly. An automatic check is never reported as a successful import.
