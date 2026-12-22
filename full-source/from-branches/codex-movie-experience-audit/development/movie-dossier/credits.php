<?php

if (!defined('ABSPATH')) exit;

function tfbz_dossier_credit_group($role) {
    if (preg_match('/^(?:(?:lead|supporting|voice|child)\s+)?(?:cast|actors?|actresses?|performers?|cameo|self|narrator)\b/i', $role)) {
        return 'Cast';
    }
    if (preg_match('/\b(?:directors?|direction|writers?|writing|screenwriters?|screenplay|producers?|production|presenters?|music|composers?|cinematography|cinematographers?|photography|editors?|editing|choreographers?|choreography|makeup|costumes?|lyrics|lyricists?|stunts?|sound|design|art|story)\b/i', $role)) {
        return 'Crew';
    }
    return 'Other credits';
}

function tfbz_dossier_credit_initials($name) {
    $name = html_entity_decode($name, ENT_QUOTES, 'UTF-8');
    $words = preg_split('/[\s\p{P}]+/u', $name, -1, PREG_SPLIT_NO_EMPTY);
    $initials = '';
    foreach (array_slice($words ?: [], 0, 2) as $word) {
        // Keep Telugu conjuncts joined to their first letter by the virama.
        if (preg_match('/[\p{L}\p{N}](?:\x{0C4D}[\x{200C}\x{200D}]?\p{L}|\p{M})*/u', $word, $match)) {
            $initials .= $match[0];
        }
    }
    return function_exists('mb_strtoupper') ? mb_strtoupper($initials, 'UTF-8') : strtoupper($initials);
}

function tfbz_dossier_credit_people($filter, $values, $limit) {
    if (!$values) return [];

    return get_posts([
        'post_type' => 'tfbz_person',
        'post_status' => 'publish',
        'has_password' => false,
        'posts_per_page' => $limit,
        'no_found_rows' => true,
        'update_post_term_cache' => false,
        $filter => $values,
    ]);
}

function tfbz_dossier_credit_content($id) {
    if (function_exists('tfbz_fc_render') && $id === (int)get_queried_object_id()) {
        // Keep the installed catalogue, image attributions and editorial sources together.
        $existing = tfbz_fc_render('', ['attrs' => ['anchor' => 'dz-cast']]);
        if (is_string($existing) && $existing !== '') {
            return '<div class="cd-existing-credits">'.tfbz_dossier_existing_portraits($existing).'</div>';
        }
    }
    return tfbz_dossier_credits($id);
}

function tfbz_dossier_existing_portraits(string $html): string {
    if (!class_exists('DOMDocument') || !str_contains($html, 'tfbz-credit-name')) return $html;

    $document = new DOMDocument();
    $source = '<!doctype html><html><head><meta charset="UTF-8"></head><body>'.$html.'</body></html>';
    if (!$document->loadHTML($source, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING)) return $html;
    $xpath = new DOMXPath($document);
    $pending = [];
    $card_links = $xpath->query('//li/a[span[contains(concat(" ", normalize-space(@class), " "), " tfbz-credit-name ")] and not(.//img or .//picture)]');
    foreach ($card_links as $anchor) {
        $url = $anchor->getAttribute('href');
        $path = wp_parse_url($url, PHP_URL_PATH);
        if (is_string($path) && preg_match('~^/people/([^/]+)/$~D', $path, $match)) {
            $pending[$match[1]][] = [$anchor, $url];
        }
    }
    $profiles = [];
    $limit = count($pending) * 2 + 1;
    $people = tfbz_dossier_credit_people('post_name__in', array_keys($pending), $limit);
    if (count($people) >= $limit) return $html;
    foreach ($people as $post) {
        $profiles[$post->post_name][] = $post;
    }
    $matches = [];
    foreach ($profiles as $slug => $posts) {
        if (count($posts) !== 1 || !isset($pending[$slug])) continue;
        $person = $posts[0];
        $permalink = get_permalink($person);
        foreach ($pending[$slug] as [$anchor, $url]) {
            if ($permalink === $url) $matches[$person->ID][] = $anchor;
        }
    }

    $sources = '';
    foreach (tfbz_dossier_credit_avatars(array_keys($matches)) as $id => $url) {
        $credit = tfbz_dossier_artwork_credit($id, 'portrait', $url);
        if ($credit === '') continue;

        foreach ($matches[$id] as $anchor) {
            $image = $document->createElement('img');
            foreach (['class' => 'tfbz-face', 'width' => '64', 'height' => '64', 'src' => $url,
                'loading' => 'lazy', 'decoding' => 'async', 'alt' => ''] as $attribute => $value) {
                $image->setAttribute($attribute, $value);
            }
            $placeholder = $xpath->query('./span[contains(concat(" ", normalize-space(@class), " "), " tfbz-face-pending ")]', $anchor)->item(0);
            if ($placeholder) {
                $anchor->replaceChild($image, $placeholder);
            } else {
                $anchor->insertBefore($image, $anchor->firstChild);
            }
        }
        $sources .= '<li>'.esc_html(get_the_title($id)).' · '.$credit.'</li>';
    }
    if ($sources === '') return $html;

    $markup = '';
    foreach ($document->getElementsByTagName('body')->item(0)->childNodes as $node) {
        $markup .= $document->saveHTML($node);
    }
    return $markup.'<details class="cd-portrait-sources"><summary>Additional portrait sources</summary><ul>'.$sources.'</ul></details>';
}

