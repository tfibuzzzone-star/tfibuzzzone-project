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
        'netflix' => ['Netflix', 'www.netflix.com', '~^/(?:(?:in|gb|sg|us)/)?title/[0-9]+/?$~D'],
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

function tfbz_streaming_movie_matches(?WP_Post $post, string $slug): bool {
    return $post !== null && $post->post_type === 'tfbz_movie' && $post->post_status === 'publish'
        && $post->post_password === '' && $post->post_name === $slug;
}

function tfbz_streaming_markets(): array {
    return ['in' => 'India', 'sg' => 'Singapore', 'gb' => 'United Kingdom', 'us' => 'United States'];
}

function tfbz_streaming_selected_market(array $request): string {
    $value = $request['tfbz_watch_market'] ?? '';
    return is_string($value) && isset(tfbz_streaming_markets()[$value]) ? $value : '';
}

function tfbz_streaming_audio_languages(): array {
    return ['te' => 'Telugu', 'ta' => 'Tamil', 'hi' => 'Hindi', 'ml' => 'Malayalam', 'kn' => 'Kannada', 'bn' => 'Bengali', 'en' => 'English'];
}

function tfbz_streaming_audio_options(): array {
    return ['te' => 'Telugu', 'te-original' => 'Telugu (original audio)'] + tfbz_streaming_audio_languages();
}

function tfbz_streaming_selected_audio(array $request): string {
    $value = $request['tfbz_watch_audio'] ?? '';
    return is_string($value) && isset(tfbz_streaming_audio_options()[$value]) ? $value : '';
}

function tfbz_streaming_list_url(string $url, string $market, string $audio, string $provider): string {
    $filters = array_filter([
        'tfbz_watch_market' => $market,
        'tfbz_watch_audio' => $audio,
        'tfbz_watch_provider' => $provider,
    ]);
    return $filters ? add_query_arg($filters, $url) : $url;
}

function tfbz_streaming_provider_links(array $providers, string $selected_market = '', string $selected_provider = '', string $selected_audio = ''): string {
    $links = '';
    $markets = tfbz_streaming_markets();
    $languages = tfbz_streaming_audio_languages();
    foreach ($providers as $offer) {
        [$provider, $url, $details, $checked] = $offer;
        $market = $offer[4] ?? '';
        if (($selected_market !== '' && $market !== $selected_market) || ($selected_provider !== '' && $provider !== $selected_provider)) continue;
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $checked);
        if (!$date || $date->format('Y-m-d') !== $checked || !tfbz_streaming_official_url($provider, $url)) {
            continue;
        }
        if (!is_string($market) || ($market !== '' && !isset($markets[$market]))) continue;
        if ($provider === 'Netflix') {
            preg_match('~^/([a-z]{2})/title/~', wp_parse_url($url, PHP_URL_PATH), $url_market);
            if (($url_market[1] ?? '') !== $market) continue;
        }

        $tracks = $offer[5] ?? [];
        $tracks = is_array($tracks) ? array_intersect_key($tracks, $languages) : [];
        $tracks = array_filter($tracks, static fn($track) => in_array($track, ['original', 'listed'], true));
        if ($selected_audio === 'te-original' && ($tracks['te'] ?? '') !== 'original') continue;
        if ($selected_audio !== '' && $selected_audio !== 'te-original' && !isset($tracks[$selected_audio])) continue;

        $audio_labels = [];
        foreach ($tracks as $language => $track) {
            $audio_labels[] = $languages[$language] . ($track === 'original' ? ' (original)' : '');
        }

        $market_label = $market !== '' ? $markets[$market].' storefront' : 'Storefront unspecified';
        $link_label = $market !== '' ? ' aria-label="'.esc_attr($provider.' · '.$market_label).'"' : '';
        $links .= '<li><a href="' . esc_url($url) . '"' . $link_label . '>' . esc_html($provider) . '</a>';
        if ($details !== '') {
            $links .= ' <span>(' . esc_html($details) . ')</span>';
        }
        if ($audio_labels) {
            $links .= ' <small class="tfbz-streaming-audio">Audio: ' . esc_html(implode(', ', $audio_labels)) . '</small>';
        }
        $links .= ' <small>' . esc_html($market_label) . ' · Link checked <time datetime="' . esc_attr($checked) . '">'
            . esc_html($date->format('j M Y')) . '</time></small></li>';
    }

    return $links !== '' ? '<ul class="tfbz-streaming-providers">' . $links . '</ul>' : '';
}

