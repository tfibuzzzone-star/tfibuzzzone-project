<?php
/**
 * Plugin Name: TFIBuzzZone Movie Explorer
 * Description: Server-rendered discovery and navigation for the existing movie catalogue.
 * Version: 1.1.0
 * Requires PHP: 7.4
 */

defined('ABSPATH') || exit;

require_once __DIR__ . '/release-navigation.php';

const TFBZ_EXPLORER_PAGE_SIZE = 30;

function tfbz_explorer_taxonomies(): array {
    return [
        'tfbz_year' => 'tfbz_film_year',
        'tfbz_language' => 'tfbz_film_language',
        'tfbz_genre' => 'tfbz_film_genre',
        'tfbz_actor' => 'tfbz_film_actor',
        'tfbz_director' => 'tfbz_film_director',
    ];
}

function tfbz_explorer_filters(array $request): array {
    $filters = [];
    foreach (array_merge(['tfbz_q'], array_keys(tfbz_explorer_taxonomies()), ['tfbz_release']) as $key) {
        if (!isset($request[$key]) || !is_string($request[$key])) {
            continue;
        }
        $value = sanitize_text_field(wp_unslash($request[$key]));
        if ($key !== 'tfbz_q') {
            $value = sanitize_title($value);
        }
        if ($value !== '' && strlen($value) <= 480) {
            $filters[$key] = $value;
        }
    }
    return $filters;
}

function tfbz_explorer_url(array $filters = [], int $page = 1): string {
    if ($page > 1) {
        $filters['tfbz_page'] = $page;
    }
    $url = home_url('/movies/');
    return $filters ? $url . '?' . http_build_query($filters, '', '&', PHP_QUERY_RFC3986) : $url;
}

function tfbz_explorer_label(string $key, string $value): string {
    $taxonomy = tfbz_explorer_taxonomies()[$key] ?? '';
    if ($taxonomy !== '') {
        $term = get_term_by('slug', $value, $taxonomy);
        return $term instanceof WP_Term ? $term->name : $value;
    }
    return $key === 'tfbz_release' ? ucfirst($value) : 'Search “' . $value . '”';
}

function tfbz_explorer_link(string $label, string $url, bool $current = false): string {
    return '<a href="' . esc_url($url) . '"' . ($current ? ' aria-current="true"' : '') . '>' . esc_html($label) . '</a>';
}

function tfbz_explorer_facets(string $key, array $filters): array {
    $genres = ['action', 'comedy', 'drama', 'horror', 'romance', 'thriller'];
    $args = [
        'taxonomy' => tfbz_explorer_taxonomies()[$key],
        'hide_empty' => true,
        'orderby' => 'name',
    ];
    if ($key === 'tfbz_year') {
        $args['order'] = 'DESC';
        $args['number'] = 6;
    } else {
        $args['slug'] = $genres;
    }
    $terms = get_terms($args);
    $labels = [];
    if (!is_wp_error($terms)) {
        foreach ($terms as $term) {
            $labels[$term->slug] = $term->name;
        }
    }
    $selected = $filters[$key] ?? '';
    if ($selected !== '' && !isset($labels[$selected])) {
        $labels[$selected] = tfbz_explorer_label($key, $selected);
    }
    return $labels;
}

function tfbz_explorer_group(string $label, string $all, string $key, array $options, array $filters, string $extra = ''): string {
    $selected = $filters[$key] ?? '';
    unset($filters[$key]);
    $links = tfbz_explorer_link($all, tfbz_explorer_url($filters), $selected === '');
    foreach ($options as $slug => $title) {
        $links .= tfbz_explorer_link($title, tfbz_explorer_url($filters + [$key => (string) $slug]), (string) $slug === $selected);
    }
    return '<nav class="tfbz-explorer-facets" aria-label="' . esc_attr($label) . '"><span class="tfbz-explorer-label">' . esc_html($label) . '</span>' . $links . $extra . '</nav>';
}

function tfbz_explorer_navigation(array $filters, bool $archive = false, bool $showYears = true): string {
    $language = $filters['tfbz_language'] ?? '';
    $languages = ['telugu' => 'Telugu'];
    if ($language !== '' && $language !== 'telugu') {
        $languages[$language] = tfbz_explorer_label('tfbz_language', $language);
    }
    $labels = [];
    foreach ($filters as $key => $value) {
        $labels[] = tfbz_explorer_label($key, $value);
    }
    $context = $labels === []
        ? '<span aria-current="page">All movies</span>'
        : tfbz_explorer_link('All movies', tfbz_explorer_url()) . '<span aria-hidden="true">›</span><span aria-current="page">' . esc_html(implode(' · ', $labels)) . '</span>';
    $nav = '<div class="tfbz-explorer-navigation"><nav class="tfbz-explorer-path" aria-label="Breadcrumb">' .
        tfbz_explorer_link('Home', home_url('/')) . '<span aria-hidden="true">›</span>' . $context . '</nav>';
    if (!$archive) {
        $nav .= '<a class="tfbz-explorer-skip" href="#tfbz-explorer-results">Skip to film results</a>';
    }
    $nav .= tfbz_explorer_group('Language', 'All languages', 'tfbz_language', $languages, $filters);
    $nav .= tfbz_explorer_group('Genre', 'All genres', 'tfbz_genre', tfbz_explorer_facets('tfbz_genre', $filters), $filters);
    $yearsUrl = ($archive ? tfbz_explorer_url($filters) : '') . '#tfbz-explorer-years';
    $moreYears = $showYears ? tfbz_explorer_link('More years', $yearsUrl) : '';
    return $nav . tfbz_explorer_group('Release year', 'All years', 'tfbz_year', tfbz_explorer_facets('tfbz_year', $filters), $filters, $moreYears) . '</div>';
}

