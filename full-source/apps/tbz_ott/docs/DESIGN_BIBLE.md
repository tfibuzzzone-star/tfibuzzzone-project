# TBZ OTT — End-to-End Design Bible

## 1. Core Design Philosophy
- **Theater-First Immersion:** Dark UI surfaces eliminate glare and let movie artwork command 100% of visual attention.
- **Zero Dead Ends:** Every screen must either start playback in 1 click or guide the user directly to an active collection.
- **Recognition Over Recall:** Clear progress bars, watch-status badges, and crisp metadata pills prevent users from guessing where they left off.

---

## 2. Design Tokens & Visual Language

### Color Palette
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-primary` | `#0A0C10` | Main viewport background (Deep Obsidian) |
| `--bg-surface` | `#141821` | Poster card backgrounds, drawers, modals (Elevated Slate) |
| `--bg-glass` | `rgba(10, 12, 16, 0.80)` | Sticky top navigation (`backdrop-filter: blur(12px)`) |
| `--accent-gold` | `#F5C518` | Primary CTAs, active tabs, progress bars (Cinema Gold) |
| `--accent-gold-hover` | `#FFD43B` | Hover/focus state for primary buttons |
| `--text-on-gold` | `#0A0C10` | High-contrast label text inside gold buttons |
| `--text-primary` | `#FFFFFF` | Headings, active nav items, movie titles |
| `--text-secondary` | `#9CA3AF` | Synopses, durations, release years, inactive tabs |
| `--border-subtle` | `rgba(255, 255, 255, 0.10)` | Card borders, dividers, secondary buttons |

### Typography
- **Display & Title Font:** `Plus Jakarta Sans` or `Outfit` (Weights: `700 Bold`, `800 ExtraBold`, letter-spacing `-0.02em`)
- **UI, Metadata & Body Font:** `Inter` (Weights: `400 Regular`, `500 Medium`, `600 SemiBold`)
- **Type Scale:**
  - Hero Title: `clamp(2rem, 4vw, 3.5rem)`
  - Section Swimlane Heading: `1.25rem` (`20px`)
  - Card Title: `0.95rem` (`15px`)
  - Metadata Pill (`2008 • 10m • U`): `0.8125rem` (`13px`)

### Aspect Ratios & Spacing
- **Hero Showcase Banner:** `16:9` on Desktop (`max-height: 75vh`), `4:5` on Mobile (`< 768px`)
- **Catalog Poster Cards:** Strict `2:3` vertical aspect ratio (`border-radius: 8px`)
- **Continue Watching Cards:** `16:9` landscape thumbnail with a `3px` bottom `--accent-gold` progress bar
- **Grid & Swimlane Gutters:** `48px` horizontal padding on desktop, `16px` on mobile; `16px` gap between poster cards

---

## 3. Component Specifications

### A. Sticky Top App Bar
- **Left:** `TBZ OTT` wordmark + primary links (`Home`, `Movies`, `Languages`, `My List`).
- **Right:** Expandable live search input + User Profile avatar/menu.
- **Rule:** Zero editorial blog links (`In Cinemas`, `Box Office`, `News`) on `/ott` routes.

### B. Hero Showcase Banner
- Full-bleed key art with a multi-stop linear gradient vignette (`linear-gradient(to top, #0A0C10 5%, transparent 60%)` and `linear-gradient(to right, #0A0C10 15%, transparent 70%)`).
- Overlay content: Title, Metadata Row (`Year • Duration • Rating • Language`), 2-line clamped synopsis, primary gold `▶ Watch Now` CTA, and secondary glass `+ My List` button.

### C. Language Hubs & Empty States
- Supported tabs: `All`, `Telugu`, `Tamil`, `Hindi`, `English`, `Malayalam`, `Kannada`.
- **Strict Rule:** If a language has `0` titles, render a dedicated `"Coming Soon to [Language]"` card with a `"Notify Me"` CTA. Never display unrelated titles underneath an empty-state message.

### D. Custom Theater Video Player
- Auto-hiding HUD after `3000ms` of cursor inactivity.
- Controls: Back button with title, center `-10s` / `Play-Pause` / `+10s`, bottom interactive scrub bar with timestamp preview, volume slider, audio/subtitle track selector, speed toggle (`0.75x–2x`), and fullscreen toggle.
- Attribution / Creative Commons licensing belongs in a subtle `Credits & Licensing` accordion below the fold—never cluttering the theater viewport.
