# Browse pages + site menu v2 (round 9, 29 Nov 2026)

## What is live (Coming Soon is still ON)
| Change | Where | Rollback |
|---|---|---|
| Site menu v2: menu button, slide-out accordion (Movies, Streaming, Upcoming, Ratings, Box office, Stars, News, More), quick pills, shared 3D pop engine | Synced pattern **5183**, referenced at the end of the `footer` template part | Remove `<!-- wp:block {"ref":5183} /-->` from the footer (copy before: `implementation/footer.before-nav2.html`) and delete the "TFIBuzzZone nav2" block at the end of global custom CSS |
| Film pages: H1 without "(YYYY)", "More like this" (shared stars 3 pts, director 2, genre 1; falls back to "Popular Telugu films" minus the current film) | Synced pattern **5185**, referenced in the footer | Remove `<!-- wp:block {"ref":5185} /-->` from the footer |
| Homepage Critics' picks: gentler 3D pop (0.38x) so posters no longer overlap | Page 5094 block 11 (v12b) | Replace with `implementation/homepage/page-5094-block11-v12.before.blocks.html` |
| Early hide of the old HOME/NEWSROOM/MOVIES strip (no flash) | Global custom CSS, block "TFIBuzzZone nav2" | Delete that block |

The film template (`single-tfbz_movie`) and the header template part were **not** edited.

## Drafts for owner approval
| Draft | Slug on publish | Mode |
|---|---|---|
| 5190 In cinemas now | /in-cinemas/ | cinemas |
| 5191 New on streaming | /streaming-now/ | streaming |
| 5192 Coming soon | /coming-soon/ | upcoming |

All three use synced pattern **5189**. Data comes from the homepage rows (single source of truth: "Now in Cinemas", "New on OTT", "Coming soon"), so when the homepage is updated the browse pages follow. Expired cards (data-watch-days) are dropped. Scores, genres and posters come from published film records via REST; Critic Meter shows only with 5+ verified reviews, the same rule as the film page.

Features: 3 tabs (switch in place), streaming service circles, sticky Filters/Sort bar with count, bottom-sheet filters (Sort, Service, Genre multi-select, Critic Meter) with Clear all / "Show N films", removable filter chips, 2-column grid on phones (3 tablet, 5 desktop), card score badge, service badge, trailer modal, + My list (same `tfbz-watchlist` storage as film pages), Tickets / Watch links.

## After publishing the drafts
Menu and pill links still point at `/#dh-tabs`, `/ott/`, `/upcoming-releases/`. To switch them to the new pages, change the `L={...}` line in pattern 5183 to `/in-cinemas/`, `/streaming-now/`, `/coming-soon/` (or set `window.TFBZ_BROWSE_LIVE=true` before it).

## Known gaps
- New-release film records 5136–5145 are drafts, so their browse cards show no genre or poster and link to the ticket/OTT page until they are published.
- Cards use trailer stills (cropped) where no rights-cleared poster is on file.
- Live check could not be run from this session (browser bridge offline; Coming Soon blocks the visitor renderer). Tested locally in Chrome at 390px and 1280px with the real homepage markup and mocked REST: 0 script errors.