function tfbz_explorer_pagination(array $filters, int $current, int $last): string {
    if ($current < 1 || $current > $last || $last < 2) {
        return '';
    }
    $pages = array_unique(array_merge([1], range(max(1, $current - 2), min($last, $current + 2)), [$last]));
    $previous = 0;
    $html = '<nav class="tfbz-explorer-pager" aria-label="Film results pages">';
    if ($current > 1) {
        $html .= tfbz_explorer_link('Previous', tfbz_explorer_url($filters, $current - 1));
    }
    foreach ($pages as $page) {
        if ($page - $previous > 1) {
            $html .= '<span aria-hidden="true">…</span>';
        }
        $html .= '<a aria-label="Page ' . $page . '" href="' . esc_url(tfbz_explorer_url($filters, $page)) . '"' .
            ($page === $current ? ' aria-current="page"' : '') . '>' . $page . '</a>';
        $previous = $page;
    }
    if ($current < $last) {
        $html .= tfbz_explorer_link('Next', tfbz_explorer_url($filters, $current + 1));
    }
    return $html . '</nav>';
}

function tfbz_explorer_enhance_catalogue(string $catalogue, array $filters, int $page): string {
    // The existing shortcode owns the result totals. Leave unrecognised markup usable.
    if (!preg_match('/<p class="tfbz-cat-summary">([0-9][0-9,]*) film\(s\) found<\/p>/', $catalogue, $summary, PREG_OFFSET_CAPTURE)) {
        return '<div id="tfbz-explorer-results" tabindex="-1">' . $catalogue . '</div>';
    }
    [$markup, $offset] = $summary[0];
    $total = (int) str_replace(',', '', $summary[1][0]);
    $result = '<p class="tfbz-cat-summary" id="tfbz-explorer-results" tabindex="-1">' . esc_html($summary[1][0]) . ($total === 1 ? ' film found' : ' films found') . '</p>';
    $last = (int) ceil($total / TFBZ_EXPLORER_PAGE_SIZE);
    if ($page > 1 && $page > $last) {
        $result .= '<p>' . tfbz_explorer_link('Back to the first page of these results', tfbz_explorer_url($filters)) . '</p>';
    }
    $catalogue = substr_replace($catalogue, $result, $offset, strlen($markup));
    $pager = tfbz_explorer_pagination($filters, $page, $last);
    if ($pager === '') {
        return $catalogue;
    }
    // A distinct class keeps the old footer paginator from using its 25-card page size.
    $updated = preg_replace_callback('/<nav class="tfbz-cat-pager"[^>]*>.*?<\/nav>/s', static function () use ($pager) {
        return $pager;
    }, $catalogue, 1);
    return $updated ?? $catalogue;
}

function tfbz_explorer_assets(): void {
    wp_enqueue_style('tfbz-movie-explorer', plugins_url('explorer.css', __FILE__), [], '1.1.0');
}

function tfbz_explorer_enqueue(): void {
    if (is_page(['movies', 'in-cinemas', 'streaming-now', 'coming-soon']) || is_post_type_archive('tfbz_movie') || is_tax(array_values(tfbz_explorer_taxonomies()))) {
        tfbz_explorer_assets();
    }
}

function tfbz_explorer_shortcode(): string {
    if (!shortcode_exists('tfbz_movie_catalog')) {
        return '<p>The movie directory is currently unavailable. ' . tfbz_explorer_link('Return to the homepage', home_url('/')) . '.</p>';
    }
    tfbz_explorer_assets();
    $filters = tfbz_explorer_filters($_GET);
    $rawPage = $_GET['tfbz_page'] ?? '1';
    $page = is_string($rawPage) && preg_match('/^[0-9]+$/D', $rawPage) ? max(1, (int) $rawPage) : 1;
    $catalogue = do_shortcode('[tfbz_movie_catalog per_page="' . TFBZ_EXPLORER_PAGE_SIZE . '"]');
    $years = shortcode_exists('tfbz_movie_years') ? do_shortcode('[tfbz_movie_years]') : '';
    $yearDirectory = $years !== '' ? '<div id="tfbz-explorer-years" tabindex="-1">' . $years . '</div>' : '';
    return '<div class="tfbz-explorer">' . tfbz_explorer_navigation($filters, false, $yearDirectory !== '') .
        tfbz_explorer_enhance_catalogue($catalogue, $filters, $page) . $yearDirectory . '</div>';
}

function tfbz_explorer_archive_shortcode(): string {
    tfbz_explorer_assets();
    $term = get_queried_object();
    $filters = [];
    if ($term instanceof WP_Term) {
        $key = array_search($term->taxonomy, tfbz_explorer_taxonomies(), true);
        if ($key !== false) {
            $filters[$key] = $term->slug;
        }
    }
    return '<div class="tfbz-explorer">' . tfbz_explorer_navigation($filters, true, shortcode_exists('tfbz_movie_years')) . '</div>';
}

function tfbz_explorer_register(): void {
    add_shortcode('tfbz_movie_explorer', 'tfbz_explorer_shortcode');
    add_shortcode('tfbz_movie_explorer_navigation', 'tfbz_explorer_archive_shortcode');
    add_shortcode('tfbz_release_fallback', 'tfbz_explorer_release_fallback');
}

add_action('init', 'tfbz_explorer_register');
add_action('wp_enqueue_scripts', 'tfbz_explorer_enqueue');
