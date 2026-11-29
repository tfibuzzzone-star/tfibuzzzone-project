<?php
/**
 * Plugin Name: TFIBuzzZone shared typography and trailers (candidate)
 * Description: Opt-in shared trailer control. No source ingestion or launch changes.
 * Version: 0.1.0
 */
if (!defined('ABSPATH')) { return; }
function tfbz_ui_trailer_id($url) {
    $parts = wp_parse_url($url);
    if (!is_array($parts) || ($parts['scheme'] ?? '') !== 'https' || isset($parts['user']) || isset($parts['pass']) || isset($parts['port'])) return '';
    $host = strtolower($parts['host'] ?? '');
    $path = $parts['path'] ?? '';
    $id = '';
    if ($host === 'youtu.be') $id = ltrim($path, '/');
    elseif (in_array($host, ['www.youtube.com','youtube.com','m.youtube.com','www.youtube-nocookie.com'], true)) {
        if ($path === '/watch') { parse_str($parts['query'] ?? '', $q); $id = $q['v'] ?? ''; }
        elseif (preg_match('~^/embed/([A-Za-z0-9_-]{11})$~D', $path, $m)) $id = $m[1];
    }
    return is_string($id) && preg_match('/^[A-Za-z0-9_-]{11}$/D', $id) ? $id : '';
}
function tfbz_ui_movie_trailer($slug) {
    $movie = get_page_by_path(sanitize_title($slug), OBJECT, 'tfbz_movie');
    if (!$movie || $movie->post_status !== 'publish') return '';
    $id = tfbz_ui_trailer_id((string) get_post_meta($movie->ID, 'tfbz_trailer_url', true));
    // Source register page 939: official channel must be checked. Approval binds exact video ID.
    $approved = (string) get_post_meta($movie->ID, 'tfbz_trailer_approved_id', true);
    if (!$id || !hash_equals($approved, $id)) return '';
    return $id;
}
function tfbz_ui_trailer_shortcode($atts) {
    $a = shortcode_atts(['movie'=>''], $atts, 'tfbz_trailer_control');
    $slug = sanitize_title($a['movie']);
    $id = tfbz_ui_movie_trailer($slug);
    if (!$id) return '';
    $movie = get_page_by_path($slug, OBJECT, 'tfbz_movie');
    $title = get_the_title($movie);
    return '<button type="button" class="tfbz-trailer-control" data-tfbz-video="'.esc_attr($id).'" data-tfbz-title="'.esc_attr($title).'" aria-label="'.esc_attr('Play trailer: '.$title).'">&#9654;</button>';
}
add_shortcode('tfbz_trailer_control','tfbz_ui_trailer_shortcode');
add_action('wp_enqueue_scripts', function() {
    wp_enqueue_style('tfbz-shared-ui',plugins_url('shared.css',__FILE__),[], '0.1.0');
    wp_enqueue_script('tfbz-shared-trailer',plugins_url('trailer.js',__FILE__),[], '0.1.0',true);
});

/**
 * Transform only known homepage movie-card links, leaving navigation, figures,
 * external ticket links, hero art and other HTML intact. Run once on raw page content.
 */
function tfbz_ui_home_cards($html) {
    if (strpos($html, 'data-tfbz-ui-integrated') !== false) return $html;
    if (strpos($html, 'id="tfbzdh"') === false && strpos($html, 'class="wp-block-group hp-home"') === false) return $html;
    $labels = [
        'Watch Tonight'=>'Watch tonight', 'Top 10 Telugu Blockbusters'=>'Telugu blockbusters',
        'Coming Soon'=>'Coming soon', 'Modern Telugu Favourites'=>'Modern Telugu favourites',
        'Latest News'=>'Latest news', 'Explore Newsroom'=>'View all stories',
        'Explore film'=>'View movie', 'DATE TBA'=>'Date to be announced',
        'DATE TO BE ANNOUNCED'=>'Date to be announced', 'DATE UNDER REVIEW'=>'Date under review',
        'NEWS DESK'=>'News desk', 'Critic &amp; Audience Meter'=>'Critic and Audience Meters'
    ];
    // Exact text only, not attributes, URLs, CSS or JSON.
    foreach ($labels as $from=>$to) $html = str_replace('>'.$from.'<','>'.$to.'<',$html);
    $html = preg_replace_callback('~<a\b([^>]*\bhref="/movies/([a-z0-9-]+)/"[^>]*)>(.*?)</a>~is', function($m) {
        $attributes = $m[1]; $body = $m[3];
        $candidate = preg_match('~\bclass="[^"]*\b(?:dh-t|hp-film)\b[^"]*"~', $attributes);
        // Existing cinema/streaming cards use an inner link instead of class dh-t.
        $existing = strpos($body, 'class="dh-f ') !== false && strpos($body, 'class="dh-cap"') !== false;
        if (!$candidate && !$existing) return $m[0];
        $button = tfbz_ui_trailer_shortcode(['movie'=>$m[2]]);
        if (!$button) return $m[0];
        return '<div class="tfbz-trailer-card tfbz-home-card" data-tfbz-ui-integrated="1">'.$m[0].$button.'</div>';
    }, $html);
    return $html;
}
add_filter('the_content', function($html) {
    if (is_admin() || !is_front_page() || !in_the_loop() || !is_main_query()) return $html;
    return tfbz_ui_home_cards($html);
}, 8);
