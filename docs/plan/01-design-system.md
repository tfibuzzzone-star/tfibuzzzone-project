# 01 · Design system (tokens every page must use)

**Owner:** Dev-01 (Homepage team), because the master prompt gives navigation and visual hierarchy to the Homepage team. Dev-01 is the **only** agent that edits global styles, the theme's font settings, and the shared header, footer and navigation.
**Integration check:** Agent 19, never Dev-01 itself.
Page developers use the tokens and may not override them in page CSS.

## Colour tokens

Contrast ratios below are calculated against WCAG 2.1.

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `obsidian` | #08090D | Page background | n/a |
| `surface` | #14141A | Cards, panels | n/a |
| `surface-2` | #1C1C24 | Hover, skeletons | n/a |
| `ivory` | #F5F5F0 | Primary text | 18.2:1 on obsidian |
| `silver` | #B8BBC4 | Secondary text, captions, metadata | 10.4:1 on obsidian, 9.6:1 on surface |
| `muted` | #8A8D96 | Disabled text, placeholders only | 6.0:1 |
| `gold` | #D4AF37 | Primary accent, active nav, primary button, key figure | 9.5:1; Obsidian text on gold 9.5:1 |
| `gold-hover` | #E5C35A | Hover on gold elements | n/a |
| `crimson` | #FF304F | Live, breaking, "Now in theatres" badges | 5.5:1 as text on obsidian |
| `line` | #26262E | Decorative card borders and dividers only | n/a |
| `line-strong` | #6A6D76 | Input, button and chip borders; any border that is the only visual cue | 3.9:1 on obsidian, 3.6:1 on surface, 3.3:1 on surface-2 |
| `ember` | #2A2210 | Only as the warm stop of the no-art gradient | n/a (never behind text) |
| `verified` | #2FBF71 on #0F2E1E | "Verified" badge | 6.2:1 |
| `pending` | #E8A33D on #3A2A12 | "Pending" badge | 6.4:1 |

**Rules:**
- **Focus ring on gold surfaces** (gold buttons, the gold Arcade band) is a 2 px **obsidian** outline instead of gold.
- **Text on crimson is obsidian, never white.** White on crimson is 3.6:1, which fails AA.
- Crimson is never used for body text.
- No colour outside this table may appear on an accepted page.

## Typography

**Fonts:**
- **Latin:** Anton (display headings, uppercase) and Inter (everything else).
- **Telugu:** Noto Sans Telugu (weights 400, 600 and 800) for all Telugu text, display and body, with `lang="te"` set on the element.
- **Numbers:** Inter with `font-variant-numeric: tabular-nums` for all figures in tables and cards. Anton is used for big hero figures only (not for tables, because Anton lacks tabular figures).

| Token | Desktop 1440 | Mobile 375 | Font | Line height |
|---|---|---|---|---|
| `display` (hero title only) | 96 px | 52 px | Anton, uppercase | 0.95 |
| `h1` page title | 64 px | 40 px | Anton, uppercase | 1.0 |
| `h2` section heading | 40 px | 28 px | Anton, uppercase | 1.1 |
| `h3` card / sub heading | 22 px | 18 px | Inter 600 | 1.3 |
| `lead` (intro paragraph under a hero title) | 22 px | 18 px | Inter 400 | 1.5 |
| `wordmark` (TFIBUZZZONE logo text) | 28 px | 24 px | Anton, uppercase | 1.0 |
| `nav` (navigation links, footer links, standalone links, buttons) | 16 px | 15 px | Inter 500–700 | 1.2, inside a 44 px-tall target |
| `table-head` (table header cells) | 14 px | 13 px | Inter 600 | 1.2 |
| `badge` (status pills: Verified, Pending, Now in theatres, Upcoming, Breaking) | 12 px | 11 px | Inter 700 | 1.2 |
| `poster-title` (film name on a no-art poster) | 22 px | 18 px | Anton, uppercase | 1.1 |
| `eyebrow` ("03 / TRADE DESK") | 12 px, 3 px tracking | 11 px | Inter 700 | 1.2 |
| `body` | 17 px | 16 px | Inter 400 | 1.6 |
| `small` | 14 px | 13 px | Inter 400 | 1.5 |
| `figure-xl` (the single headline number in a box-office summary card or a meter; never in tables) | 44 px | 32 px | Anton | 1.0 |
| `figure` (tables, cards) | 16 px | 15 px | Inter 600 tabular | 1.4 |
| `te-display` / `te-h2` / `te-body` | 56 / 32 / 18 px | 36 / 24 / 17 px | Noto Sans Telugu 800 / 600 / 400 | 1.3 / 1.4 / **1.7** |
| `te-nav` (Telugu text in buttons, links, the language switch) | 16 px | 15 px | Noto Sans Telugu 600 | 1.2, inside a 44 px-tall target |

