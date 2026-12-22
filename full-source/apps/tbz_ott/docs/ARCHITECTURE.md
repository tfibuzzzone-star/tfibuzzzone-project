# TBZ OTT — Technical Architecture & Routing Specification

## 1. Route Map
- `/ott` — **Home:** Full-bleed Hero Showcase + Horizontal Swimlanes (*Continue Watching*, *Free to Watch*, *Language Hubs*, *Recently Added*).
- `/ott/watch/[slug]` — **Theater Player:** Distraction-free full-viewport player, keyboard shortcuts, watch-progress sync, and related titles below the fold.
- `/ott/language/[lang]` — **Language Hub:** Filtered catalog for a specific language (`telugu`, `tamil`, `hindi`, `english`, `malayalam`, `kannada`).
- `/ott/my-list` — **Watchlist:** Saved titles persisted via `localStorage` (guest) and user database (authenticated).

## 2. Media Streaming & Playback
- **Adaptive Bitrate Streaming:** Deliver video via HLS (`.m3u8`) using `hls.js` on non-Safari browsers and native HLS on Safari/iOS, with clean fallback to progressive `.mp4`.
- **Watch Progress Persistence:** Save `{ slug, currentTime, duration, updatedAt }` every `5 seconds` during playback to power the *Continue Watching* swimlane and auto-resume prompt.
- **Keyboard Shortcuts:**
  - `Space` or `K`: Toggle Play / Pause
  - `ArrowLeft` / `ArrowRight`: Seek `-10s` / `+10s`
  - `F`: Toggle Fullscreen
  - `M`: Toggle Mute

## 3. Non-Negotiable Engineering Guardrails
1. Isolate `/ott` layout from WordPress/blog global headers and footers.
2. Enforce `2:3` aspect-ratio containers with `object-fit: cover` and skeleton shimmer loaders so images never cause layout shift (CLS = 0).
3. Filter catalog queries strictly by `language` tag; never fall back to global items when a language filter returns an empty array.
