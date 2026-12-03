<?php
/**
 * Plugin Name: TFIBuzzZone Cinema Dossier Candidate
 * Description: Read-only movie experience for the TFIBuzzZone movie and person catalogue.
 * Version: 0.2.0
 */
if (!defined('ABSPATH')) exit;

require_once __DIR__.'/credits.php';
require_once __DIR__.'/filmography.php';
require_once __DIR__.'/media.php';
require_once __DIR__.'/streaming.php';

function tfbz_dossier_pending($reason) {
    return '<p class="cd-note">'.esc_html($reason).'</p>';
}

function tfbz_dossier_meta($id, $key) {
    $value = get_post_meta($id, $key, true);
    return is_scalar($value) ? trim((string)$value) : '';
}

// The source register grants clearance per asset. An attachment or URL alone is
// not evidence that an image or video has been approved.
function tfbz_dossier_cleared($id, $kind, $url) {
    if (!is_string($url) || strtolower((string)wp_parse_url($url, PHP_URL_SCHEME)) !== 'https') return false;
    return apply_filters('tfbz_dossier_cleared_asset', false, $id, $kind, $url) === true && (bool) wp_http_validate_url($url);
}

function tfbz_dossier_youtube_id($url) {
    $p = wp_parse_url($url);
    if (!is_array($p) || ($p['scheme'] ?? '') !== 'https' || isset($p['user']) || isset($p['pass']) || isset($p['port'])) return '';
    $host = strtolower($p['host'] ?? '');
    $path = $p['path'] ?? '';
    $id = '';
    if ($host === 'youtu.be') {
        $id = ltrim($path, '/');
    } elseif (in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com'], true)) {
        if ($path === '/watch') {
            parse_str($p['query'] ?? '', $params);
            $id = $params['v'] ?? '';
        } elseif (strpos($path, '/embed/') === 0) {
            $id = substr($path, 7);
        }
    }
    return is_string($id) && preg_match('/^[A-Za-z0-9_-]{11}$/D', $id) ? $id : '';
}

function tfbz_dossier_component($tag, $id, $pending) {
    if (!in_array($tag, ['tfbz_live_critics', 'tfbz_live_collections'], true) || !shortcode_exists($tag)) {
        return tfbz_dossier_pending($pending);
    }
    $html = do_shortcode('['.$tag.' movie="'.absint($id).'"]');
    return trim(wp_strip_all_tags($html)) !== '' ? $html : tfbz_dossier_pending($pending);
}

function tfbz_dossier_browse($filters = []) {
    return add_query_arg($filters, home_url('/movies/'));
}

function tfbz_dossier_terms($id, $taxonomy) {
    $terms = get_the_terms($id, $taxonomy);
    return is_array($terms) ? $terms : [];
}

function tfbz_dossier_poster($id, $size = 'large') {
    $url = get_the_post_thumbnail_url($id, $size);
    if (tfbz_dossier_cleared($id, 'poster', $url)) return $url;
    $url = tfbz_dossier_meta($id, 'tfbz_poster_url');
    if (in_array(strtolower((string)wp_parse_url($url, PHP_URL_HOST)), ['i.ytimg.com', 'img.youtube.com'], true)) return '';
    return tfbz_dossier_cleared($id, 'poster', $url) ? $url : '';
}

function tfbz_dossier_poster_markup($id, $size = 'large') {
    $title = get_the_title($id);
    $poster = tfbz_dossier_poster($id, $size);
    if (!$poster) {
        return '<div class="cd-poster cd-no-art"><span>Poster unavailable</span></div>';
    }
    $loading = $size === 'large' ? 'fetchpriority="high"' : 'loading="lazy"';
    return '<img class="cd-poster" src="'.esc_url($poster).'" alt="'.esc_attr($title.' poster').'" width="600" height="900" decoding="async" '.$loading.'>';
}

function tfbz_dossier_year($id) {
    $year = '';
    foreach (tfbz_dossier_terms($id, 'tfbz_film_year') as $term) {
        if (preg_match('/^(?:19|20)\d{2}$/D', $term->slug)) {
            $year = $term->slug;
            break;
        }
    }
    if ($year !== '') return $year;
    $date = tfbz_dossier_meta($id, 'tfbz_release_date');
    return preg_match('/^((?:19|20)\d{2})-\d{2}-\d{2}$/D', $date, $parts) ? $parts[1] : '';
}

