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
