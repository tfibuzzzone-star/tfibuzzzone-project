# Round 7: benchmark scorecard (homepage + movie page)

Author: Dev-01 author-side work (Claude). **This is not independent review.** Scores here are the author's self-assessment against the measured benchmarks. Per GOAL.md, a verified 10/10 needs Rev-14 and Rev-15 to score independently, with QA evidence. Coming Soon stays ON. No live page, template or production data was changed.

Date: 29 Nov 2026. Shared doc: https://claude.ai/artifact/YYRbi9Zg4c9sW2itEtVU53 (v8 snapshot; this file is the current version)

## Scope and method

- **Ours:** homepage draft page 5094 "Home — v2", movie page /movies/rrr-2022/, and new draft page 5110 "Movie page v2 preview — RRR".
- **Benchmarks:** IMDb, Rotten Tomatoes, Letterboxd, JustWatch, Netflix/Disney+ public pages. Each was checked on its homepage plus its RRR title page, at 375×812.
- **Measured live** with `round-7-measurements/measure.js`: IMDb homepage, IMDb RRR, Rotten Tomatoes homepage + RRR (web components, so partly visual), JustWatch India homepage (its RRR URL returned 404).
- **Not measured:**
  - **Letterboxd:** blocked by a Cloudflare human check, which was not attempted. Only the first screen of the RRR page was captured.
  - **Netflix:** no comparable public page was measured.
  - **Rows from known public designs:** Letterboxd and Netflix rows below rely on their known public designs.
- **Raw results:** `round-7-measurements/*.json`.

## What changed in this round (draft only)

**Homepage page 5094.** Blocks 6–8 are in `implementation/homepage/page-5094-v8-v9-addons.blocks.html`.

- **v8:**
  - Gold heading marker.
  - Phone posters widened from 106 to 128 px.
  - Minimum text raised from 11 to 13 px, with brighter meta text.
  - An honest "★ – Reviews soon" line on cards with fewer than 5 verified reviews.
  - 44 px watchlist touch target.
  - "See all →" on three more rows.
- **v9:**
  - Always-visible search on phones.
  - JustWatch-style 44 px service tiles.
  - Result count with "· sorted by …".
  - "Critic score" sort.
  - Floating back-to-top button.
  - "+ My list" on the hero.
  - Muted 10-second trailer preview on desktop hover. This applies only on desktop with pointer:fine and is off under reduced-motion.

**Movie page preview, draft page 5110** (`implementation/movie-page/rrr-v2-preview-5110.blocks.html`). The shared `single-tfbz_movie` template is untouched.

- **Layout:**
  - Title with the Telugu title.
  - Meta line.
  - Click-to-play trailer at the top (youtube-nocookie).
- **Score cards:**
  - Critic Meter card: 6.8/10 from 15 verified reviews, read from `[tfbz_live_critics movie="226"]`.
  - Fans score card says "opens after 100 moderated votes", matching the Dev-06 rule. No number is invented.
- **Calls to action:** full-width "+ Add to My list" (shares the homepage `tfbz-watchlist` store) and "Where to watch".
- **Navigation:** sticky section tabs, plus a sticky bottom bar with a mini poster, "Stream on ZEE5" and "+ My list".
- **Content sections:**
  - Genre pills.
  - Where-to-watch rows from `tfbz_ott_status`.
  - RT-style review cards: outlet, critic, date and score chip.
  - Cast cards with initials, because there are no cleared portraits.
  - Box office from `[tfbz_live_collections]`, which shows "pending" honestly.

**Checks run by the author.** These are not QA sign-off.
- 375 px and 1024 px screenshots.
- Tab switching, service filter, sort by score, count label, and hero My list add/remove.
- Draft movie page: trailer facade, score card parsing and the 15 review cards.
- The parser bug (it read "1015 verified reviews") was found and fixed.
- Not yet run: the five-width responsive set or keyboard-only pass required by GOAL.md.

## Summary (author self-score)

