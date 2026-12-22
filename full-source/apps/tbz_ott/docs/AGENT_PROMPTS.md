# TBZ OTT — Master & Sub-Prompts for Your AI Coding Agent

Use these prompts sequentially in **Cursor**, **Windsurf**, **Claude Code**, or **GitHub Copilot Workspace** inside your `tvz_ott` repository.

---

## Master Prompt (System Architecture & Repo Setup)

```text
You are the Principal Product Designer and Full-Stack OTT Architect for TBZ OTT (repository: tvz_ott). 
Your goal is to transform TBZ OTT from an editorial blog layout into a world-class streaming platform competing with Netflix, Disney+, and Prime Video.

First, create a `/docs` folder in `tvz_ott` and commit:
1. `docs/DESIGN_BIBLE.md` (capturing our dark-mode #0A0C10 palette, #F5C518 Cinema Gold accents, 2:3 poster grids, 16:9 hero banners, and zero-dead-end navigation rules).
2. `docs/ARCHITECTURE.md` (defining routes `/ott`, `/ott/watch/[slug]`, `/ott/language/[lang]`, `/ott/my-list`, HLS video streaming, and watch-progress persistence).

Enforce these strict UX rules across all code you write:
- Never render editorial blog navigation headers inside `/ott` routes.
- Never show empty language tabs alongside unrelated fallback movies; hide empty catalogs or show a dedicated "Notify Me" state.
- Ensure 1-click access from any movie card to playback.
- Maintain strict 2:3 aspect ratios for catalog posters and 16:9 for hero banners.
```

---

## Sub-Prompt 1: App Shell & Hero Showcase UI

```text
Using `docs/DESIGN_BIBLE.md`, build the standalone TBZ OTT App Shell and Home Page (`/ott`):
1. Create a sticky glassmorphic top navbar (`backdrop-blur-md bg-[#0A0C10]/80`) with the TBZ OTT logo, links (`Home`, `Movies`, `Languages`, `My List`), a live search bar, and user profile icon. Remove all blog/news links.
2. Build a full-bleed 16:9 Hero Banner component featuring gradient bottom/left vignettes, title typography, metadata pills (Year, Duration, Maturity Rating, Language), a 2-line synopsis, a primary gold `▶ Watch Now` button, and a secondary `+ My List` button.
3. Ensure full mobile responsiveness (stacking controls cleanly on viewports < 768px).
```

---

## Sub-Prompt 2: Language Hubs & Horizontal Swimlanes

```text
Build the Content Discovery components for TBZ OTT:
1. Create a reusable `<ContentCarousel title="..." items={[]} />` component with smooth horizontal scrolling, left/right hover arrows, and 2:3 vertical poster cards (`rounded-lg`, hover scale `1.04`, subtle gold border glow on focus).
2. Build the Language Hub filter bar (`All`, `Telugu`, `Tamil`, `Hindi`, `English`, `Malayalam`, `Kannada`). Dynamically check item counts per language: if a language has 0 titles, display a sleek "Coming Soon to [Language]" card with an email/push notification opt-in—never render unrelated titles beneath an empty state message.
```

---

## Sub-Prompt 3: Custom Theater Video Player (`/ott/watch/[slug]`)

```text
Replace the default browser `<video>` tag with a custom, production-grade OTT Video Player component at `/ott/watch/[slug]`:
1. Support HLS (`.m3u8`) playback with fallback to `.mp4`.
2. Build a custom overlay HUD that auto-hides after 3 seconds of mouse inactivity, featuring: top back-navigation bar with title, center `-10s` / `Play-Pause` / `+10s` controls, bottom interactive scrub bar, time remaining, volume slider, playback speed toggle, and fullscreen button.
3. Add keyboard shortcuts (`Space` to play/pause, `ArrowLeft`/`ArrowRight` to seek 10s, `F` for fullscreen, `M` to mute).
4. Save playback timestamps to `localStorage` (and user DB if authenticated) to power a "Continue Watching" carousel on `/ott`.
```
