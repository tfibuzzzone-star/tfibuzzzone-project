# TBZ goal: the owner's brief

**This is the project goal.** Every agent and AI working on TBZ follows this brief. It was given by the owner on 6 December 2026 and is stored here word for word. Each aspect is tracked as a task on [docs/TASKS.md](TASKS.md) (section "World-best brief"), and progress against each target is recorded with evidence in [docs/evidence/](evidence/).

Related: [platform/docs/WORLD-BEST.md](../platform/docs/WORLD-BEST.md) (earlier 10× brief and research), [PLATFORM-HANDOVER.md](../PLATFORM-HANDOVER.md) ("The owner's goal").

---

# Agent Prompt: Elevate TBZ Cinema to World-Best (2× across all aspects)

You are building the world’s best cinema booking experience for TBZ (TFIBuzzZone), focused on Telugu cinema with global standards. Study principles only from the leaders below — never copy layouts, artwork, logos, or text.

**Current baseline (staging.tfibuzzzone.com):** Dark theme, featured film hero, explore films, theatre search/listings, showtime picker, 2D seat grid with selection/hold/reset, basic simulated seat view, demo checkout. Core path works. Elevate every aspect 2× against the targets below.

## Design brief principles (adopt + exceed for cinema)

1. **Visual design & polish (Apple TV/HIG)**  
   Content-first, generous space, large artwork, restrained colour, depth via light/blur. Cinematic dark theme in TFIBuzzZone black + gold. Every film has hero artwork, trailer, and mood colour from its poster.  
   **Target:** 9/10 first-time testers rate “premium” or better.

2. **UX flow (Airbnb, Uber)**  
   One primary action per screen, progressive disclosure, always-visible next step. Home → film → show → seat → review in ≤4 taps. Sticky bar always shows seats, total, Continue.  
   **Target:** median time to hold two seats for a named Telugu film <40 s; 9/10 complete unaided.

3. **Speed (Google Search, WhatsApp low-end Android)**  
   Instant perceived response, skeletons, small payloads, 3G/4G ready. Seat map interactive ≤1.5 s on mid-range Android over 4G; prefetch next screen.  
   **Target:** p75 LCP ≤2.0 s, INP ≤150 ms, CLS ≤0.05; seat-hold API p95 ≤300 ms.

4. **Reliability at scale (Netflix, Amazon, Stripe)**  
   Redundancy, graceful degradation, idempotent writes, observability. First-day-first-show rush with zero double bookings.  
   **Target:** 99.95% availability; zero double bookings across 10k concurrent holds on one show.

5. **Fair access under demand (Ticketmaster Smart Queue, Queue-it)**  
   Virtual waiting room with honest position/wait time, fair random start, bot protection.  
   **Target:** no overload at 20× traffic; position accuracy within 10%.

6. **Personalization (Netflix, Spotify)**  
   Behaviour-based recommendations, personalized artwork/rows. “Best seats for me” learns preferred distance/side/aisle; home rows by language, star, cinema.  
   **Target:** recommended seat accepted unchanged in 60% after three bookings.

7. **Search & discovery (Google, Airbnb)**  
   Forgiving search, filter chips, map view. One box understands “Telugu IMAX after 6 pm near Kadapa”, Telugu script, spelling variants.  
   **Target:** 95% of test queries return intended film/cinema in top 3.

8. **Checkout (Apple Pay, Stripe Checkout, UPI)**  
   One-tap payment, clear total from first seat tap, honest states (pending/success/failure).  
   **Target:** displayed total = charged total in 100% of tests (payment phase).

9. **Trust & privacy (Apple, Stripe)**  
   Minimal data, clear permissions, transparent policies. Guest booking without account; plain-language refund rules before paying; no dark patterns.  
   **Target:** no pre-ticked extras; privacy summary readable <1 min.

10. **Accessibility (Apple, Microsoft, GOV.UK)**  
    Accessible by default, large touch targets, screen-reader labels, plain language. Seat map fully usable with VoiceOver/TalkBack + keyboard; accessible seats verified.  
    **Target:** WCAG 2.2 AA; seats ≥44×44 px or zoomable; 100% screen-reader task completion.

11. **Real-time updates (Uber, Swiggy)**  
    Live state with honest progress. Seats change live as others hold them; “filling fast” from real data.  
    **Target:** seat state updates ≤1 s across devices.

12. **Immersive experience (Google Maps Immersive View, SeatGeek)**  
    Realistic 3D preview before committing. 3D view from every seat with trailer on screen, look-around, compare seats; verified accuracy badge once hall scan exists.  
    **Target:** view renders ≤1 s on mid-range phones; with scans, screen size/angle within 5% of reference photos.

13. **Support & recovery (Amazon, Zappos)**  
    Self-service fixes, clear status timeline. Every failure offers next step; booking always recoverable from device.  
    **Target:** every error state offers a recovery action.

14. **Social (Letterboxd, WhatsApp)**  
    Lightweight social graph, easy sharing. Invite friends to a show; each picks and later pays for own seat; share to WhatsApp.  
    **Target:** group of four holds adjacent seats via invite <2 min.

15. **Content & commerce (Fandango + Rotten Tomatoes, YouTube)**  
    Reviews and trailers beside purchase. TFIBuzzZone review, rating, box office, trailer on every film page; verified-viewer ratings.  
    **Target:** every film page shows trailer + review when available.

16. **Localization (Google, WhatsApp)**  
    Full native-language experience. Telugu + English everywhere, Telugu typography tuned, dates/prices localized.  
    **Target:** 100% UI strings translated; reviewed by Telugu reader.

17. **Offline & weak network (Google Maps, WhatsApp)**  
    Core tasks work offline. Ticket + directions offline; bookings retry safely.  
    **Target:** ticket opens in airplane mode.

18. **Loyalty & delight (Duolingo, Starbucks Rewards)**  
    Streaks, milestones, delightful micro-moments. Movie diary, badges for first-day shows, celebratory confirmation. Opt-in only; never blocks booking.

19. **Onboarding (Duolingo)**  
    Value before sign-up. Browse and hold seats without account.  
    **Target:** no account wall before seat map.

20. **Operations (Stripe Dashboard)**  
    Clear admin tools + audit trails. Cinema console for layouts, shows, holds, checks with full audit history.  
    **Target:** every inventory change has actor + timestamp.

## Implementation instructions

- Prioritize the booking path (home → film → show → seat → review) first for speed, clarity, and stickiness.
- Make seat map the hero interaction: live updates, large targets, accessibility, progressive 3D view.
- Use cinematic black/gold, mood colours from posters, large artwork, generous spacing, subtle depth.
- Prefetch, skeleton loaders, optimistic UI, idempotent holds.
- Support guest flow end-to-end.
- Instrument everything for the measurable targets; include evidence capture (device, network, date, runs).
- Telugu-first where relevant (typography, search, filters) while remaining excellent in English.
- Build for mid-range Android on 4G as the primary constraint; progressive enhancement for high-end.
- Every screen must have one clear primary action and an always-visible next step or status.

Deliver incremental, measurable improvements. After each major change, note how it advances specific targets. Do not introduce dark patterns or unnecessary friction. Aim for the experience where a first-time user feels the app is premium, fast, and fair on the first try.
