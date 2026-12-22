# TBZ OTT — UI/UX Critique & Top 3 Global OTT Benchmark

## 1. Harsh UI/UX & Navigation Critique (Current State)

1. **Identity Crisis (Editorial Blog vs. Streaming App)**
   - The top navigation bar (`In Cinemas`, `Streaming`, `Upcoming`, `Reviews & Ratings`, `Box Office`, `News`) belongs to an entertainment news publication, not a streaming service.
   - Users visiting `/ott` to watch movies are distracted by editorial links and WordPress admin/theme chrome (`Edit Page`), breaking theater immersion.

2. **Dead-End Navigation & Redundant Clicks**
   - Watching *Big Buck Bunny* requires clicking `FREE TO WATCH`, scrolling past a hero card that already displays the title, clicking `WATCH FILM`, and scrolling down again to an embedded inline `<video>` element (`Watch Big Buck Bunny`).
   - Top OTT platforms launch full-screen or theater-mode playback in **one click**.

3. **Broken Information Architecture in Language Tabs**
   - Selecting `Telugu`, `Tamil`, `Hindi`, `English`, `Malayalam`, or `Kannada` renders *"No [Language]-language titles are available yet"*, while keeping the *Big Buck Bunny* card pinned directly below it.
   - Displaying empty states alongside unrelated fallback content confuses users and erodes catalog trust.

4. **Amateur Visual Hierarchy & Typography**
   - Default WordPress theme typography, boxy unstyled buttons (`FREE TO WATCH`, `WATCH FILM`), and raw Creative Commons licensing text directly beneath the player make the interface feel like a raw prototype rather than a consumer OTT product.
   - **Aspect Ratio Mismatch:** Landscape blog thumbnails are used instead of industry-standard **2:3 vertical movie posters** (catalog grids) and **16:9 widescreen hero banners** (featured showcase).

5. **Barebones Video Player**
   - Default browser `<video>` controls lack essential OTT features: no `-10s` / `+10s` skip buttons, no playback speed toggle, no adaptive bitrate/quality selector (`Auto / 1080p / 4K`), no audio/subtitle switcher, and no keyboard shortcuts.

---

## 2. Head-to-Head Gap Analysis: TBZ OTT vs. Top 3 Global OTTs

| UX Pillar | Current TBZ OTT | Top 3 Global Standard (Netflix / Disney+ / Prime) | Required Upgrade for TBZ |
| :--- | :--- | :--- | :--- |
| **App Shell** | WordPress blog header + footer (`Edit Page` bar visible). | Dedicated dark-mode (`#0A0C10`) app shell with minimal sticky top nav (`Home`, `Movies`, `Series`, `Languages`, `My List`). | Strip editorial blog nav on `/ott` routes; isolate the OTT into a standalone app layout. |
| **Hero Section** | Static text header (`TBZ OTT`) + two boxy buttons. | Full-bleed 16:9 widescreen hero banner with key art, title logo, metadata tags (`2008 • 10m • U • 3D`), and primary `▶ Play` CTA. | Replace text-only top section with a dynamic featured showcase banner. |
| **Catalog Grid** | Single bulky horizontal card repeated across pages. | Horizontal carousels (`Trending Now`, `Telugu Blockbusters`, `Free to Watch`) with 2:3 vertical posters and hover-expand previews. | Build responsive horizontal swimlanes with poster cards and skeleton loaders. |
| **Playback Flow** | 3-step scroll-and-click to reach an inline `<video>` tag. | 1-click launch into a custom theater player with keyboard shortcuts (`Space`, `F`, `M`, `←/→`), auto-hide HUD, and resume progress. | Build a custom React/HLS video player component with localStorage/DB watch progress. |
| **Empty States** | Displays *"No titles available"* while still showing an unrelated movie. | Hides empty rows completely or replaces them with a `"Coming Soon — Notify Me"` waitlist card. | Hide empty language tabs until populated, or show a clean `"Notify Me"` state without unrelated cards. |
