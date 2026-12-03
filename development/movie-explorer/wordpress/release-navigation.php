<?php

defined('ABSPATH') || exit;

function tfbz_explorer_release_date(string $value, DateTimeZone $zone): ?DateTimeImmutable {
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value, $zone);
    return $date && $date->format('Y-m-d') === $value ? $date : null;
}

function tfbz_explorer_release_mapping(string $pattern): array {
    // Read the editorial slug map already used by the interactive release lists.
    if (!preg_match('/\bvar\s+SLUGS\s*=\s*(\{[^{}]*\});/', $pattern, $match)) return [];
    return json_decode($match[1], true) ?? [];
}

function tfbz_explorer_release_slugs(string $content, string $row, bool $upcoming, DateTimeImmutable $today, array $mapping = []): array {
    if ($content === '' || !class_exists('DOMDocument')) return [];

    $document = new DOMDocument();
    if (!$document->loadHTML('<meta charset="UTF-8">' . $content, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING)) return [];
    $xpath = new DOMXPath($document);
    $cards = $xpath->query('//*[contains(concat(" ", normalize-space(@class), " "), " dh-row ") and @aria-label="' . $row . '"]/*');
    $movies = [];
    foreach ($cards as $card) {
        $value = $card->getAttribute($upcoming ? 'data-release' : 'data-watch-date');
        $date = $value === '' ? null : tfbz_explorer_release_date($value, $today->getTimezone());
        if ($value !== '' && !$date) continue;

        if ($upcoming) {
            if ($date && $date < $today) continue;
        } else {
            $days = filter_var($card->getAttribute('data-watch-days'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            if (!$date || !$days || $date > $today || $date->diff($today)->days > $days) continue;
        }

        $href = $xpath->evaluate('string((.//a[starts-with(@href, "/movies/")])[1]/@href)', $card);
        if (!preg_match('~^/movies/((?:[a-z0-9-]|%[0-9a-f]{2})+)/$~iD', $href, $match)) {
            $title = '';
            foreach ($xpath->query('(.//*[contains(concat(" ", normalize-space(@class), " "), " dh-cap ")])[1]/text()', $card) as $text) {
                $title .= $text->nodeValue;
            }
            $slug = $mapping[strtolower(trim($title))] ?? null;
            if (!is_string($slug) || !preg_match('~^(?:[a-z0-9-]|%[0-9a-f]{2})+$~iD', $slug)) continue;
        } else {
            $slug = $match[1];
        }
        $movies[$slug] = $movies[$slug] ?? $value;
    }
    return $movies;
}

function tfbz_explorer_release_fallback(): string {
    $sections = [
        'in-cinemas' => ['In cinemas', 'Now in Cinemas'],
        'streaming-now' => ['Streaming', 'New on OTT'],
        'coming-soon' => ['Coming soon', 'Coming soon'],
    ];
    $page = get_queried_object();
    if (!$page instanceof WP_Post || $page->post_type !== 'page' || !isset($sections[$page->post_name])) return '';

    $slug = $page->post_name;
    $upcoming = $slug === 'coming-soon';
    $today = current_datetime()->setTime(0, 0);
    $home_id = (int)get_option('page_on_front');
    $home = $home_id > 0 ? get_post($home_id) : null;
    $source = $home && $home->post_type === 'page' && $home->post_status === 'publish' && $home->post_password === '' ? $home->post_content : '';
    $pattern = get_post(5189);
    $mapping = $pattern && $pattern->post_type === 'wp_block' && $pattern->post_status === 'publish'
        ? tfbz_explorer_release_mapping($pattern->post_content) : [];
    $films = tfbz_explorer_release_slugs($source, $sections[$slug][1], $upcoming, $today, $mapping);

    $posts = $films ? get_posts([
        'post_type' => 'tfbz_movie',
        'post_status' => 'publish',
        'has_password' => false,
        'post_name__in' => array_keys($films),
        'posts_per_page' => -1,
        'update_post_meta_cache' => false,
        'update_post_term_cache' => false,
    ]) : [];
    $by_slug = [];
    foreach ($posts as $post) $by_slug[$post->post_name][] = $post;

    $links = '';
    foreach ($films as $film_slug => $date) {
        if (count($by_slug[$film_slug] ?? []) !== 1) continue;
        $post = $by_slug[$film_slug][0];
        $permalink = get_permalink($post);
        if (!$permalink) continue;
        if ($slug === 'streaming-now') $permalink .= '#cd-watch';

        $links .= '<li>' . tfbz_explorer_link(get_the_title($post), $permalink);
        if ($date !== '') {
            $display = tfbz_explorer_release_date($date, $today->getTimezone())->format('j M Y');
            $links .= '<time datetime="' . esc_attr($date) . '">' . esc_html($display) . '</time>';
        } else {
            $links .= '<span>Date to be confirmed</span>';
        }
        $links .= '</li>';
    }

    $navigation = '<nav aria-label="Release sections">';
    foreach ($sections as $route => [$label]) {
        $navigation .= tfbz_explorer_link($label, home_url('/' . $route . '/'), $route === $slug);
    }
    $navigation .= '</nav>';
    $content = $links !== '' ? '<ul class="tfbz-release-links">' . $links . '</ul>' : '';
    return '<section class="tfbz-release-fallback" aria-label="' . esc_attr($sections[$slug][0]) . ' film links">'
        . $navigation . $content . '<p>' . tfbz_explorer_link('Browse all movies', tfbz_explorer_url()) . '</p></section>';
}