| Area | Before | Now (v9) | Best benchmark | Status |
|---|---|---|---|---|
| Look & feel / theme | 9.5 | 9.5 | Netflix / Disney+ 9.5 | At par |
| Typography | 8 | 9.5 | IMDb 9 | Ahead |
| Section headers & navigation | 9 | 9.5 | IMDb 9 | Ahead |
| Search | 8 | 9.5 | IMDb 9.5 | At par (phone search added) |
| Posters & cards | 8.5 | 9.5 | IMDb 9 | Ahead |
| Hero / trailer | 9 | 9.5 | IMDb 9.5 | At par (hover preview, hero My list) |
| Watchlist | 8 | 9 | IMDb 9.5 | Needs accounts for sync and "added by N" |
| Scores on cards | 6 | 7.5 | Rotten Tomatoes 9.5 | **Data**: only 3 of 21 featured films have 5+ verified reviews |
| Critic ratings on movie page | 7 | 9.5 (preview) | Rotten Tomatoes 9.5 | At par in preview; template rollout needs owner OK |
| Where to watch | 8.5 | 9.5 | JustWatch 9.5 | At par for streaming; Rent/Buy needs data |
| Filters & sort | 9 | 9.5 | JustWatch 9.5 | At par (count, critic-score sort) |
| Movie page structure | 7 | 9.5 (preview) | IMDb / RT 9.5 | At par in preview |
| Telugu depth | 9.5 | 9.5 | nobody above 6 | Lead |
| Accessibility | 9 | 9.5 | IMDb ~7 | Ahead (not independently tested) |
| Speed / weight | 9 | 9 | Letterboxd 9 | At par |
| **Overall (author)** | **9.0** | **9.5** | ~9.3 blended | Remaining gap is data, accounts and approvals |

## Parameter table

Columns:
- **Ours:** the current draft.
- **Best:** the best benchmark with its score.
- **To reach 10:** what beats it.
- **State:** ✅ done (author), 🟡 design/approval pending, 🔴 data/feature pending.

### 1. Theme & colour
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 1 | Page background | #0f1118 blue-black | Netflix #141414 / IMDb #000 (9.5) | Softer than pure black, still cinema-dark | ✅ |
| 2 | Light vs dark | Dark | IMDb/Netflix/JW dark; RT light (9.5) | Dark makes posters pop | ✅ |
| 3 | Accent | Gold #f0d78a | IMDb #f5c518 (9) | Muted gold, less harsh on black | ✅ |
| 4 | Link colour | Gold only | IMDb blue + yellow (8.5) | One accent, calmer | ✅ |
| 5 | Surface | #252833 | Disney+ #252833 (9.5) | Matched | ✅ |
| 6 | Text | #f9f9f9 | Netflix #fff (9) | Off-white, less glare | ✅ |
| 7 | Muted text contrast | #cfd0d8 | IMDb: 84 low-contrast items (7) | All meta text ≥4.5:1 | ✅ |
| 8 | Header bar | Slim dark bar | RT red 105 px (8) | More content above the fold | ✅ |
| 9 | Image scrims | Hero + collections | Netflix vignette (9.5) | Matched | ✅ |
| 10 | Shadows | Deep soft | Disney+ (9.5) | Matched | ✅ |