Telugu display is never set uppercase; Telugu has no case. Any page showing Telugu loads Noto Sans Telugu.

## Spacing, shape, layout

- **Spacing scale (4 px base):** 4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64, 96. Every padding, margin and gap uses one of these.
- **Section padding:** 56 px top on desktop, 32 px on mobile; side padding 32 px desktop, 20 px mobile.
- **Radius:** cards and panels 16 px; buttons, chips and badges are pills (999 px); images 12 px.
- **Content width:** max 1280 px with 32 px side padding (20 px on mobile; the mobile header alone uses 16 px so it fits at 320 px).
- **Breakpoints tested:** 320, 375, 768, 1024, 1440 px, plus reflow at 400% zoom with no horizontal scroll.
- **Touch targets:** at least 44 × 44 px for every button, input, chip, menu item, standalone link and pagination control. Links inside a sentence or a breadcrumb trail are exempt (WCAG 2.5.8 inline exception); breadcrumbs sit in a `<nav aria-label="Breadcrumb">`.
- **Buttons:** 48 px tall on desktop, 44 px on mobile. Primary is obsidian text on gold. Secondary is ivory text with a 1 px line-strong border.

## Image standards

| Image | Ratio | Minimum source size | Crop / focal point |
|---|---|---|---|
| Frame Hero stage (Home, at 768 px and wider) | 1.43 : 1 (IMAX), the whole hero box | 2400 × 1678 | Centre; key subject inside the middle 60% |
| Hero below 768 px, and the film dossier hero at every width | Content height (no fixed ratio); cleared art is cropped from the 1.43 : 1 master | same master | Centre |
| Film poster | 2 : 3 | 600 × 900 | Top-centre (keep the title block) |
| Trailer / still | 16 : 9 | 1280 × 720 | Centre |
| Person photo | 4 : 5 | 480 × 600 | Face in the upper third |
| News card | 16 : 9 | 960 × 540 | Centre |

**No-art fallback** (artwork not cleared, or missing). This is never a grey placeholder or stock photo:
- A token gradient: `radial-gradient(120% 90% at 70% 30%, #2A2210, #14141A 55%, #08090D)`.
- The film or person name in Anton, ivory, sized by context: `display` in a hero, `poster-title` on a card. On person tiles and cast cards the gradient carries no text, because the name sits beside it.
- The eyebrow line "Artwork pending clearance".

The hero always uses this when no cleared art exists. Debug labels (such as an aspect-ratio readout) never appear on pages.

## Components (one design, used by every team)

| Component | Owner | Anatomy |
|---|---|---|
| **Movie card** | Dev-07 (E-03); used on Home (H-05), directory, search, upcoming | `surface` card, 1 px `line` border (gold on hover/focus), radius 16, 12 px (desktop) / 8 px (mobile) padding. Poster 2:3, radius 12, cleared art or no-art fallback with `poster-title`. Optional top-left `badge` (Now in theatres = crimson, Upcoming = gold, both obsidian text). Title `h3` (max 2 lines), meta line `small` silver ("2026 · Telugu"). The whole card is one link |
| **Trending row** | Dev-01 (Home) using the movie card | `eyebrow` + `h2` + standalone "All movies →" link. Desktop: 6 cards in a grid. Mobile: horizontal scroll-snap row, 144 px cards |
| **Breaking ticker** | Dev-01 | Bar under the header, 1 px `line` bottom border. Crimson "BREAKING" `badge`, headline link (`body` desktop, `small` mobile, one line, ellipsis), 44 px Pause/Play button. Rotates every 6 s, stops on hover or focus, no auto-rotation under reduced motion. Approved published posts only |
| **Source badge** | Dev-05 | `badge` pill that links to the source: Verified (`verified` colours, "✓ Verified · {source}") or Pending ("Pending · awaiting official figure"). Directly under it, a `small` silver line: "Last verified {date, time} IST" (or "Last checked" for Pending) |
| **Box-office summary card** | Dev-05 | `surface` card: `eyebrow` scope label ("INDIA NET · WEEK 1"), `figure-xl` number or "Pending", source badge, last-verified line |
| **Trade table** | Dev-05 | Header row `small` silver with scope and unit in the header ("India net (Rs crore)"); body `figure` (Inter 16 tabular), numbers right-aligned; a final "Source · last verified" column with the source badge |
| **Meter pair** | Dev-06 | Two `surface` cards side by side: Critics and Readers. `eyebrow`, `figure-xl` score or "Pending", `small` count line ("Appears at 5 verified reviews ({n} so far)"). Never merged into one number |
| **Language switch** | Dev-01 | Desktop: segmented pill "EN · తెలుగు" in the header, 44 px tall, current language gold with obsidian text, `aria-current`. Mobile: a 44 px "తె" button beside Search. Links to the Telugu page with `hreflang="te"`; Telugu text always has `lang="te"` |