function tfbz_dossier_facts($id) {
    $date = tfbz_dossier_meta($id, 'tfbz_release_date');
    $parsed_date = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
    $release = $parsed_date && $parsed_date->format('Y-m-d') === $date ? $parsed_date->format('j M Y') : '';
    $runtime = tfbz_dossier_meta($id, 'tfbz_runtime');
    $names = wp_list_pluck(tfbz_dossier_terms($id, 'tfbz_film_genre'), 'name');
    return array_filter([
        'Release date' => $release,
        'Runtime' => ctype_digit($runtime) && (int)$runtime > 0 ? (int)$runtime.' min' : '',
        'Original language' => tfbz_dossier_meta($id, 'tfbz_original_language'),
        'Certificate' => tfbz_dossier_meta($id, 'tfbz_age_rating'),
        'Genre' => implode(' · ', $names),
    ]);
}

function tfbz_dossier_related($id) {
    $genres = wp_list_pluck(tfbz_dossier_terms($id, 'tfbz_film_genre'), 'term_id');
    $year_terms = wp_list_pluck(tfbz_dossier_terms($id, 'tfbz_film_year'), 'term_id');
    $tax_query = $genres
        ? [['taxonomy' => 'tfbz_film_genre', 'field' => 'term_id', 'terms' => $genres]]
        : ($year_terms ? [['taxonomy' => 'tfbz_film_year', 'field' => 'term_id', 'terms' => $year_terms]] : []);
    if (!$tax_query) return [];
    $q = new WP_Query([
        'post_type' => 'tfbz_movie',
        'post_status' => 'publish',
        'has_password' => false,
        'posts_per_page' => 6,
        'post__not_in' => [$id],
        'no_found_rows' => true,
        'tax_query' => $tax_query,
        'orderby' => ['date' => 'DESC', 'ID' => 'DESC'],
    ]);
    return $q->posts;
}

function tfbz_dossier_split_notes($content) {
    if ($content === '') return ['', ''];
    $notes = [];
    $credits = [];
    $credit_label = '/^\s*<p(?:\s[^>]*)?>\s*<strong>\s*(?:selected\s+)?(?:cast(?:\s*(?:&amp;|and)\s*crew)?|crew)\s*:?\s*<\/strong>/i';
    foreach (parse_blocks($content) as $block) {
        $class = $block['attrs']['className'] ?? '';
        $classes = is_string($class) ? preg_split('/\s+/', $class, -1, PREG_SPLIT_NO_EMPTY) : [];
        if ($block['blockName'] === 'core/paragraph' && (in_array('tfbz-credit-reference', $classes, true) || preg_match($credit_label, $block['innerHTML']))) {
            $credits[] = $block;
        } else {
            $notes[] = $block;
        }
    }
    return [trim(serialize_blocks($notes)), trim(serialize_blocks($credits))];
}

function tfbz_dossier_render_notes($content, $id) {
    $omit_duplicate = static function ($result, $tag, $attributes, $match) use ($id) {
        if ($result === false && empty($match[5]) && $attributes === ['movie' => (string) $id]
            && in_array($tag, ['tfbz_live_critics', 'tfbz_live_collections'], true)) {
            return '';
        }
        return $result;
    };

    add_filter('pre_do_shortcode_tag', $omit_duplicate, 10, 4);
    try {
        return do_shortcode(do_blocks($content));
    } finally {
        remove_filter('pre_do_shortcode_tag', $omit_duplicate, 10);
    }
}

