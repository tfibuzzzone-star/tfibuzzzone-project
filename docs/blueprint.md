# TFIBuzzZone — Master Project Blueprint

28 Nov 2026 · Live, editable version: https://claude.ai/artifact/TGkDYFWn1T2BYGGP57aBcj (diagrams are in the live doc)

TFIBuzzZone becomes the most trusted Telugu-first global home for cinema (Telugu cinema as the primary subject, English as the launch UI language, Telugu pages and labels in Telugu script; see `plan/00-goal-card.md`): a sourced film database, honest box-office reporting and critic coverage, with a newsroom and games around it. The engine is already built; this project takes it from coming-soon to launch, then to scale.

## Where the site stands today

| Area | Today (28 Nov 2026) |
| --- | --- |
| Status | WordPress.com Atomic site, Coming Soon on, not launched; created 21 Nov 2026 |
| Film catalog | 1,686 published movie records (`tfbz_movie`), taxonomies for language, genre, year, actor, director |
| People | 1,415 published cast and crew profiles (`tfbz_person`) |
| Public hubs | Home, Movies, People, Search, Compare Films, Upcoming Releases, Telugu Box Office, Box Office This Week, Games, FRAMEBREAK, Varanasi, AOT pages, Newsroom, About, Editorial Standards |
| Newsroom | 13 published posts, mostly Aakasamlo Oka Tara (AOT) coverage; 1 December lineup draft |
| Custom plugins | 13 TFIBuzzZone plugins: Film Universe, Catalog Foundation, Cinema Studio, Reporting Records, Film Reporting Panels, Live Reporting, Hourly Source Sync, Critic Coverage, Linked Critic Reviews, Cinema Arcade, FRAMEBREAK, Breadcrumbs, starter content |
| Ops pages | 40+ private logs: import runs 2015–2026, credits logs, duplicate and date audits, source register, defect backlog |
| Legal | Privacy, Cookie, Terms, Copyright, Ad/Affiliate disclosure and Contact all still in draft, awaiting owner details |

**The gap is not features, it's trust and finish:** legal pages, cleared ratings and box-office data, rights-cleared artwork, deduplicated records, and browser-tested mobile UX.

## Vision & positioning

**Mission:** Telugu roots. Global reach. Every number sourced, every opinion labelled.

**Positioning line:** *The cinema. In full frame.* — the one Telugu cinema site you can cite.

| | Typical Telugu film sites | TFIBuzzZone |
| --- | --- | --- |
| Box office | Unsourced "tracking" figures, often inflated | Only producer/distributor-confirmed or licensed figures, each with its source link; "Pending" when unverified |
| Reviews | One house rating | Aggregated critic links + moderated reader voice, clearly separated |
| Database | Thin film pages | Canonical film and person records with credits, years and filmographies |
| Language | Telugu or Telugu-English mix | Clean English for NRI and global audiences, Telugu terms explained |
| Extras | Gossip galleries | Original games, explainers and analysis |

The moat is **trust**: the editorial standards page, source register and "never fabricate" rule already in the backlog are the brand.

## Audiences

| Audience | Who | Comes for | Keeps coming for |
| --- | --- | --- | --- |
| Core fans | Telugu speakers in AP/Telangana, 18–35 | Release dates, box office, reviews | Daily news, games, Compare Films |
| NRI diaspora | US, UK, Gulf, Singapore, Australia | Where to watch, overseas collections, release in their city | Weekly roundups, OTT guides |
| Pan-India & global viewers | Discovered Telugu via RRR, Pushpa, Kalki | "What to watch next", explainers | Filmographies, curated lists |
| Trade & press | Journalists, analysts, researchers | Sourced numbers they can cite | Source register, data exports |

Primary at launch: NRI diaspora and global viewers, served Telugu-first content in English with Telugu-language pages. Core fans follow through games, fast news and the Telugu page.

## Information architecture

Main navigation (canonical labels, `plan/01-design-system.md`): **Movies** (directory, Search, Compare, Upcoming) · **People** · **Box Office** (Telugu Box Office, This Week, Trade Explorer, film hubs) · **Reviews** · **News** (Telugu Cinema posts, Bollywood, Hollywood, OTT, Analysis; the Telugu-language page 8 is reached by the language switch) · **Arcade** (Games, FRAMEBREAK). Footer: About, Editorial Standards, Corrections, legal pages, Contact. Page ownership: `plan/02-ownership-map.md`.

## Product pillars and features

| Pillar | Already live (in development) | Launch work | Next |
| --- | --- | --- | --- |
| **Film Universe** | Movies, People, Search, Compare, Upcoming, Cinema Dossier template | Dedupe records, enrich empty profiles, server-side actor/director filters and paging | Watch-where (OTT by country), curated lists |
| **Trade Desk** | Box Office hub, This Week, Trade Explorer V2, per-film collections shortcode | First verified records; honest Pending states site-wide | Licensed data feed, overseas-by-country, weekend charts |
| **Critics Meter** | Critic Coverage registry, Linked Critic Reviews, RSS discovery | Link-only critic sources (so the Critic Meter stays Pending until numeric scores are cleared); reader rating with consent + moderation | Critic profiles, consensus line per film |
| **Newsroom** | 13 posts, social drafts, AOT package | Editorial calendar, 2 originals/day, social accounts connected | Newsletter, explainers, interviews |
| **Cinema Arcade** | Trivia, emoji puzzles, daily quiz, FRAMEBREAK | Shareable result cards | Leaderboards, festival events |
| **Trust layer** | Editorial Standards, source register, corrections | Legal pages live, consent banner, public corrections log | Quarterly transparency report |

## System architecture

