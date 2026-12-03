<?php

if (!defined('ABSPATH')) exit;

function tfbz_filmography_movies($args) {
    return get_posts($args + [
        'post_type' => 'tfbz_movie',
        'post_status' => 'publish',
        'has_password' => false,
        'posts_per_page' => 100,
        'orderby' => 'ID',
        'order' => 'ASC',
        'no_found_rows' => true,
        'update_post_term_cache' => false,
    ]);
}

function tfbz_filmography_roles($movie_id, $person_id) {
    $json = tfbz_dossier_meta($movie_id, 'tfbz_credits');
    $rows = json_decode($json, true);
    if (!is_array($rows)) return [];

    $roles = [];
    foreach ($rows as $row) {
        if (!is_array($row)) continue;
        $credited = $row['person_id'] ?? null;
        if ($credited !== $person_id && $credited !== (string) $person_id) continue;
        $role = is_string($row['role'] ?? null) ? trim($row['role']) : '';
        if ($role !== '') $roles[strtolower($role)] = $role;
    }
    return $roles;
}

function tfbz_filmography_structured_ids($person_id) {
    global $wpdb;

    // Exact numeric and string ID matches in the indexed metadata key's JSON values.
    // WordPress deployments using SQLite may not implement MySQL's JSON_CONTAINS.
    if (!defined('DB_ENGINE') || DB_ENGINE !== 'sqlite') {
        $sql = $wpdb->prepare(
            "SELECT DISTINCT movie.ID
             FROM {$wpdb->postmeta} AS credits
             INNER JOIN {$wpdb->posts} AS movie ON movie.ID = credits.post_id
             WHERE credits.meta_key = %s AND movie.post_type = %s
               AND movie.post_status = %s AND movie.post_password = ''
               AND (JSON_CONTAINS(CASE WHEN JSON_VALID(credits.meta_value) THEN credits.meta_value ELSE '[]' END, %s)
                 OR JSON_CONTAINS(CASE WHEN JSON_VALID(credits.meta_value) THEN credits.meta_value ELSE '[]' END, %s))
             ORDER BY movie.ID ASC",
            'tfbz_credits',
            'tfbz_movie',
            'publish',
            wp_json_encode([['person_id' => $person_id]]),
            wp_json_encode([['person_id' => (string) $person_id]])
        );
        $previous = $wpdb->suppress_errors(true);
        try {
            $ids = $wpdb->get_col($sql);
            if ($wpdb->last_error === '' && is_array($ids)) return array_map('intval', $ids);
        } finally {
            $wpdb->suppress_errors($previous);
        }
    }

    // A decimal ID appears as digits, or as a string containing an escaped digit.
    // Narrow the batches cheaply, then decode the JSON for the exact match.
    $credit_candidates = [
        'relation' => 'OR',
        ['key' => 'tfbz_credits', 'value' => (string) $person_id, 'compare' => 'LIKE'],
        ['key' => 'tfbz_credits', 'value' => '\\u003', 'compare' => 'LIKE'],
    ];
    $ids = [];
    for ($page = 1; ; $page++) {
        $movies = tfbz_filmography_movies([
            'paged' => $page,
            'meta_query' => $credit_candidates,
        ]);
        foreach ($movies as $movie) {
            if (tfbz_filmography_roles($movie->ID, $person_id)) $ids[] = (int) $movie->ID;
        }
        if (count($movies) < 100) break;
    }
    return $ids;
}

function tfbz_filmography_exact_slug($person): string {
    $slug = $person->post_name;
    if ($slug === '') return '';
    $matches = tfbz_dossier_credit_people('post_name__in', [$slug], 2);
    return count($matches) === 1 && (int)$matches[0]->ID === (int)$person->ID && $matches[0]->post_name === $slug ? $slug : '';
}

function tfbz_filmography_taxonomy(string $slug) {
    if ($slug === '') return [];
    $terms = [];
    foreach (['tfbz_film_actor' => 'Actor', 'tfbz_film_director' => 'Director'] as $taxonomy => $role) {
        $term = get_term_by('slug', $slug, $taxonomy);
        if ($term && $term->slug === $slug) $terms[$taxonomy] = [(int) $term->term_id, $role];
    }
    return $terms;
}

function tfbz_filmography_taxonomy_covered($roles, $role) {
    foreach ($roles as $structured) {
        if ($role === 'Actor' && tfbz_dossier_credit_group($structured) === 'Cast') return true;
        if ($role === 'Director' && preg_match('/(?:^|[&\/,]|\band\b)\s*(?:co-)?(?:director|direction)(?=\s*(?:$|[&\/,]|\band\b))/i', $structured)) return true;
    }
    return false;
}