function tfbz_dossier_streaming(int $id): string {
    $listing = tfbz_streaming_catalog()[$id] ?? null;
    $post = $listing ? get_post($id) : null;
    if ($listing && !tfbz_streaming_movie_matches($post, $listing['slug'])) $post = null;
    $services = tfbz_streaming_services();
    [$selected, , $market, $audio] = tfbz_streaming_filters($_GET, $services);
    $provider = $services[$selected][0] ?? '';
    $providers = $post ? tfbz_streaming_provider_links($listing['providers'], $market, $provider, $audio) : '';
    $filtered = $market !== '' || $audio !== '' || $selected !== '';
    $note = $providers === ''
        ? '<p class="cd-note">' . ($filtered ? 'No checked listing for this film matches your filters.' : 'No verified streaming link is listed for this film.') . '</p>'
        : '<p class="cd-note">Providers may switch storefronts. Playback depends on your location and account.</p>';

    $history = tfbz_dossier_meta($id, 'tfbz_ott_status');
    if ($history !== '' && $history !== 'Not yet independently verified') {
        $note .= '<details class="cd-watch-history"><summary>Previous streaming notes</summary><p>' . esc_html($history) . '</p></details>';
    }

    $form = '';
    if ($post) {
        $permalink = esc_url(get_permalink($post));
        $form = '<form class="tfbz-streaming-filters cd-streaming-market" method="get" action="'.$permalink.'#cd-watch">'
            . tfbz_streaming_market_field($market);
        $active = [];
        if ($audio !== '') {
            $form .= '<input type="hidden" name="tfbz_watch_audio" value="'.esc_attr($audio).'">';
            $active[] = tfbz_streaming_audio_options()[$audio];
        }
        if ($selected !== '') {
            $form .= '<input type="hidden" name="tfbz_watch_provider" value="'.esc_attr($selected).'">';
            $active[] = $provider;
        }
        $form .= '<button type="submit">Show listings</button></form>';
        if ($active) $form .= '<p class="cd-note">Filtered by '.esc_html(implode(' · ', $active)).'</p>';
        if ($filtered) $form .= '<p><a class="tfbz-streaming-clear" href="'.$permalink.'#cd-watch">Show all checked listings</a></p>';
    }

    return $form . $providers . $note . '<p><a class="tfbz-streaming-guide-link" href="' . esc_url(tfbz_streaming_list_url(home_url('/streaming-now/'), $market, $audio, $selected))
        . '">Browse verified streaming links</a></p>';
}

function tfbz_streaming_filters(array $request, array $services): array {
    $provider = $request['tfbz_watch_provider'] ?? '';
    $title = $request['tfbz_watch_q'] ?? '';

    return [
        is_string($provider) && isset($services[$provider]) ? $provider : '',
        is_string($title) && strlen($title) <= 480 ? sanitize_text_field(wp_unslash($title)) : '',
        tfbz_streaming_selected_market($request),
        tfbz_streaming_selected_audio($request),
    ];
}

function tfbz_streaming_guide_url(array $request): string {
    [$selected, , $market, $audio] = tfbz_streaming_filters($request, tfbz_streaming_services());
    return tfbz_streaming_list_url(home_url('/streaming-now/'), $market, $audio, $selected);
}

function tfbz_streaming_market_field(string $selected): string {
    return tfbz_streaming_select('tfbz_watch_market', 'Storefront', 'All storefronts', tfbz_streaming_markets(), $selected);
}

function tfbz_streaming_select(string $field, string $label, string $any, array $choices, string $selected): string {
    $id = esc_attr(wp_unique_id($field . '-'));
    $options = '<option value="">'.esc_html($any).'</option>';
    foreach ($choices as $key => $name) {
        $options .= '<option value="'.esc_attr($key).'"'.($selected === $key ? ' selected' : '').'>'.esc_html($name).'</option>';
    }
    return '<div class="tfbz-streaming-field"><label for="'.$id.'">'.esc_html($label).'</label><select id="'.$id
        .'" name="'.esc_attr($field).'">'.$options.'</select></div>';
}

