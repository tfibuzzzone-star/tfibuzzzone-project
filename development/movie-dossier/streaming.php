<?php

if (!defined('ABSPATH')) {
    exit;
}

function tfbz_streaming_catalog(): array {
    return require __DIR__ . '/streaming-catalog.php';
}

function tfbz_streaming_services(): array {
    return [
        'aha' => ['aha', 'www.aha.video', '~^/movie/[a-z0-9-]+/?$~D'],
        'netflix' => ['Netflix', 'www.netflix.com', '~^/(?:in/)?title/[0-9]+/?$~D'],
        'prime-video' => ['Prime Video', 'www.primevideo.com', '~^/detail/[A-Z0-9]{10,32}/?$~D'],
        'zee5' => ['ZEE5', 'www.zee5.com', '~^/movies/details/[a-z0-9-]+/0-0-[a-z0-9]+/?$~D'],
    ];
}

function tfbz_streaming_official_url(string $provider, string $url): bool {
    foreach (tfbz_streaming_services() as [$name, $host, $path_pattern]) {
        if ($name !== $provider) continue;
        $parts = wp_parse_url($url);
        return is_array($parts) && ($parts['scheme'] ?? '') === 'https'
            && !array_intersect_key($parts, array_flip(['user', 'pass', 'port', 'query', 'fragment']))
            && ($parts['host'] ?? '') === $host
            && preg_match($path_pattern, $parts['path'] ?? '') === 1;
    }
    return false;
}

function tfbz_streaming_public_movie(int $id, string $slug): ?WP_Post {
    $post = $id > 0 ? get_post($id) : null;
    if (!$post || $post->post_type !== 'tfbz_movie' || $post->post_status !== 'publish'
        || $post->post_password !== '' || $post->post_name !== $slug) {
        return null;
    }

    return $post;
}

function tfbz_streaming_provider_links(array $providers): string {
    $links = '';
    foreach ($providers as [$provider, $url, $details, $checked]) {
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $checked);
        if (!$date || $date->format('Y-m-d') !== $checked || !tfbz_streaming_official_url($provider, $url)) {
            continue;
        }

        $links .= '<li><a href="' . esc_url($url) . '">' . esc_html($provider) . '</a>';
        if ($details !== '') {
            $links .= ' <span>(' . esc_html($details) . ')</span>';
        }
        $links .= ' <small>Link checked <time datetime="' . esc_attr($checked) . '">'
            . esc_html($date->format('j M Y')) . '</time></small></li>';
    }

    return $links !== '' ? '<ul class="tfbz-streaming-providers">' . $links . '</ul>' : '';
}

function tfbz_dossier_streaming(int $id): string {
    $listing = tfbz_streaming_catalog()[$id] ?? null;
    $providers = $listing && tfbz_streaming_public_movie($id, $listing['slug'])
        ? tfbz_streaming_provider_links($listing['providers']) : '';
    $note = $providers === ''
        ? '<p class="cd-note">No verified streaming link is listed for this film.</p>'
        : '<p class="cd-note">Availability may vary by country and account.</p>';

    $history = tfbz_dossier_meta($id, 'tfbz_ott_status');
    if ($history !== '' && $history !== 'Not yet independently verified') {
        $note .= '<details class="cd-watch-history"><summary>Previous streaming notes</summary><p>' . esc_html($history) . '</p></details>';
    }

    return $providers . $note . '<p><a href="' . esc_url(home_url('/streaming-now/'))
        . '">Browse verified streaming links</a></p>';
}

function tfbz_streaming_filters(array $request, array $services): array {
    $provider = $request['tfbz_watch_provider'] ?? '';
    $title = $request['tfbz_watch_q'] ?? '';

    return [
        is_string($provider) && isset($services[$provider]) ? $provider : '',
        is_string($title) && strlen($title) <= 480 ? sanitize_text_field(wp_unslash($title)) : '',
    ];
}

function tfbz_streaming_filter_form(array $services, string $selected, string $title): string {
    $url = esc_url(home_url('/streaming-now/'));
    $filter_id = esc_attr(wp_unique_id('tfbz-streaming-filter-'));
    $options = '<option value="">All providers</option>';
    foreach ($services as $key => [$name]) {
        $options .= '<option value="' . esc_attr($key) . '"' . ($key === $selected ? ' selected' : '')
            . '>' . esc_html($name) . '</option>';
    }

    return '<form class="tfbz-streaming-filters" method="get" action="' . $url . '" role="search" aria-label="Streaming titles">'
        . '<div class="tfbz-streaming-field"><label for="' . $filter_id . '-title">Film title</label><input id="' . $filter_id
        . '-title" type="search" name="tfbz_watch_q" value="' . esc_attr($title) . '" maxlength="120"></div>'
        . '<div class="tfbz-streaming-field"><label for="' . $filter_id . '-provider">Provider</label><select id="' . $filter_id
        . '-provider" name="tfbz_watch_provider">' . $options . '</select></div>'
        . '<button type="submit">Find films</button>'
        . (($title !== '' || $selected !== '') ? '<a href="' . $url . '">Clear filters</a>' : '') . '</form>';
}

function tfbz_verified_streaming(): string {
    $services = tfbz_streaming_services();
    [$selected, $search] = tfbz_streaming_filters($_GET, $services);
    $provider = $services[$selected][0] ?? '';
    $movies = [];
    foreach (tfbz_streaming_catalog() as $id => $listing) {
        $post = tfbz_streaming_public_movie($id, $listing['slug']);
        if (!$post) {
            continue;
        }

        $title = get_the_title($post);
        if ($search !== '' && stripos(remove_accents($title), remove_accents($search)) === false) continue;

        $permalink = get_permalink($post);
        $offers = $provider === '' ? $listing['providers'] : array_filter($listing['providers'], static function ($offer) use ($provider) {
            return $offer[0] === $provider;
        });
        $providers = tfbz_streaming_provider_links($offers);
        if ($permalink && $providers !== '') {
            $movies[] = '<li><a href="' . esc_url($permalink) . '">' . esc_html($title)
                . '</a>' . $providers . '</li>';
        }
    }

    $count = count($movies);
    $empty = ($selected !== '' || $search !== '') ? 'No films match these filters.' : 'Verified streaming links will appear here as they are added.';
    $content = $count ? '<p class="tfbz-streaming-count">' . $count . ($count === 1 ? ' film' : ' films') . '</p>'
        . '<ul class="tfbz-streaming-movies">' . implode('', $movies) . '</ul>' : '<p>' . $empty . '</p>';
    return '<section class="tfbz-verified-streaming" aria-label="Verified streaming links">'
        . '<h2>Verified streaming links</h2><p>Availability may vary by country and account.</p>'
        . tfbz_streaming_filter_form($services, $selected, $search) . $content
        . '<p><a href="' . esc_url(home_url('/ott/')) . '">Read OTT coverage</a></p></section>';
}

function tfbz_streaming_register_shortcode(): void {
    add_shortcode('tfbz_verified_streaming', 'tfbz_verified_streaming');
}

add_action('init', 'tfbz_streaming_register_shortcode');
