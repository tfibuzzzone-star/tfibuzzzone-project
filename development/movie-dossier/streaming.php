<?php

if (!defined('ABSPATH')) {
    exit;
}

function tfbz_streaming_catalog(): array {
    // Each direct title page is also the source. A blank region means the source did not establish one.
    return [
        226 => [
            'slug' => 'rrr-2022',
            'providers' => [['ZEE5', 'https://www.zee5.com/movies/details/rrr/0-0-1z5145092', 'Telugu · subscription', '2026-12-03']],
        ],
        247 => [
            'slug' => 'sita-ramam-2022',
            'providers' => [['Prime Video', 'https://www.primevideo.com/detail/0G2G9F9BZAJUW8XZ2RQ5N3MRBS', '', '2026-12-03']],
        ],
        254 => [
            'slug' => 'mahanati-2018',
            'providers' => [['Prime Video', 'https://www.primevideo.com/detail/0OO3IZOUKK5UD2OCTPVXBA4AO0', 'Telugu', '2026-12-03']],
        ],
        1098 => [
            'slug' => 'mana-shankara-vara-prasad-garu-2026',
            'providers' => [
                ['ZEE5', 'https://www.zee5.com/movies/details/mana-shankara-vara-prasad-garu/0-0-1z5904059', '', '2026-12-02'],
            ],
        ],
        1099 => [
            'slug' => 'bhartha-mahasayulaku-wignyapthi-2026',
            'providers' => [['ZEE5', 'https://www.zee5.com/movies/details/bhartha-mahasayulaku-wignyapthi/0-0-1z5916299', '', '2026-12-02']],
        ],
        1100 => [
            'slug' => 'anaganaga-oka-raju-2026',
            'providers' => [['Netflix', 'https://www.netflix.com/in/title/81641433', 'India listing', '2026-12-02']],
        ],
        1124 => [
            'slug' => 'couple-friendly-2026',
            'providers' => [['Prime Video', 'https://www.primevideo.com/detail/0PZ8BT07CJIHUYCKBJ4HAJ8FL1', '', '2026-12-02']],
        ],
        1255 => [
            'slug' => 'ustaad-bhagat-singh-2026',
            'providers' => [['Netflix', 'https://www.netflix.com/in/title/82180524', 'India listing', '2026-12-02']],
        ],
        1269 => [
            'slug' => 'dacoit-a-love-story-2026',
            'providers' => [['Prime Video', 'https://www.primevideo.com/detail/0U1APLVDPHLV8AYRJ9QGKP7ORH', '', '2026-12-02']],
        ],
        1346 => [
            'slug' => 'peddi-2026',
            'providers' => [['Netflix', 'https://www.netflix.com/in/title/83075036', 'India listing', '2026-12-02']],
        ],
        1363 => [
            'slug' => 'lenin-2026',
            'providers' => [['ZEE5', 'https://www.zee5.com/movies/details/lenin/0-0-1z51012712', '', '2026-12-02']],
        ],
        589 => [
            'slug' => 'court-state-vs-a-nobody-2025',
            'providers' => [
                ['Netflix', 'https://www.netflix.com/in/title/81950906', 'India listing', '2026-12-02'],
            ],
        ],
        243 => [
            'slug' => 'hanu-man-2024',
            'providers' => [
                ['ZEE5', 'https://www.zee5.com/movies/details/hanu-man/0-0-1z5531939', '', '2026-12-02'],
            ],
        ],
        1629 => [
            'slug' => 'keedaa-cola-2023',
            'providers' => [
                ['aha', 'https://www.aha.video/movie/keedaa-cola', '', '2026-12-02'],
            ],
        ],
        1732 => [
            'slug' => 'sammathame-2022',
            'providers' => [
                ['aha', 'https://www.aha.video/movie/sammathame', '', '2026-12-02'],
            ],
        ],
    ];
}

function tfbz_streaming_official_url(string $provider, string $url): bool {
    $routes = [
        'ZEE5' => ['www.zee5.com', '~^/movies/details/[a-z0-9-]+/0-0-[a-z0-9]+/?$~D'],
        'aha' => ['www.aha.video', '~^/movie/[a-z0-9-]+/?$~D'],
        'Netflix' => ['www.netflix.com', '~^/(?:in/)?title/[0-9]+/?$~D'],
        'Prime Video' => ['www.primevideo.com', '~^/detail/[A-Z0-9]{10,32}/?$~D'],
    ];
    $parts = wp_parse_url($url);
    if (!isset($routes[$provider]) || !is_array($parts) || ($parts['scheme'] ?? '') !== 'https'
        || array_intersect_key($parts, array_flip(['user', 'pass', 'port', 'query', 'fragment']))) {
        return false;
    }

    [$host, $path_pattern] = $routes[$provider];
    return ($parts['host'] ?? '') === $host
        && preg_match($path_pattern, $parts['path'] ?? '') === 1;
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

function tfbz_verified_streaming(): string {
    $movies = '';
    foreach (tfbz_streaming_catalog() as $id => $listing) {
        $post = tfbz_streaming_public_movie($id, $listing['slug']);
        if (!$post) {
            continue;
        }

        $permalink = get_permalink($post);
        $providers = tfbz_streaming_provider_links($listing['providers']);
        if ($permalink && $providers !== '') {
            $movies .= '<li><a href="' . esc_url($permalink) . '">' . esc_html(get_the_title($post))
                . '</a>' . $providers . '</li>';
        }
    }

    $content = $movies !== '' ? '<ul class="tfbz-streaming-movies">' . $movies . '</ul>'
        : '<p>Verified streaming links will appear here as they are added.</p>';
    return '<section class="tfbz-verified-streaming" aria-label="Verified streaming links">'
        . '<h2>Verified streaming links</h2><p>Availability may vary by country and account.</p>'
        . $content . '<p><a href="' . esc_url(home_url('/ott/')) . '">Read OTT coverage</a></p></section>';
}

function tfbz_streaming_register_shortcode(): void {
    add_shortcode('tfbz_verified_streaming', 'tfbz_verified_streaming');
}

add_action('init', 'tfbz_streaming_register_shortcode');