### 2. Typography
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 11 | Family | Inter | IMDb Roboto (9) | Inter is more legible small | ✅ |
| 12 | Body | 17 px | IMDb 16 px (9) | Suits Telugu readers on phones | ✅ |
| 13 | Line height | 1.5 | IMDb 1.5 (9.5) | Matched | ✅ |
| 14 | Smallest text | 13 px | IMDb 11 px (7) | Nothing under 13 px | ✅ |
| 15 | Type sizes | 6 | IMDb 6 (9) | Matched | ✅ |
| 16 | Section heading | 20/600 | IMDb 18/600 (9) | Slightly larger | ✅ |
| 17 | Heading marker | Gold 4 px bar | IMDb yellow bar (9.5) | Matched in our gold | ✅ |
| 18 | Heading case | Sentence | RT ALL CAPS (8) | Reads faster | ✅ |
| 19 | Card title | 15/600 | IMDb 16 (9) | 2-line clamp | ✅ |
| 20 | Movie H1 | 30/700 phone, 40 desktop (preview) | IMDb 28/400 (9) | Plus Telugu title line | ✅ preview |
| 21 | Telugu title | On preview | Letterboxd shows it (9) | Every film needs a Telugu title field | 🔴 data |
| 22 | Score typography | 13 px card / 40 px movie card | RT 16 px + icon (9) | Large on movie page | ✅ preview |
| 23 | Button text | 14–15/600–700 | IMDb 14/500 (9) | Matched | ✅ |
| 24 | Letter spacing | Normal | RT +0.26 px (9) | Keep normal | ✅ |

### 3. Layout & navigation
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 25 | Side padding | 16 px | IMDb 16 px (9.5) | Matched | ✅ |
| 26 | Header height | ~56 px | IMDb 56 (9.5) | Matched | ✅ |
| 27 | Main menu | Visible pill menu | IMDb hamburger (8.5) | Visible without a tap; live needs OK | 🟡 approval |
| 28 | Mega menu | Genres, years, languages | IMDb drawer (9) | Matched | ✅ |
| 29 | Phone search | Always-visible 44 px field (v9) | IMDb bar (9.5) | Matched | ✅ |
| 30 | "See all" per row | Every row | RT "VIEW ALL" (9) | Sentence case, all rows | ✅ |
| 31 | Section order | Watch-tonight first | IMDb (9) | Intent-led | ✅ |
| 32 | Page length | ~9 screens | IMDb 8.1 (9) | Matched | ✅ |
| 33 | Rhythm | 40–56 px | IMDb (9) | Matched | ✅ |
| 34 | Tabs | Cinemas/Streaming/Upcoming/My list, gold underline | JW (9.5) | Matched | ✅ |
| 35 | Sticky header | No (phones) | Most sites (9) | Correct | ✅ |
| 36 | Back-to-top | Floating 44 px after 3 screens (v9) | RT (9) | Matched | ✅ |
| 37 | Footer | Theme | IMDb (8.5) | — | ✅ |
| 38 | Movie section tabs | Sticky pill tabs (preview) | RT (9.5) | Active-section tracking | ✅ preview |

### 4. Hero
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 39 | Format | IMAX-frame carousel | IMDb trailer hero + Up next (9.5) | "Up next" rail on desktop | 🟡 next |
| 40 | Aspect | 1.43 | IMDb 1.78 (9) | Fits more poster | ✅ |
| 41 | Height | 28 % of screen | IMDb 25 % (9) | Matched | ✅ |
| 42 | Crops | Per-slide focal points | Netflix (9.5) | Matched | ✅ |
| 43 | Dots | 24 px | RT (9) | Matched | ✅ |
| 44 | Swipe | Yes | (9.5) | Matched | ✅ |
| 45 | Motion | Timed slides + muted hover preview on cards (v9) | Netflix (9.5) | Matched | ✅ |
| 46 | Hero CTAs | View, Trailer, + My list (v9) | IMDb (9) | Matched | ✅ |

