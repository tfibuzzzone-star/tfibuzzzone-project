# Public movie catalogue audit, 3 December 2026

The live WordPress REST collection exposed 1,698 published movie records with 1,698 unique URLs. The crawler issued an anonymous GET to every movie permalink, spanning titles reached from [All movies](https://tfibuzzzone.com/movies/), [Telugu cinema](https://tfibuzzzone.com/movies/?tfbz_language=telugu), [Action](https://tfibuzzzone.com/movies/?tfbz_genre=action), and other archive or filter routes. All 1,698 returned HTTP 200 and had recognizable film markup. Each movie is counted once across those sections.

| Public page signal | Movies |
| --- | ---: |
| Short description | 1,698 |
| Poster image in the hero, excluding generated cards and video thumbnails | 80 |
| Trailer destination in rendered HTML | 173 |
| Cast and crew both detected | 1,095 |
| At least one direct person-profile link | 1,102 |
| At least one portrait image | 688 |
| Linked release year | 1,694 |
| Streaming information as text | 19 |
| Direct streaming provider links in the watch section | 0 |

[Published-movie findings](published-movies.csv) give the result for every title in newest-year order, using the repository snapshot release date to order titles within each year. [Machine-readable totals](summary.json) include the audit window, metadata counts and method. Image markup indicates a source reference. Establish title match, image quality and reuse permission from its source before promotion. A portrait count of one establishes presence for at least one credited entry. All 173 third-party trailer endpoint probes encountered the network proxy's HTTP 403 and yielded no playback evidence.

WordPress had 172 saved trailer URLs and 1,526 blank trailer fields across the catalogue. Poster metadata included 91 YouTube thumbnails, which do not qualify as movie posters. Only 82 published films in the December 1 catalogue snapshot had at least one genre term. Missing genre data can keep an eligible film out of a working filter.

[Portrait candidates](portrait-candidates.json) document eight exact person profiles, licensed files, attribution and crop terms. These links identify source files for the Source Register review. The candidate does not include image copies. The [trailers change set](../../../changesets/movie-experience-trailers.json) and [genres change set](../../../changesets/movie-experience-2026-genres.json) pair each proposed film-record update with its current value and source.

To refresh the audit, run `python3 site/audit-movie-pages.py /tmp/tfbz-movie-pages.json`. Add `--probe-trailers` if the execution environment can reach provider probe endpoints. Use a visual browser for actual playback and keyboard checks.

[Navigation checks](navigation.json) record 54 separate route requests, the current URL for movie-directory pagination, exact language counts, four films without year terms and how the release sections use JavaScript to load homepage cards. The [release-year change set](../../../changesets/movie-experience-release-years.json) proposes filter memberships for those four titles.

[Studio-sourced credit proposals](../../../changesets/movie-experience-credits.json) preserve current structured values and propose 43 proposed credit assignments for Mana Shankara Vara Prasad Garu, Dacoit: A Love Story, Mehbooba and Keedaa Cola. The evidence distinguishes published people IDs from profiles proposed for creation. Recheck names and aliases before assigning new IDs.

[Local candidate replay](candidate-replay.json) records the 1,698-title render verification. The fixture has 538 titles with both structured credit sections. It includes the Keedaa Cola credit proposal and preserves existing editorial credit paragraphs. The active live credit and artwork coverage require parity checks on staging.

### Full-catalogue completion check

The snapshot contains 8,781 rendered credit entries across 1,272 titles. Of those entries, 1,036 have both a direct person link and portrait markup. Thirteen titles have both for every detected credit entry. Zero of all 1,698 titles meet the combined markup check for synopsis, hero art, trailer, cast, crew, linked year and fully linked and pictured visible credit entries. The CSV identifies which fields are missing. The strict audit flag checks markup. Independently verify asset identity, reuse permissions, rendering and playback.

Ten priority films have [poster-source evidence](priority-poster-sources.json). The records checked contain no file-level written reuse permission for those candidates.

[Performance results](candidate-performance.json) record the local mobile and desktop medians and the five-profile SQL comparison. The updated replay checks the new streaming listings, a keyboard-accessible My list toggle, and filtered pagination while preserving legacy film notes.

[Artwork rendering results](candidate-artwork.json) record responsive source selection, circular portraits, attribution and revocation using synthetic media. Actual artwork permissions and regional playback remain release tests.

[Storefront evidence](streaming-storefront-evidence.json) records official title-page locale and canonical path for 36 checks on nine films. A selected storefront only shows listings with that recorded storefront.

[Audio evidence](streaming-audio-evidence.json) adds 10 films and records audio tracks for 62 of the candidate’s 72 provider listings across 54 films. Track filters match a provider’s exact edition and storefront. A listing confirms a provider page and its stated audio tracks. Current subscription eligibility and regional playback still require verification.

[Studio trailer tests](studio-trailer-tests.json) document the exact RRR player error, the Mana Shankara Vara Prasad Garu player at 0:00, and the exact saved studio URLs for Hanu-Man and Kalki 2898 AD. The candidate keeps the RRR direct official trailer link and leaves its unreliable inline player out.

[Studio trailer parity](studio-trailer-parity.json) verifies seven studio uploads that match the exact saved live film URLs. It also records two alternate official producer uploads and preserves the saved Pushpa distributor links. The local replay renders 45 official trailer destinations, including the direct RRR link. Publisher identity and trailer control rendering are verified independently of playback.
