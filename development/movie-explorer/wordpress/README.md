# WordPress Movie Explorer

This companion plugin adds server-rendered discovery links and pagination to the current catalogue. The catalogue keeps its native cards, search form, query filters, title search, year counts, and the shared trailer and watchlist controls.

## Staging integration

1. Install `movie-explorer.php`, `release-navigation.php` and `explorer.css` in a WordPress plugin directory and activate TFIBuzzZone Movie Explorer on staging.
2. In Movies page 135, replace the existing `tfbz_movie_catalog` and `tfbz_movie_years` shortcode blocks with one Shortcode block containing `[tfbz_movie_explorer]`. Keep the wrapper with the `tfbz-directory` class, the page heading, and the shared scripts. The new breadcrumb and language controls cover the existing All films and Telugu cinema shortcuts.
3. For the film archive and the year, language, genre, actor and director templates, place `[tfbz_movie_explorer_navigation]` in a Shortcode block instead of the static movie discovery links. Keep the existing Query Loop and WordPress taxonomy pagination. Archive shortcuts carry the current term into the directory when readers combine filters.
4. Check `/movies/`, an actor archive, `/film-year/2026/` and `/movies/?tfbz_year=2026&tfbz_page=4`. Confirm that combining filters starts on page one, that the same filters carry across result pages, and that the skip link moves keyboard focus to film results.
5. Add `[tfbz_release_fallback]` below the existing `tfbz-browse` block on In Cinemas, Streaming Now and Coming Soon. Leave the interactive widget and its ticket and streaming controls available. The fallback reads the published homepage release rows and the site’s existing editor-supplied slug mapping from synced pattern 5189. It shows only linked public film records with valid dates or an explicitly undated upcoming entry. Test with JavaScript disabled, with the homepage and film-detail requests failing separately, and with the widget fully loaded.

`/movies/` is the destination for combined discovery filters. Individual profiles and taxonomy archives retain their existing URLs and WordPress canonical settings. The genre and year controls read published taxonomy terms. The catalogue shortcode supplies the result count and serves 30 films per page. If the catalogue changes its result-summary markup, the plugin leaves the existing catalogue and pager available until the adapter is updated.

## Tests

Run the PHP contract checks and the JavaScript-disabled Chromium checks using PHP 7.4 or later, Node, and Playwright. Set `PHP_BIN` to select a custom PHP binary and `CHROMIUM` to select a system Chromium binary when needed.

```sh
php -l movie-explorer.php
php test.php
node test-browser.cjs
```

The Chromium fixture checks 320, 375, 768, 1024, and 1440 px, minimum target size, visible keyboard focus, working skip links, and filter URLs. The PHP fixture checks compatibility with the existing shortcode output and covers page bounds, encoded search terms, empty pages and archive links. Staging checks cover the complete WordPress page and shared theme scripts.