### 5. Posters & cards
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 47 | Phone poster width | 128 px | IMDb 151 (9) | 2.7 visible | ✅ |
| 48 | Visible per row | 2.7 | IMDb 2.5 / Netflix 3 (9) | Sweet spot | ✅ |
| 49 | Ratio | 2:3 | All (10) | — | ✅ |
| 50 | Radius | 6 px | Netflix 4 (9) | — | ✅ |
| 51 | Shadow | Deep soft | Disney+ (9.5) | — | ✅ |
| 52 | Gap | 12 px | IMDb 8 (9) | — | ✅ |
| 53 | Hover | Lift + ring | Disney+ (9.5) | — | ✅ |
| 54 | Height consistency | Score line on every card | RT "--" (9) | Honest placeholder | ✅ |
| 55 | Badges | BMS / platform | JW chips (9) | — | ✅ |
| 56 | Play button | 44 px | RT (9) | — | ✅ |
| 57 | Landscape cards | 171 px 16:9 | IMDb 311 (9) | — | ✅ |
| 58 | Image weight | Photon w=300 | (9) | — | ✅ |
| 59 | Lazy loading | Yes | (10) | — | ✅ |
| 60 | Alt text | All | IMDb (10) | — | ✅ |
| 61 | Collections | Image + gradient | Letterboxd (9) | — | ✅ |
| 62 | Star avatars | Initials | IMDb photos (9.5) | Rights-cleared portraits (Dev-08) | 🔴 media |

### 6. Scores & critic ratings
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 63 | Score on every card | 3 of 21 | RT every card (9.5) | ≥5 eligible reviews for every featured film | 🔴 data |
| 64 | Format | ★ 6.8 /10 | IMDb /10 (9.5) | Familiar to Telugu audiences | ✅ |
| 65 | Critics + fans side by side | Card shown; fans pending (preview) | RT (9.5) | ≥100 moderated votes, voting enabled | 🔴 feature |
| 66 | Threshold | 5 verified | RT (9) | Count is shown | ✅ |
| 67 | Review count | "15 verified reviews" | RT (9.5) | — | ✅ |
| 68 | Badge size | 13 px chip | RT (9) | — | ✅ |
| 69 | Top badge | — | RT Certified (9.5) | "TFIBuzz Pick" rule (≥7.5, ≥10 reviews) | 🟡 after data |
| 70 | Critics' picks row | Badge + bar + count | IMDb (9) | — | ✅ |
| 71 | Movie score card | 40 px score, bar, count, link (preview) | RT (9.5) | Matched | ✅ preview |
| 72 | Consensus | — | RT (9.5) | One-line editor verdict field per film | 🔴 content |
| 73 | Review cards | Outlet, critic, date, score chip (preview) | RT (9.5) | Matched; add critic avatars when cleared | ✅ preview |
| 74 | Histogram | — | Letterboxd (9.5) | Needs reader votes | 🔴 feature |
| 75 | Rate it | — | RT (9.5) | Needs reader votes | 🔴 feature |
| 76 | Score colour | Gold only | IMDb Metascore green (8.5) | Less noise | ✅ |

### 7. Trailer
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 77 | Button | 44 px ▶ | IMDb pill (9) | — | ✅ |
| 78 | Player | Floating draggable | IMDb full page (9) | Keep watching while scrolling | ✅ |
| 79 | Drag bug | Fixed | — | — | ✅ |
| 80 | Source credit | Shown | (9) | — | ✅ |
| 81 | Movie trailer | Top, click-to-play (preview) | IMDb (9.5) | Matched | ✅ preview |
| 82 | Video count | 1 per film | IMDb "Videos 99+" (9) | Teaser/glimpse/songs list | 🔴 content |

### 8. Watchlist & buttons
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 83 | Entry point | + on posters and hero | IMDb (9.5) | — | ✅ |
| 84 | Tap target | 44 px | IMDb 41.6 (9) | — | ✅ |
| 85 | Feedback | Toast + pressed state | IMDb (9.5) | — | ✅ |
| 86 | List home | My list tab | IMDb page (9) | — | ✅ |
| 87 | Sync | Browser only | IMDb account (9.5) | Reader accounts | 🔴 feature |
| 88 | Social proof | — | IMDb "Added by 314K" (9.5) | Accounts or anonymous counter | 🔴 feature |
| 89 | Movie primary CTA | Full-width gold (preview) | IMDb (9.5) | — | ✅ preview |
| 90 | Sticky CTA bar | Stream + My list (preview) | RT (9.5) | — | ✅ preview |
| 91 | Primary button | Gold, 44–48 px | IMDb 36 (9) | — | ✅ |
| 92 | Secondary | Outline | RT (9) | — | ✅ |
| 93 | Case | Sentence | RT caps (8.5) | — | ✅ |

