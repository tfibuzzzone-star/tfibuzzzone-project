# Round 8: new releases, star posters and 3D deep-black posters (29 Nov 2026)

Author: Dev-01 (Claude). Author-side work, not independent review. Coming Soon stays ON.

## Owner decisions (in chat)
- Star cards show each star's latest film poster now; licensed portraits can replace them later.
- Posters use a "deep black + depth" style.
- New-release reviews and box office are gathered and saved private for owner approval.
- Scope: cinemas (30 days), OTT (30 days) and upcoming films on the homepage.

## Live changes (owner-approved)
- **Global Custom CSS:** 3D deep-black poster style plus the mobile poster-grid overlap fix (`implementation/global-css/`). A pre-change copy is saved.
- **Homepage 5094, block 9 (v10):** star tiles with the latest released film poster on file. There are 8 stars; Ravi Teja keeps initials because no poster is on file.
- **Homepage 5094, block 10 (v11):** new-release cards link to `/movies/<slug>/` only after that film record is published; until then they keep their BMS or OTT link.
- **Bhogi (1365):** trailer, logline and status filled in.
- **AK 47 (1367):** release date fixed to 30 Oct (was 2 Oct), runtime 149 min, UA16+, trailer, Netflix from 27 Nov.

## Drafts / private (awaiting owner)
- **10 new film records:** draft IDs 5136–5145, with sources in `tfbz_source_url`.
- **22 critic reviews:** private IDs 5148–5169, for Bhogi, ENE Repeat, OM and AK 47.
- **Box office:** nothing saved. Only Sacnilk/trade estimates exist, and Source Register 939 allows citation links only.
- **Approval queue:** page 5119, new section A–D.

## Flag for owner
Source Register 939 marks publisher critic scores "Not cleared: hide until agreed". Some are currently public (RRR, Aakasamlo Oka Tara, Tillu Square, from the earlier owner approval). This needs an owner or legal decision.

## Known gaps
- Official posters: no press-kit permissions on file, so trailer thumbnails are used.
- Cast taxonomy links for new drafts.
- Anumana Pakshi theatrical date.
- 418 cast credits, which conflict between sources.
- Upcoming films (Vrushakarma, Alias Rukmini, January 12 Vidudala, Kaaka, King100) have thin cast data.

## Update 16:00: star tiles v10b
- Owner asked for recent photos with no names or text.
- Web and social-media photos are not used: they are copyrighted, and Register 939 requires written permission.
- Tiles now:
  - show a text-free top crop of the latest poster on file;
  - automatically use the star's own profile photo (featured image on the `tfbz_person` record) when the owner adds a rights-cleared one.
- No star profile has a photo yet (checked via REST).

## Update 16:06: v12 pop-out 3D + circular rows
- Homepage block 11 (`dh-v12`):
  - **Scroll effect:** poster rows behave like a coverflow. The centre poster moves toward the viewer (translateZ up to 75px, scale 1.10) and side posters angle away (rotateY ±32°).
  - **Vertical tilt:** posters tilt with scroll position (rotateX ±12°).
  - **Moving glare** across each poster.
  - **Touch/hover:** the poster tilts toward the finger or cursor and lifts out (translateZ 95px, scale 1.16).
  - **Reduced motion:** the effect is off.
- Browse by year and Telugu stars are now circles with gold rings.
- Collections is unchanged (owner clarified).
- Rollback: remove block 11.