1. **Sources:** Wikidata and studio records · producer and distributor posts · publisher RSS and critic sites · consented reader ratings · official trailers
2. **Intake and staging:** Hourly Source Sync · approved batches with import and dedupe logs · Critic Coverage queue · reader rating approvals
3. **Editor approval:** nothing publishes unreviewed
4. **Core records:** Film Universe + Catalog · Reporting Records · Linked Critic Reviews
5. **Public pages:** Cinema Dossier · Reporting panels · Trade Explorer · Cinema Studio home · Arcade and FRAMEBREAK

## Content & data operations

**Golden rule: no number without a source, no image without clearance.** Unverifiable facts show as *Pending*, never as an estimate.

| Data type | Accepted sources | Pipeline | Cadence |
| --- | --- | --- | --- |
| Film and person facts | Wikidata, official studio and censor-board records, official trailers | Approved source batches → import log → duplicate audit → publish | Weekly batches |
| Box office | Producer/distributor announcements, licensed provider | Reporting Records → Film Reporting Panels → hub tiles | On announcement; hourly check |
| Critic reviews | Publisher RSS and links; editor-verified scores where cleared | Critic Coverage → Linked Critic Reviews → film meter | Hourly discovery, daily editor pass |
| Reader ratings | First-party, consented, moderated | Jetpack form → approvals page → meter | Daily moderation |
| Artwork & trailers | Official click-to-load embeds; press kits with written clearance | Rights cleanup log | Per file |
| News | Original reporting with attribution | Draft → editor review → social package → publish | 2–4 posts/day after launch |

## Design direction

Full, binding token set: `plan/01-design-system.md` (this table is a summary).

| Token | Value | Use |
| --- | --- | --- |
| Obsidian | #08090D | Page background |
| Gold | #D4AF37 | Primary accent, active nav, key numbers |
| Crimson | #FF304F | Live, breaking, "Now in theatres" |
| Ivory | #F5F5F0 | Text on dark; light-mode background |
| Verified Green | #2FBF71 | "Sourced" badges |
| Pending Amber | #E8A33D | "Pending verification" badges |
| Display font | Anton (uppercase) | Titles, wordmark, big numbers |
| Body font | Inter | Text and tables (tabular figures) |
| Telugu font | Noto Sans Telugu | All Telugu text, `lang="te"`, line height 1.7 |

Signature components: Frame Hero (1.43:1), Source Badge, Meter Pair (critics vs readers, never merged), Trade Table. Accessibility: WCAG AA, 44 px targets, reduced motion, tested at 320, 375, 768, 1024 and 1440 px.

## Launch gates

| ID | Gate | Done means | Owner |
| --- | --- | --- | --- |
| P0-01 | Internal pages hidden | All 40+ ops pages private; logged-out crawl finds none | Dev + QA |
| P0-02 | No uncleared numeric ratings | Full catalog scan | Data editor |
| P0-03 | Rating forms safe | Consent, privacy notice, moderation tested | Dev + legal |
| P0-04 | No hardcoded box office | Every film body and home tile uses the shared shortcode | Dev |
| P0-05 | No auto-generated figures | Only approved evidence or licensed feed | Editor-in-chief |
| P0-06 | Legal pages live | Owner details, legal review, consent banner | Owner + legal |
| P1-01/02 | Filters, search, paging | Server-side terms, backend pagination | Dev |
| P1-03 | Clean catalog | Non-destructive dedupe, enriched profiles | Data editor |
| P1-04 | Cleared artwork | Clearance per file or removed | Editor |
| P1-05 | Mobile UX | 320–1440 px acceptance; Lighthouse lab LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms | Design + QA |
| P1-06 | Social & newsroom | Accounts connected, previews verified | Social lead |

## Roadmap (proposed dates)

| Phase | When | Focus | Gate to next |
| --- | --- | --- | --- |
| 0 Harden | Dec 2026 | Close P0s, legal pages, dedupe | All P0s accepted |
| 1 Launch | Jan 2027 | Coming Soon off, Sankranti hubs, social, newsletter | Live and indexed |
| 2 Grow search | Feb–Apr 2027 | Schema everywhere, OTT where-to-watch, daily originals | 50k monthly users |
| 3 Release season | May–Aug 2027 | Varanasi hub, overseas by market, game leaderboards | Licence signed |
| 4 Platform | Sep 2027 on | Licensed box-office feed, data API, membership pilot | — |

## Growth & revenue

Growth loops: search on 3,100 film/people pages with schema · release-week hubs · shareable game and compare cards · "The Friday Frame" newsletter.

| Revenue | When | Notes |
| --- | --- | --- |
| Display ads | Launch | Labelled; none inside data tables |
| Affiliate (OTT, tickets, merch) | Phase 2 | Disclosed |
| Sponsored game weeks | Phase 3 | Marked "Sponsored" |
| Data/API for trade & press | Phase 4 | Licensed |
| Membership | Phase 4 | After audience is proven |

## KPIs and risks

| KPI | Target, 90 days after launch |
| --- | --- |
| Monthly users | 100,000 |
| Search share of traffic | 50%+ |
| Pages per session | 2.5+ |
| Newsletter subscribers | 5,000 |
| Films with verified collections | Top 50 releases of 2024–2026 |
| Corrections within 24 h | 100% |

| Risk | Mitigation |
| --- | --- |
| Box-office numbers can't be verified | Honest Pending states; pursue a licensed feed |
| Image/trailer rights complaints | Click-to-load official embeds; rights log per file |
| Plugin sprawl (13 custom + 2 MCP plugins) | Consolidate into 4 modules |
| Fan-war comments and spam | Moderation, Akismet, no open comments on numbers |
| Thin team | Automate imports; keep editorial approval human |

The 24-hour multi-agent sprint plan is in `plan/` (00–07) and `teams/` (00–10).