### 9. Where to watch
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 94 | Cinemas | BMS + showtimes + city note | IMDb (9) | — | ✅ |
| 95 | Service display | 44 px service tiles (v9); rows on movie page | JW logo tiles (9.5) | Official logos only if licence allows | ✅ |
| 96 | Stream/Rent/Buy | Stream only | JW with prices (9.5) | Rent/Buy data | 🔴 data |
| 97 | My services | — | IMDb (9) | Saved preferred services | 🟡 next |
| 98 | Telugu OTTs | aha, ETV Win, Sun NXT | JW partial (8) | — | ✅ |
| 99 | Result count | "7 titles · sorted by …" (v9) | JW (9.5) | — | ✅ |

### 10. Filters & sort
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 100 | Sort | Date, A–Z, Critic score (v9) | JW (9.5) | Popularity needs analytics | ✅ |
| 101 | Genre | Chips | IMDb (9) | — | ✅ |
| 102 | Year | Tiles + counts | Letterboxd (9) | — | ✅ |
| 103 | Language | Telugu-first | JW (9) | — | ✅ |
| 104 | Stars | Row + counts | IMDb (9) | — | ✅ |
| 105 | Filter in URL | — | JW (9) | Shareable links | 🟡 next |

### 11. Movie page structure
| # | Parameter | Ours (preview 5110) | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 106 | Above the fold | Title → trailer → score cards → CTA | IMDb (9.5) | — | ✅ preview |
| 107 | Genre pills | 32 px outline | IMDb 30 px (9) | — | ✅ preview |
| 108 | Meta line | Year · runtime · language · release | RT (9.5) | Add certificate when `tfbz_age_rating` filled | 🔴 data |
| 109 | Cast | Cards linking to people pages | IMDb with photos (9.5) | Rights-cleared portraits | 🔴 media |
| 110 | Section tabs | Sticky | RT (9.5) | — | ✅ preview |
| 111 | Box office | Shortcode; "pending" | IMDb (9) | Publish 16 private reports after review | 🔴 data |
| 112 | Related | (existing template) | IMDb (9) | Add to preview | 🟡 next |

### 12. Accessibility & speed
| # | Parameter | Ours | Best | To reach 10 | State |
|---|---|---|---|---|---|
| 113 | Small targets | ~20 | IMDb 255 (6) | — | ✅ |
| 114 | Low contrast | ~0 | IMDb 84 (6) | — | ✅ |
| 115 | Headings | One H1, H2 per section | IMDb none (7) | — | ✅ |
| 116 | Focus | Visible rings | Netflix (9) | Keyboard-only pass still to run | 🟡 QA |
| 117 | Reduced motion | Respected, including hover preview | (9) | — | ✅ |
| 118 | Requests | ~70 | IMDb 133 (8) | — | ✅ |
| 119 | DOM | ~3k nodes | IMDb 10,419 (7) | — | ✅ |
| 120 | Consent sheet | None | RT/JW (7) | — | ✅ |
| 121 | App nag | None | IMDb (6) | — | ✅ |

## What blocks a verified 10/10

1. **Owner approvals:**
   - Apply the movie-page preview to the shared `single-tfbz_movie` template, which affects every film page.
   - Move the menu live.
   - Make draft 5094 the homepage.
2. **Data, with human editorial approval:**
   - ≥5 eligible critic reviews for each featured film (scores currently on 3 of 21).
   - Publish the 16 private box office reports.
   - Fix the critic ID on Gulte review 882.
   - Telugu titles, age ratings and editor verdicts.
3. **Features:**
   - Reader voting with ≥100 moderated votes before a fans score shows.
   - Reader accounts for watchlist sync.
4. **Independent review:**
   - Rev-14 and Rev-15 scoring.
   - Five-width responsive screenshots.
   - Keyboard-only pass.
   - Evidence on issue #2.