## Loading, empty and pending states

- **Loading:** skeleton blocks in `surface-2`, shaped like the final content.
  - The shimmer runs left to right over 1.2 s.
  - It is turned off under `prefers-reduced-motion`.
  - It shows after 300 ms, never instantly.
- **Empty search:** "No films match "{query}"." Two suggestion links: clear filters, browse by year.
- **Empty filter:** "No films for this combination." A button resets the last filter.
- **Pending figure:** a `pending` badge with "Pending verification · awaiting official figure", the last-checked time, and a link to "How we report".
- **Meter below threshold:** "Critic score appears at 5 verified reviews ({n} so far)." Or: "Audience score appears at 100 ratings." Never a 0.

## Shared page frame

- **Mobile pages show the same sections and fields as desktop**, stacked or scrolled sideways, never dropped.
- **Every page** uses the same header (wordmark, 6-item nav, search, language switch) and the same footer. On mobile the header is the wordmark plus the language, search and menu buttons, with 16 px side padding and 4 px gaps, so it fits at 320 px.
- **The breaking ticker appears on Home only.**
- **Every figure, on every page and width,** shows the full source badge ("✓ Verified · {source}" or "Pending · …") and the last-verified line. The badge and the line together form one link, at least 44 px tall.

## Navigation (canonical labels)

| Order | English | Telugu | Destination |
|---|---|---|---|
| 1 | Movies | సినిమాలు | Movies 135 |
| 2 | People | నటీనటులు | People 136 |
| 3 | Box Office | బాక్సాఫీస్ | Box Office 11 |
| 4 | Reviews | రివ్యూలు | Reviews 13 |
| 5 | News | వార్తలు | Newsroom 15 |
| 6 | Arcade | ఆర్కేడ్ | Games 160 |

- **Footer:** About, Editorial Standards, Corrections (anchor `#corrections` on page 297), Privacy, Cookies, Terms, Copyright, Disclosure, Contact. A link to a page that isn't published yet is hidden until that page is published, so there are never broken footer links.
- **Mobile quick-section chips** under the hero are an intentional shortcut row (one tap to a section without opening the menu), not a duplicate menu; the full menu also holds Search and the language switch.
- **Mobile:** a 44 px menu button opens a full-screen menu with all 6 items plus Search.

The Telugu labels are proposals for the owner to confirm. Editorial approval is needed before they go live.

## Accessibility (testable)

- **Skip link:** "Skip to content" is the first focusable element.
- **Focus:** a 2 px gold outline with 2 px offset on every interactive element; obsidian on gold surfaces.
- **Keyboard:** every control works by keyboard in a logical order. QA-12 runs a tab-through script.
- **Ticker:** has a visible Pause/Play button and stops on hover or focus (WCAG 2.2.2).
- **Alt text:** posters use "{Film} ({year}) poster"; person photos use "{Name}"; decorative images use `alt=""`.
- **Automated:** axe-core reports zero serious or critical issues at 375 and 1440 px.
- **Lab performance:** Lighthouse mobile, on a staging/preview URL.
  - LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms, Performance score ≥ 90.
  - These are labelled "lab results". Real-user Core Web Vitals don't exist while Coming Soon is on.

## Token audit (QA-12)

Every element in a mockup or template carries a `data-token` attribute naming its role (for example `h2`, `body`, `badge`), with its size, line height and weight set explicitly. Telugu text in the language switch and Telugu buttons uses `te-nav`. A script in a real browser at each tested width reads the computed style of every element and checks it **against its own role**, not just against the scale. An element without a role fails.

**It fails the page on:**
- a font family outside Anton, Inter or Noto Sans Telugu
- a colour outside the token table
- a font size, font family, weight or line height that doesn't match the element's role at that width
- a padding, margin or gap outside the spacing scale
- a radius not in {12, 16, 999}
- horizontal overflow
- a target under 44 px
- contrast under 4.5:1 (3:1 for text 24 px and up)
- overlapping elements
- an image ratio off its standard

It outputs a pass/fail table that is attached to the task as evidence.

## Mockups

`design/*.dc.html` (Home desktop, Home mobile, film dossier desktop, film dossier mobile) use these tokens and are the colour and layout reference. Mobile mockups are 375 px wide. Before any review, `python3 tools/token_audit.py design/*.dc.html` must report 0 issues. That static check covers roles, sizes, spacing, colours, radius and 44 px targets. In-sentence links are marked `data-inline` (WCAG 2.5.8 exemption).