function tfbz_dossier_render() {
    $id = get_queried_object_id();
    if (!is_singular('tfbz_movie') || !$id || get_post_status($id) !== 'publish') return '';
    $post = get_post($id);
    if (post_password_required($post)) return get_the_password_form($post);
    $title = get_the_title($id);
    $year = tfbz_dossier_year($id);
    $summary = wp_strip_all_tags((string)get_post_field('post_excerpt', $id), true);
    $genres = tfbz_dossier_terms($id, 'tfbz_film_genre');
    $facts = tfbz_dossier_facts($id);
    $languages = tfbz_dossier_terms($id, 'tfbz_film_language');
    $featured_language = reset($languages);
    $language = tfbz_dossier_meta($id, 'tfbz_original_language');
    $trailer_publisher = tfbz_dossier_official_trailer($id)['publisher'] ?? '';
    $trailer = tfbz_dossier_meta($id, 'tfbz_trailer_url');
    $trailer = apply_filters('tfbz_dossier_trailer_url', $trailer, $id);
    $trailer = is_string($trailer) && tfbz_dossier_cleared($id, 'official_trailer', $trailer) ? $trailer : '';
    $video = $trailer ? tfbz_dossier_youtube_id($trailer) : '';
    $related = tfbz_dossier_related($id);
    $source = wp_http_validate_url(tfbz_dossier_meta($id, 'tfbz_source_url'));
    [$notes, $credit_notes] = tfbz_dossier_split_notes(trim((string)get_post_field('post_content', $id)));
    $sections = ['cd-cast' => 'Cast & crew', 'cd-watch' => 'Where to watch', 'cd-reviews' => 'Reviews', 'cd-trade' => 'Box office'];
    if ($related) $sections['cd-related'] = 'More films';
    ob_start(); ?>
<main class="cd" id="cinema-dossier" data-film-slug="<?php echo esc_attr(get_post_field('post_name', $id)); ?>">
  <div class="cd-hero">
    <div class="cd-wrap">
      <nav class="cd-back" aria-label="Movie directory"><a href="<?php echo esc_url(tfbz_dossier_browse()); ?>">← All movies</a></nav>
      <section class="cd-hero-inner" aria-labelledby="cd-title">
        <div class="cd-artwork"><?php echo tfbz_dossier_poster_markup($id); ?></div>
        <div class="cd-title-block">
          <?php if ($genres): ?><ul class="cd-genres">
            <?php foreach ($genres as $genre): ?><li><a href="<?php echo esc_url(tfbz_dossier_browse(['tfbz_genre' => $genre->slug])); ?>"><?php echo esc_html($genre->name); ?></a></li><?php endforeach; ?>
          </ul><?php endif; ?>
          <h1 id="cd-title"><?php echo esc_html($title); ?></h1>
          <ul class="cd-meta" aria-label="Film information">
            <?php if ($year): ?><li><a href="<?php echo esc_url(tfbz_dossier_browse(['tfbz_year' => $year])); ?>"><?php echo esc_html($year); ?></a></li><?php endif; ?>
            <?php if ($language): ?><li><?php if ($featured_language): ?><a href="<?php echo esc_url(tfbz_dossier_browse(['tfbz_language' => $featured_language->slug])); ?>"><?php echo esc_html($language); ?></a><?php else: echo esc_html($language); endif; ?></li><?php endif; ?>
            <?php if (isset($facts['Runtime'])): ?><li><?php echo esc_html($facts['Runtime']); ?></li><?php endif; ?>
            <?php if (isset($facts['Certificate'])): ?><li><?php echo esc_html($facts['Certificate']); ?></li><?php endif; ?>
          </ul>
          <?php if ($summary !== ''): ?><p class="cd-summary"><?php echo esc_html($summary); ?></p><?php else: echo tfbz_dossier_pending('A sourced short description is pending.'); endif; ?>
          <div class="cd-actions">
            <?php if ($trailer): ?><a class="cd-button cd-trailer" href="<?php echo esc_url($trailer); ?>" <?php if ($video): ?>data-video="<?php echo esc_attr($video); ?>"<?php endif; ?>><span class="cd-play-icon" aria-hidden="true"></span>Play trailer</a><?php endif; ?>
            <a class="cd-button<?php if ($trailer) echo ' cd-secondary'; ?>" href="#cd-watch">Where to watch</a>
            <button class="cd-button cd-secondary cd-save" type="button" aria-pressed="false" hidden><span class="cd-save-icon" aria-hidden="true">+</span>My list</button>
          </div>
        </div>
      </section>
    </div>
  </div>
  <nav class="cd-nav" aria-label="Movie sections"><div class="cd-wrap">
    <?php foreach ($sections as $key => $label): ?><a href="#<?php echo esc_attr($key); ?>"><?php echo esc_html($label); ?></a><?php endforeach; ?>
  </div></nav>
  <div class="cd-wrap cd-content">
    <div class="cd-columns">
      <section class="cd-section" id="cd-cast" aria-labelledby="cd-cast-title">
        <div class="cd-section-heading"><h2 id="cd-cast-title">Cast &amp; crew</h2><a href="<?php echo esc_url(home_url('/people/')); ?>">Browse people →</a></div>
        <?php echo tfbz_dossier_credits($id); ?>
        <?php if ($credit_notes !== ''): ?><details class="cd-panel cd-credit-notes"><summary>Credits from film notes</summary>
          <?php echo tfbz_dossier_render_notes($credit_notes, $id); ?>
        </details><?php endif; ?>
      </section>
      <aside class="cd-side" aria-label="Film details and viewing options">
        <section class="cd-panel" id="cd-watch" aria-labelledby="cd-watch-title" tabindex="-1">
          <h2 id="cd-watch-title">Where to watch</h2>
          <?php echo tfbz_dossier_streaming($id); ?>
        </section>
        <?php if ($facts): ?><section class="cd-panel" id="cd-details" aria-labelledby="cd-details-title"><h2 id="cd-details-title">Film details</h2><dl class="cd-facts">
          <?php foreach ($facts as $label => $value): ?><div><dt><?php echo esc_html($label); ?></dt><dd><?php echo esc_html($value); ?></dd></div><?php endforeach; ?>
        </dl></section><?php endif; ?>
      </aside>
    </div>
    <div class="cd-columns cd-reporting">
      <section class="cd-section" id="cd-reviews" aria-labelledby="cd-reviews-title"><h2 id="cd-reviews-title">Critic reviews</h2><?php echo tfbz_dossier_component('tfbz_live_critics', $id, 'Critic coverage is pending verification.'); ?></section>
      <section class="cd-section" id="cd-trade" aria-labelledby="cd-trade-title"><h2 id="cd-trade-title">Box office</h2><?php echo tfbz_dossier_component('tfbz_live_collections', $id, 'A sourced box-office report is pending.'); ?></section>
    </div>
    <?php if ($related): ?><section class="cd-section" id="cd-related" aria-labelledby="cd-related-title"><div class="cd-section-heading"><h2 id="cd-related-title">More films</h2><a href="<?php echo esc_url(tfbz_dossier_browse($genres ? ['tfbz_genre' => $genres[0]->slug] : ($year ? ['tfbz_year' => $year] : []))); ?>">See all →</a></div>
      <ul class="cd-related"><?php foreach ($related as $film): ?><li><a href="<?php echo esc_url(get_permalink($film)); ?>"><?php echo tfbz_dossier_poster_markup($film->ID, 'medium'); ?><strong><?php echo esc_html(get_the_title($film)); ?></strong></a></li><?php endforeach; ?></ul>
    </section><?php endif; ?>
    <?php if ($notes !== '' || $source): ?><details class="cd-panel cd-sources"><summary>Film notes and sources</summary>
      <?php if ($notes !== '') echo tfbz_dossier_render_notes($notes, $id); ?>
      <?php if ($source): ?><p><a href="<?php echo esc_url($source); ?>">Catalogue source</a></p><?php endif; ?>
    </details><?php endif; ?>
  </div>
  <?php if ($video): ?><dialog class="cd-dialog" aria-labelledby="cd-dialog-title">
    <div class="cd-dialog-top"><h2 id="cd-dialog-title">Official trailer</h2><form method="dialog"><button type="submit" class="cd-button cd-secondary">Close</button></form></div>
    <div class="cd-player"></div>
    <p><a href="<?php echo esc_url($trailer); ?>"><?php echo esc_html($trailer_publisher !== '' ? 'Watch on '.$trailer_publisher : 'Open official video'); ?></a> · <a class="cd-watch-jump" href="#cd-watch">Where to watch</a> · <a href="<?php echo esc_url(home_url('/streaming-now/')); ?>">Streaming guide</a></p>
  </dialog><?php endif; ?>
</main>
<?php return ob_get_clean();
}

add_shortcode('tfbz_cinema_dossier_candidate', 'tfbz_dossier_render');
add_action('init', function () {
    wp_register_script('tfbz-cinema-dossier-editor', plugins_url('editor.js', __FILE__), ['wp-blocks', 'wp-element', 'wp-block-editor'], '0.2.0', true);
    register_block_type(__DIR__, ['render_callback' => 'tfbz_dossier_render']);
});
add_action('wp_enqueue_scripts', function () {
    if (!is_singular(['tfbz_movie', 'tfbz_person']) && !is_page('streaming-now')) return;
    wp_enqueue_style('tfbz-cinema-dossier-candidate', plugins_url('dossier.css', __FILE__), [], '0.2.0');
    if (!is_singular('tfbz_movie')) return;
    wp_enqueue_script('tfbz-cinema-dossier-candidate', plugins_url('dossier.js', __FILE__), [], '0.2.0', true);
});