function tfbz_streaming_filter_form(array $services, string $selected, string $title, string $market, string $audio): string {
    $url = esc_url(home_url('/streaming-now/'));
    $filter_id = esc_attr(wp_unique_id('tfbz-streaming-filter-'));
    return '<form class="tfbz-streaming-filters" method="get" action="' . $url . '" role="search" aria-label="Streaming titles">'
        . '<div class="tfbz-streaming-field"><label for="' . $filter_id . '-title">Film title</label><input id="' . $filter_id
        . '-title" type="search" name="tfbz_watch_q" value="' . esc_attr($title) . '" maxlength="120"></div>'
        . tfbz_streaming_select('tfbz_watch_provider', 'Provider', 'All providers', array_map(static fn($service) => $service[0], $services), $selected)
        . tfbz_streaming_market_field($market)
        . tfbz_streaming_select('tfbz_watch_audio', 'Audio', 'All listings', tfbz_streaming_audio_options(), $audio)
        . '<button type="submit">Find films</button>'
        . (($title !== '' || $selected !== '' || $market !== '' || $audio !== '') ? '<a href="' . $url . '">Clear filters</a>' : '') . '</form>';
}

function tfbz_verified_streaming(): string {
    $services = tfbz_streaming_services();
    [$selected, $search, $market, $audio] = tfbz_streaming_filters($_GET, $services);
    $provider = $services[$selected][0] ?? '';
    $catalog = tfbz_streaming_catalog();
    $offers = [];
    foreach ($catalog as $id => $listing) {
        $links = tfbz_streaming_provider_links($listing['providers'], $market, $provider, $audio);
        if ($links !== '') $offers[$id] = $links;
    }

    $posts = $offers ? get_posts([
        'post_type' => 'tfbz_movie',
        'post_status' => 'publish',
        'has_password' => false,
        'post__in' => array_keys($offers),
        'posts_per_page' => count($offers),
        'orderby' => 'post__in',
        'update_post_meta_cache' => false,
        'update_post_term_cache' => false,
    ]) : [];
    $movies = [];
    foreach ($posts as $post) {
        $id = $post->ID;
        if (!isset($offers[$id]) || !tfbz_streaming_movie_matches($post, $catalog[$id]['slug'])) continue;

        $title = get_the_title($post);
        if ($search !== '' && stripos(remove_accents($title), remove_accents($search)) === false) continue;

        $permalink = get_permalink($post);
        if ($permalink) {
            if ($market !== '' || $audio !== '' || $selected !== '') {
                $permalink = tfbz_streaming_list_url($permalink, $market, $audio, $selected).'#cd-watch';
            }
            $movies[] = '<li><a href="' . esc_url($permalink) . '">' . esc_html($title)
                . '</a>' . $offers[$id] . '</li>';
        }
    }

    $count = count($movies);
    $empty = ($selected !== '' || $search !== '' || $market !== '' || $audio !== '') ? 'No films match these filters.' : 'Verified streaming links will appear here as they are added.';
    $content = $count ? '<p class="tfbz-streaming-count">' . $count . ($count === 1 ? ' film with checked listings' : ' films with checked listings') . '</p>'
        . '<ul class="tfbz-streaming-movies">' . implode('', $movies) . '</ul>' : '<p>' . $empty . '</p>';
    return '<section class="tfbz-verified-streaming" aria-label="Verified streaming links">'
        . '<h2>Verified streaming links</h2><p>Filter by audio listed on provider pages. Providers may switch storefronts based on your location.</p>'
        . tfbz_streaming_filter_form($services, $selected, $search, $market, $audio) . $content
        . '<p><a href="' . esc_url(home_url('/ott/')) . '">Read OTT coverage</a></p></section>';
}

function tfbz_streaming_register_shortcode(): void {
    add_shortcode('tfbz_verified_streaming', 'tfbz_verified_streaming');
}

add_action('init', 'tfbz_streaming_register_shortcode');