function tfbz_dossier_credits($id) {
    $roles = ['Cast' => [], 'Crew' => [], 'Other credits' => []];
    $value = json_decode(tfbz_dossier_meta($id, 'tfbz_credits'), true);
    $rows = [];
    foreach (array_slice(is_array($value) ? $value : [], 0, 96) as $row) {
        if (!is_array($row)) continue;
        $person_id = $row['person_id'] ?? null;
        if (!is_int($person_id) && !is_string($person_id)) continue;
        $pid = filter_var($person_id, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $role = is_string($row['role'] ?? null) ? trim($row['role']) : '';
        if (!$pid || $role === '') continue;
        $rows[$pid][strtolower($role)] = $role;
    }

    $people = [];
    foreach (tfbz_dossier_credit_people('post__in', array_keys($rows), count($rows)) as $person) {
        $people[$person->ID] = $person;
    }

    $taxonomy = [
        'tfbz_film_actor' => ['Cast', 'Actor', 'tfbz_actor'],
        'tfbz_film_director' => ['Crew', 'Director', 'tfbz_director'],
    ];
    $terms = [];
    $slugs = [];
    foreach (array_keys($taxonomy) as $name) {
        $result = get_the_terms($id, $name);
        $terms[$name] = is_array($result) ? array_slice($result, 0, 48) : [];
        foreach ($terms[$name] as $term) {
            if ($term->slug !== '') $slugs[$term->slug] = true;
        }
    }

    // Match only the stored taxonomy slug. Ambiguous matches remain directory links.
    $by_slug = [];
    $limit = 2 * count($slugs) + 1;
    $matches = tfbz_dossier_credit_people('post_name__in', array_keys($slugs), $limit);
    if (count($matches) < $limit) {
        foreach ($matches as $person) {
            $by_slug[$person->post_name][] = $person;
        }
    }

    $included = [];
    foreach ($rows as $pid => $credits) {
        if (!isset($people[$pid])) continue;
        $name = get_the_title($pid);
        if (trim($name) === '') continue;
        $grouped_roles = [];
        foreach ($credits as $role) {
            $grouped_roles[tfbz_dossier_credit_group($role)][] = $role;
        }
        $profile = get_permalink($pid);
        foreach ($grouped_roles as $group => $labels) {
            $roles[$group][] = [$name, implode(' · ', $labels), $pid, $profile, false];
            $included[$group][$pid] = true;
        }
    }

    foreach ($taxonomy as $name => [$group, $role, $query_key]) {
        foreach ($terms[$name] as $term) {
            if (trim($term->name) === '' || $term->slug === '') continue;
            $matches = $by_slug[$term->slug] ?? [];
            $pid = count($matches) === 1 ? $matches[0]->ID : 0;
            if (isset($included[$group][$pid])) continue;
            $profile = $pid ? get_permalink($pid) : '';
            $title = $pid ? get_the_title($pid) : '';
            if ($profile && trim($title) !== '') {
                $roles[$group][] = [$title, $role, $pid, $profile, false];
                $included[$group][$pid] = true;
                continue;
            }
            $href = add_query_arg($query_key, rawurlencode($term->slug), home_url('/movies/'));
            $roles[$group][] = [$term->name, $role, 0, $href, true];
        }
    }

    $out = '';
    $profile_ids = [];
    foreach ($included as $group) $profile_ids += $group;
    $avatars = tfbz_dossier_credit_avatars(array_keys($profile_ids));
    foreach ($roles as $group => $credits) {
        if (!$credits) continue;
        $out .= '<section class="cd-credit-group"><h3>' . esc_html($group) . '</h3><ul class="cd-people">';
        foreach ($credits as [$name, $role, $pid, $href, $browse]) {
            $out .= tfbz_dossier_credit_card($name, $role, $href, $browse, $avatars[$pid] ?? '');
        }
        $out .= '</ul></section>';
    }

    if ($out === '') $out = tfbz_dossier_pending('Linked cast and crew profiles are awaiting verification.');
    $sources = '';
    foreach ($avatars as $pid => $url) {
        $credit = tfbz_dossier_artwork_credit($pid, 'portrait', $url);
        if ($credit !== '') $sources .= '<li>'.esc_html(get_the_title($pid)).' · '.$credit.'</li>';
    }
    if ($sources !== '') $out .= '<details class="cd-portrait-sources"><summary>Portrait sources</summary><ul>'.$sources.'</ul></details>';
    return '<div class="cd-credits">' . $out . '</div>';
}

function tfbz_dossier_credit_avatars($profile_ids) {
    $attachments = [];
    foreach ($profile_ids as $pid) {
        $attachment_id = (int) get_post_thumbnail_id($pid);
        if ($attachment_id > 0) $attachments[$pid] = $attachment_id;
    }
    if (!$attachments) return [];

    $ids = array_values(array_unique($attachments));
    $images = [];
    foreach (get_posts([
        'post_type' => 'attachment',
        'post_status' => ['inherit', 'publish'],
        'post_mime_type' => 'image',
        'post__in' => $ids,
        'posts_per_page' => count($ids),
        'no_found_rows' => true,
        'update_post_term_cache' => false,
    ]) as $image) {
        $images[$image->ID] = true;
    }

    $photos = [];
    foreach ($attachments as $pid => $attachment_id) {
        if (!isset($images[$attachment_id])) continue;
        foreach (['thumbnail', 'medium', 'full'] as $size) {
            $url = wp_get_attachment_image_url($attachment_id, $size);
            if (is_string($url) && tfbz_dossier_cleared($pid, 'portrait', $url)) {
                $photos[$pid] = esc_url_raw($url);
                break;
            }
        }
    }
    return $photos;
}

function tfbz_dossier_credit_card($name, $role, $href, $browse, $photo) {
    $href = esc_url($href ?: '');
    $tag = $href ? 'a' : 'div';
    $attrs = $href ? ' href="' . $href . '"' : '';
    $image = $photo !== ''
        ? '<img class="cd-credit-avatar" loading="lazy" decoding="async" width="64" height="64" src="' . esc_url($photo) . '" alt="">'
        : '<span class="cd-credit-avatar cd-credit-initials" aria-hidden="true">' . esc_html(tfbz_dossier_credit_initials($name)) . '</span>';
    $kind = $browse && $href ? '<span class="cd-credit-link-kind">Browse films</span>' : '';
    return '<li class="cd-credit-entry"><' . $tag . ' class="cd-person"' . $attrs . '>' . $image
        . '<strong>' . esc_html($name) . '</strong><span class="cd-credit-role">' . esc_html($role) . '</span>'
        . $kind . '</' . $tag . '></li>';
}