function tfbz_filmography_existing_roles($person, string $slug, array $current): array {
    if ($slug === '' || !function_exists('tfbz_fc_dataset') || !function_exists('tfbz_fc_name')) return [];

    $name = tfbz_fc_name($person->post_title);
    if ($name === '') return [];

    $matches = [];
    foreach (tfbz_fc_dataset() as $id => $film) {
        if (isset($current[$id])) continue;
        foreach ($film['rows'] ?? [] as [$role, $credited]) {
            // Use the exact identity the installed renderer would link.
            if (tfbz_fc_name($credited) === $name && sanitize_title($credited) === $slug) {
                $matches[$id]['title'] = $film['title'];
                $matches[$id]['roles'][strtolower($role)] = $role;
            }
        }
    }

    $roles = [];
    foreach (array_chunk(array_keys($matches), 100) as $ids) {
        foreach (tfbz_filmography_movies(['post__in' => $ids]) as $movie) {
            $match = $matches[$movie->ID];
            if (tfbz_fc_name($movie->post_title) === tfbz_fc_name($match['title'])) {
                $roles[$movie->ID] = $match['roles'];
            }
        }
    }
    return $roles;
}

function tfbz_filmography_entries($person) {
    $person_id = (int) $person->ID;
    $movies = [];
    foreach (array_chunk(tfbz_filmography_structured_ids($person_id), 100) as $ids) {
        foreach (tfbz_filmography_movies(['post__in' => $ids]) as $movie) {
            $roles = tfbz_filmography_roles($movie->ID, $person_id);
            if ($roles) $movies[$movie->ID] = $roles;
        }
    }

    $slug = tfbz_filmography_exact_slug($person);
    foreach (tfbz_filmography_taxonomy($slug) as $taxonomy => [$term_id, $role]) {
        for ($page = 1; ; $page++) {
            $related = tfbz_filmography_movies([
                'paged' => $page,
                'tax_query' => [['taxonomy' => $taxonomy, 'terms' => [$term_id]]],
            ]);
            foreach ($related as $movie) {
                if (!tfbz_filmography_taxonomy_covered($movies[$movie->ID] ?? [], $role)) {
                    $movies[$movie->ID][strtolower($role)] = $role;
                }
            }
            if (count($related) < 100) break;
        }
    }

    $movies += tfbz_filmography_existing_roles($person, $slug, $movies);

    $entries = [];
    foreach ($movies as $id => $roles) {
        $href = esc_url(get_permalink($id) ?: '');
        $title = trim(get_the_title($id));
        if ($href === '' || $title === '') continue;
        $date = tfbz_dossier_meta($id, 'tfbz_release_date');
        $parsed = preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date) ? DateTimeImmutable::createFromFormat('!Y-m-d', $date) : false;
        $date = $parsed && $parsed->format('Y-m-d') === $date ? $date : '';
        $entries[] = ['id' => $id, 'title' => $title, 'link' => $href, 'date' => $date, 'roles' => $roles];
    }
    usort($entries, static function ($first, $second) {
        return strcmp($second['date'], $first['date'])
            ?: strcasecmp($first['title'], $second['title'])
            ?: ($first['id'] <=> $second['id']);
    });
    return $entries;
}

function tfbz_filmography_list($entries) {
    $html = '<ul class="tfbz-person-filmography-list">';
    foreach ($entries as $entry) {
        $html .= '<li><a href="' . $entry['link'] . '">' . esc_html($entry['title']) . '</a> <span class="tfbz-person-filmography-role">'
            . esc_html(implode(', ', $entry['roles'])) . '</span></li>';
    }
    return $html . '</ul>';
}

function tfbz_filmography_render() {
    if (!is_singular('tfbz_person')) return '';
    $person = get_queried_object();
    if (!$person instanceof WP_Post || $person->post_type !== 'tfbz_person' || $person->post_status !== 'publish' || $person->post_password !== '') return '';

    $entries = tfbz_filmography_entries($person);
    $html = '<section class="tfbz-person-filmography" aria-label="Filmography"><h2>Filmography</h2>';
    if (!$entries) return $html . '<p>No verified film credits are linked yet.</p></section>';

    $html .= tfbz_filmography_list(array_slice($entries, 0, 24));
    if (count($entries) > 24) {
        $html .= '<details><summary>More films (' . (count($entries) - 24) . ')</summary>' . tfbz_filmography_list(array_slice($entries, 24)) . '</details>';
    }
    return $html . '</section>';
}

add_shortcode('tfbz_person_filmography', 'tfbz_filmography_render');
