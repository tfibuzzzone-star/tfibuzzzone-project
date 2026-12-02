<?php
/**
 * Plugin Name: TFIBuzzZone Film Credits
 * Description: Displays the film's linked people, cast and crew, credited sources and poster attribution in the movie template.
 * Version: 1.1.0
 */
defined('ABSPATH') || exit;

function tfbz_fc_name($name) {
    return strtolower(remove_accents(preg_replace('/[^\pL\pN]+/u', '', html_entity_decode($name, ENT_QUOTES | ENT_HTML5, 'UTF-8'))));
}
function tfbz_fc_group($role) {
    if (preg_match('/actor|actress|^cast$|voice/i', $role)) return 'Cast';
    if (preg_match('/^music|composer/i', $role)) return 'Music';
    if (preg_match('/^director$|^directed by$/i', $role)) return 'Direction';
    if (preg_match('/^producer$/i', $role)) return 'Production';
    if (preg_match('/cinematograph|photography/i', $role)) return 'Cinematography';
    if (preg_match('/^editor$/i', $role)) return 'Editing';
    if (preg_match('/^screenwriter$/i', $role)) return 'Screenplay';
    return $role;
}
function tfbz_fc_dataset() {
    static $data = null;
    if ($data === null) $data = json_decode(file_get_contents(__DIR__ . '/films.json'), true) ?: array();
    return $data;
}
function tfbz_fc_add(&$groups, $role, $name, $person = null, $url = '') {
    $group = tfbz_fc_group($role);
    $key = tfbz_fc_name($name);
    if ($key === '' || isset($groups[$group][$key])) return;
    if (!$person) {
        $candidate = get_page_by_path(sanitize_title($name), OBJECT, 'tfbz_person');
        if ($candidate && $candidate->post_status === 'publish' && tfbz_fc_name($candidate->post_title) === $key) $person = $candidate;
    }
    $photo = '';
    if ($person) {
        $url = get_permalink($person);
        $photo = get_the_post_thumbnail_url($person, 'thumbnail') ?: get_post_meta($person->ID, 'tfbz_portrait_url', true);
    }
    $groups[$group][$key] = array('name' => $name, 'url' => $url, 'photo' => $photo, 'role' => $role);
}
function tfbz_fc_editorial($movie) {
    $items = array();
    $sources = array();
    $narrative = array();
    foreach (parse_blocks($movie->post_content) as $block) {
        if ($block['blockName'] !== 'core/paragraph') continue;
        $body = $block['innerHTML'];
        if (strpos($body, 'tfbz-credit-reference') !== false) continue;
        $text = trim(wp_strip_all_tags($body));
        if (preg_match('/^(?:Selected cast|Principal cast|Cast|Crew|Director|Cinematography|Music director)\b/i', $text)) {
            $items[] = wp_kses_post($body);
        } elseif (preg_match('/^Sources?\b/i', $text) && strpos($body, 'href=') !== false) {
            $sources[] = wp_kses_post($body);
        } elseif (preg_match('/\b(?:credited cast includes|starring|directed by)\b/i', $text)) {
            $narrative[] = wp_kses_post($body);
        }
    }
    if (!$items && $sources) $items = $narrative;
    if (!$items) return '';
    if (!$sources) {
        $url = get_post_meta($movie->ID, 'tfbz_source_url', true);
        if ($url) $sources[] = '<p><a href="' . esc_url($url) . '">Film reference</a></p>';
    }
    return implode('', array_merge($items, $sources));
}
function tfbz_fc_render($content, $block) {
    if (($block['attrs']['anchor'] ?? '') !== 'dz-cast' || !is_singular('tfbz_movie')) return $content;
    $id = get_queried_object_id();
    $movie = get_post($id);
    if (!$movie || $movie->post_type !== 'tfbz_movie') return $content;
    $data = tfbz_fc_dataset()[$id] ?? null;
    if ($data && tfbz_fc_name($data['title']) !== tfbz_fc_name($movie->post_title)) $data = null;
    $groups = array();
    $credits = json_decode(get_post_meta($id, 'tfbz_credits', true), true);
    foreach (is_array($credits) ? $credits : array() as $credit) {
        $person = get_post(absint($credit['person_id'] ?? 0));
        if (!$person || $person->post_type !== 'tfbz_person' || $person->post_status !== 'publish') continue;
        $role = $credit['role'] ?? 'Cast';
        $roles = array('Writer & director' => array('Director','Screenwriter'), 'Director, producer & music' => array('Director','Producer','Music'));
        foreach ($roles[$role] ?? array($role) as $part) tfbz_fc_add($groups, $part, $person->post_title, $person);
    }
    foreach (array('tfbz_film_actor' => 'Cast', 'tfbz_film_director' => 'Director') as $taxonomy => $role) {
        $terms = get_the_terms($id, $taxonomy);
        foreach (is_array($terms) ? $terms : array() as $term) {
            $url = get_term_link($term);
            tfbz_fc_add($groups, $role, $term->name, null, is_wp_error($url) ? '' : $url);
        }
    }
    foreach ($data['rows'] ?? array() as $row) tfbz_fc_add($groups, $row[0], $row[1]);
    $html = '<section id="dz-cast" class="wp-block-group dz-sec tfbz-film-credits"><h2 class="dz-h">Cast &amp; crew</h2>';
    $editorial = tfbz_fc_editorial($movie);
    if (!$groups) return $html . ($editorial ?: '<p>Verified credits pending.</p>') . '</section>';
    foreach (array_unique(array_merge(array('Cast','Direction','Screenplay','Production','Music','Cinematography','Editing'), array_keys($groups))) as $role) {
        if (empty($groups[$role])) continue;
        $html .= '<h3 class="dz-role">' . esc_html($role) . '</h3><ul>';
        foreach ($groups[$role] as $entry) {
            $label = esc_html($entry['name']);
            if (strpos($entry['role'], '·') !== false) $label .= '<small>' . esc_html(trim(explode('·', $entry['role'], 2)[1])) . '</small>';
            $face = $entry['photo'] ? '<img loading="lazy" width="48" height="48" alt="" src="' . esc_url($entry['photo']) . '">' : '';
            $body = $face . '<span>' . $label . '</span>';
            $html .= '<li>' . ($entry['url'] ? '<a href="' . esc_url($entry['url']) . '">' . $body . '</a>' : '<span>' . $body . '</span>') . '</li>';
        }
        $html .= '</ul>';
    }
    if ($data) $html .= '<p class="dz-note"><a href="' . esc_url($data['url']) . '">' . (strpos($data['url'], 'wikidata.org') !== false ? 'Wikidata film credits' : 'Production credits') . '</a></p>';
    if ($editorial) $html .= '<details><summary>Editorial credits and sources</summary>' . $editorial . '</details>';
    $thumb = get_post_thumbnail_id($id);
    if (in_array($thumb, array(7773, 7776), true)) {
        $caption = wp_get_attachment_caption($thumb);
        if ($caption) $html .= '<div class="tfbz-poster-credit">' . wp_kses_post($caption) . '</div>';
    }
    return $html . '</section>';
}
add_filter('render_block_core/group', 'tfbz_fc_render', 15, 2);

add_action('wp_enqueue_scripts', static function () {
    if (is_singular('tfbz_movie')) wp_enqueue_style('tfbz-film-credits', plugins_url('credits.css', __FILE__), array(), '1.0.0');
});
