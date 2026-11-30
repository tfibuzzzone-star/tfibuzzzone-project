# Homepage switch (29 Nov 2026, owner-approved in chat)

- Page 5094 ("Home", slug `home-v2`) published and set as the static front page (Settings → Reading → `page_on_front`: 7 → 5094).
- WordPress reported on 30 Nov 2026 that page 7 is a draft and page 5094 remains the configured homepage.
- **Rollback prerequisite:** verify a published fallback and rehearse the switch in staging. Record the tested page ID and revision before using it in production. See the [recovery runbook](../../site/runbook.md).
- Checked live at 375 px:
  - new menu, phone search, tabs (Cinemas / Streaming / Upcoming / My list), Critics' picks
  - 3 scored films, "Reviews soon" on the rest
- Coming Soon stays ON.
