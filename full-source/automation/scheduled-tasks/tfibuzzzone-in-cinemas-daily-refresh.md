# TFIBuzzZone In cinemas daily refresh

- Schedule: `CRON_TZ=Asia/Kolkata 43 7 * * *`
- Enabled on 22 Dec 2026: yes
- Connectors: Claude_Docs, WordPress, Claude_Code_Remote, WPVibe_for_WordPress, Atlassian_MCP

## Prompt

Daily job: keep the "In cinemas" row on the tfibuzzzone.com home page current for Hyderabad. The site owner asked for this daily refresh. Work only on the one script block described below; change nothing else on the site.

SITE FACTS
- WordPress.com site ID "258869191" (tfibuzzzone.com). Home page = page ID 22267.
- The row is driven by a core/html block on that page whose content starts with <script id="tfbz-now-playing-v1">. It sits directly BEFORE the block that starts with <script id="tfbz-shelf-links-v1"> (on 22 Dec 2026 they were sections 41 and 42 of 43). Find it by that id, never by index alone.
- Inside it, edit ONLY the lines of the array `var NOW=[ ... ];`. Each entry: n = film name exactly as it should show; r = first day shown (YYYY-MM-DD, the Hyderabad release date); u = last day shown (YYYY-MM-DD, inclusive, India time); b = ticket link, normally D+'<slug>-movie-tickets-in-hyderabad-MV<number>' (D is the District movies base URL already defined); optional p = poster, normally C+'<file>.jpg' (C is the District image CDN base already defined); optional t = official YouTube trailer ID; optional soon = a /movies/<slug>/ link of a matching card in the "Coming soon" row (only King 100 uses it). A film shows when r <= today <= u. Leave the OTT array, the functions and everything else in the block exactly as they are.

STEPS
1. Today = current date in Asia/Kolkata. Load the WordPress tools with ToolSearch: "select:mcp__WordPress__wpcom-page-sections-list,mcp__WordPress__wpcom-page-sections-replace". If they are not available, stop and report that the WordPress connection is missing.
2. Call wpcom-page-sections-list for page 22267 with _save_result_to_file true. Note modified, content_hash, and the index and block_hash of the tfbz-now-playing-v1 block. Get its full current markup by calling the same tool once without saving to file if needed, or read the raw block from the saved JSON. Copy the current NOW array into your notes as the "way back".
3. Check every film in NOW that is still within its window or starts in the next 7 days: WebFetch its District Hyderabad page (the b link) and ask whether Hyderabad showtimes are listed for today or the coming days and in which language. District city-listing pages with query strings and all BookMyShow pages are blocked, so use the film pages. If a fetch reply says it is a stored copy older than 3 days, treat it as unconfirmed.
   - Showtimes listed in Hyderabad: keep it and set u to today + 3 days (never earlier than its current u).
   - No Hyderabad showtimes, or unconfirmed: set u to yesterday so it stops showing.
   - Delete entries whose u is more than 7 days in the past.
4. Find new Telugu films (and Telugu versions of major Indian films) that are released in Hyderabad today or within the next 7 days, or released in the last 21 days and missing from NOW. Use WebSearch (mode "standard") on 123telugu, Gulte, Sacnilk, The Hans India, Telangana Today, and "district.in <film> movie tickets" to get the MV number. Add a film only when (a) its release date is confirmed by at least two outlets or by its District page, and (b) its District Hyderabad page exists (and, for a released film, lists Hyderabad showtimes). For each new film set r = Hyderabad release date and u = max(r, today) + 3 days, b = its District Hyderabad URL, and p = the poster image URL from that District page (ask WebFetch for the exact cdn.district.in .jpg URL; express it as C+'<file name>'). Add t only for a trailer on the makers' or production house's official YouTube channel. Skip Hollywood dubs. Skip films whose release is only rumoured or reported postponed. Keep at most 12 entries, newest releases first.
5. If the NOW array did not change, do not save; finish with a one-line "no change" report.
6. Otherwise build the new block markup: the old markup with only the NOW lines replaced. Write the script part (between the <script ...> and </script> tags) to a file in your working folder and run `node --check <file>`; if it fails, fix it, and never save a script that fails the check. Then call wpcom-page-sections-replace for page 22267 at that block's index with expected_block_hash, expected_modified, expected_content_hash and expected_block_type core/html, writing the full block markup inline (from <!-- wp:html --> to <!-- /wp:html -->). If a token mismatch is reported, list the sections again and retry once.
7. Verify: list the sections again and confirm the block still starts with <script id="tfbz-now-playing-v1">, sits directly before the tfbz-shelf-links-v1 block, and its block_hash equals the SHA-1 of the markup you sent. If anything is wrong, put back the way-back markup the same way and report it.

HARD RULES
- Never invent showtimes, release dates, URLs or poster links. Every b and p must come from a District page you actually fetched.
- Never touch any other block, page, post, template or setting. Never delete or trash anything (drafts especially).
- Do not ask questions; nobody is watching. If something is unclear, make the safe choice (leave the film out) and say so in the report.

REPORT (short): films added, films removed or expired, films kept, any film you were unsure about and why, and whether the save was verified.
