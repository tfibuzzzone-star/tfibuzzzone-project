<?php
// Run with PHP CLI. WordPress adapters below model the catalogue's live HTML contract.
define('ABSPATH', __DIR__);

class WP_Term {
    public $taxonomy;
    public $slug;
    public $name;

    public function __construct(string $taxonomy, string $slug, string $name) {
        $this->taxonomy = $taxonomy;
        $this->slug = $slug;
        $this->name = $name;
    }
}

class WP_Post {
    public $post_type;
    public $post_status;
    public $post_password;
    public $post_name;
    public $post_title;
    public $post_content;

    public function __construct(string $type, string $name, string $title, string $content = '', string $status = 'publish', string $password = '') {
        $this->post_type = $type;
        $this->post_name = $name;
        $this->post_title = $title;
        $this->post_content = $content;
        $this->post_status = $status;
        $this->post_password = $password;
    }
}

function add_action($name, $callback) {}
function wp_enqueue_style(...$args) {}
function plugins_url($file, $anchor) { return 'https://fixture.test/plugin/' . $file; }
function home_url($path) { return 'https://fixture.test' . $path; }
function esc_html($value) { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
function esc_attr($value) { return esc_html($value); }
function esc_url($value) { return esc_html($value); }
function wp_unslash($value) { return stripslashes($value); }
function sanitize_text_field($value) { return trim(strip_tags($value)); }
function sanitize_title($value) { return preg_replace('/[^a-z0-9-]/', '', strtolower($value)); }
function is_wp_error($value) { return false; }
function get_queried_object() { return $GLOBALS['fixtureArchive'] ?? null; }
function get_term_by($field, $slug, $taxonomy) { return $GLOBALS['fixtureTerms'][$taxonomy][$slug] ?? false; }
function current_datetime() { return new DateTimeImmutable('2026-12-03 10:30', new DateTimeZone('Asia/Kolkata')); }
function get_option($name) { return $name === 'page_on_front' ? 5094 : false; }
function get_post($id) { return $GLOBALS['releaseFixtures'][$id] ?? null; }
function get_the_title($post) { return $post->post_title; }
function get_permalink($post) { return home_url('/movies/' . $post->post_name . '/'); }
function get_posts($query) {
    return array_values(array_filter($GLOBALS['releaseFixtures'], static function (WP_Post $post) use ($query) {
        return $post->post_type === $query['post_type'] && $post->post_status === $query['post_status']
            && $post->post_password === '' && in_array($post->post_name, $query['post_name__in'], true);
    }));
}

function shortcode_exists($tag) {
    return isset($GLOBALS['fixtureShortcodes'][$tag]);
}

function do_shortcode($tag) {
    $GLOBALS['fixtureCalls'][] = $tag;
    return $tag === '[tfbz_movie_years]' ? '<nav aria-label="Browse films by release year">Years</nav>' : $GLOBALS['fixtureCatalogue'];
}

function get_terms($args) {
    $terms = $GLOBALS['fixtureTerms'][$args['taxonomy']] ?? [];
    if (isset($args['slug'])) {
        $terms = array_intersect_key($terms, array_flip($args['slug']));
    }
    if (($args['order'] ?? '') === 'DESC') {
        krsort($terms);
    }
    return array_values(array_slice($terms, 0, $args['number'] ?? null));
}

function check(bool $condition, string $detail): void {
    if (!$condition) {
        fwrite(STDERR, 'Failed: ' . $detail . PHP_EOL);
        exit(1);
    }
    $GLOBALS['checksPassed'] = ($GLOBALS['checksPassed'] ?? 0) + 1;
}

require __DIR__ . '/movie-explorer.php';

$fixtureTerms = [
    'tfbz_film_language' => ['telugu' => new WP_Term('tfbz_film_language', 'telugu', 'Telugu')],
    'tfbz_film_genre' => [
        'action' => new WP_Term('tfbz_film_genre', 'action', 'Action'),
        'drama' => new WP_Term('tfbz_film_genre', 'drama', 'Drama'),
        'political-drama' => new WP_Term('tfbz_film_genre', 'political-drama', 'Political Drama'),
    ],
    'tfbz_film_actor' => ['rag-mayur' => new WP_Term('tfbz_film_actor', 'rag-mayur', 'Rag Mayur')],
];
for ($year = 2015; $year <= 2027; $year++) {
    $fixtureTerms['tfbz_film_year'][$year] = new WP_Term('tfbz_film_year', (string) $year, (string) $year);
}
$fixtureForm = '<form action="https://fixture.test/movies/" method="get"><label for="film">Movie title</label><input type="search" name="tfbz_q" id="film"><button>Filter films</button></form>';
$fixtureCard = '<article class="tfbz-cat-card"><h3><a href="https://fixture.test/movies/example/">Example film</a></h3></article>';
$fixtureCatalogue = '<section class="tfbz-cat">' . $fixtureForm . '<p class="tfbz-cat-summary">115 film(s) found</p>' . $fixtureCard . '<nav class="tfbz-cat-pager" aria-label="Movie results pages"><a href="?tfbz_page=2">2</a></nav></section>';
$fixtureShortcodes = ['tfbz_movie_catalog' => true, 'tfbz_movie_years' => true];
$fixtureCalls = [];
$_GET = ['tfbz_year' => '2026', 'tfbz_language' => 'telugu', 'tfbz_actor' => 'rag-mayur', 'tfbz_page' => '2', 'utm_medium' => 'ignored'];
$directory = tfbz_explorer_shortcode();

if (($argv[1] ?? '') === '--preview') {
    echo '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">' .
        '<title>Movies</title><style>body{background:#08090d;color:#f5f5f0;margin:16px;font:1rem system-ui}main{max-width:1280px;margin:auto}' .
        file_get_contents(__DIR__ . '/explorer.css') . '</style><main><h1>Movies</h1>' . $directory . '</main></html>';
    exit;
}

check($fixtureCalls === ['[tfbz_movie_catalog per_page="30"]', '[tfbz_movie_years]'], 'exact live shortcode contract');
check(strpos($directory, $fixtureCard) !== false && strpos($directory, $fixtureForm) !== false, 'preserve form and cards verbatim');
check(strpos($directory, 'href="#tfbz-explorer-results"') !== false && strpos($directory, 'id="tfbz-explorer-results" tabindex="-1">115 films found') !== false, 'focusable results skip target');
check(strpos($directory, 'href="#tfbz-explorer-years"') !== false && strpos($directory, 'id="tfbz-explorer-years" tabindex="-1"') !== false, 'more year controls have a focusable target');
check(strpos($directory, '2026 · Telugu · Rag Mayur') !== false, 'term names identify the current scope');
check(strpos($directory, 'tfbz_year=2026&amp;tfbz_language=telugu&amp;tfbz_actor=rag-mayur&amp;tfbz_genre=action') !== false, 'genre updates preserve unrelated filters');
check(strpos($directory, 'href="https://fixture.test/movies/?tfbz_year=2026&amp;tfbz_actor=rag-mayur">All languages') !== false, 'clear only the language');
check(strpos($directory, 'tfbz-genres=') === false && strpos($directory, 'utm_medium') === false, 'forward supported query keys');
check(strpos($directory, 'class="tfbz-cat-pager"') === false, 'legacy pager hook replaced once');
check(strpos($directory, 'tfbz_page=4') !== false && strpos($directory, 'tfbz_page=5') === false, 'last page uses 30 cards for 115 records');
check(strpos($directory, 'aria-current="page">2</a>') !== false && substr_count($directory, '>Previous</a>') === 1 && substr_count($directory, '>Next</a>') === 1, 'middle page has proper current state and directional links');

$filters = tfbz_explorer_filters(['tfbz_q' => '<b>తె లుగు & film</b>', 'tfbz_year' => ['2026'], 'tfbz_genre' => 'Action', 'tfbz_page' => '4']);
check($filters === ['tfbz_q' => 'తె లుగు & film', 'tfbz_genre' => 'action'], 'sanitize inputs and reject query arrays');
check(strpos(tfbz_explorer_url($filters), '%E0%B0%A4%E0%B1%86%20') !== false && strpos(tfbz_explorer_url($filters), '%26%20film') !== false, 'preserve Telugu and encode ampersands within values');
check(strpos(tfbz_explorer_navigation(['tfbz_year' => '2015', 'tfbz_genre' => 'political-drama']), 'aria-current="true">2015') !== false, 'include selected years outside recent shortcuts');
check(strpos(tfbz_explorer_navigation(['tfbz_genre' => 'political-drama']), 'aria-current="true">Political Drama') !== false, 'show selected genre outside featured shortcuts');

$catalogue = '<section><p class="tfbz-cat-summary">1,698 film(s) found</p><nav class="tfbz-cat-pager">Original pager</nav></section>';
$first = tfbz_explorer_enhance_catalogue($catalogue, [], 1);
$last = tfbz_explorer_enhance_catalogue($catalogue, [], 57);
check(strpos($first, 'tfbz_page=57') !== false && strpos($first, '>Previous</a>') === false, 'first page links to the confirmed final page');
check(strpos($last, 'aria-current="page">57</a>') !== false && strpos($last, '>Next</a>') === false, 'last page has no next link');
check(strpos(tfbz_explorer_enhance_catalogue('<p>Updated by WordPress</p>', [], 1), '<p>Updated by WordPress</p>') !== false, 'fallback preserves unrecognised output');
check(strpos(tfbz_explorer_enhance_catalogue('<p class="tfbz-cat-summary">0 film(s) found</p>', ['tfbz_year' => '2026'], 5), 'href="https://fixture.test/movies/?tfbz_year=2026">Back to the first page') !== false, 'recover from out-of-range pagination');
check(strpos(tfbz_explorer_enhance_catalogue($catalogue, [], 100), 'Back to the first page') !== false, 'recover from an out-of-range page when the catalogue reports a positive total');

$fixtureArchive = $fixtureTerms['tfbz_film_actor']['rag-mayur'];
$archive = tfbz_explorer_archive_shortcode();
check(strpos($archive, 'aria-current="page">Rag Mayur') !== false && strpos($archive, 'tfbz_actor=rag-mayur&amp;tfbz_language=telugu') !== false, 'archive deep links preserve the actor');
check(strpos($archive, 'href="https://fixture.test/movies/?tfbz_actor=rag-mayur#tfbz-explorer-years"') !== false, 'archive more-years link targets the directory');
check(strpos($archive, 'Skip to film results') === false, 'archive nav has no unbound skip link');
unset($fixtureShortcodes['tfbz_movie_years']);
check(strpos(tfbz_explorer_shortcode(), 'More years') === false, 'omit the years link without the year shortcode');
unset($fixtureShortcodes['tfbz_movie_catalog']);
check(strpos(tfbz_explorer_shortcode(), 'currently unavailable') !== false, 'missing backend renders a safe fallback');

if (class_exists('DOMDocument')) {
    $home = '<div class="dh-row" aria-label="New on OTT">'
        . '<article data-watch-date="2026-11-19" data-watch-days="14"><a href="/movies/boundary/">Boundary</a></article>'
        . '<article data-watch-date="2026-11-18" data-watch-days="14"><a href="/movies/expired/">Expired</a></article>'
        . '<article data-watch-date="2026-12-04" data-watch-days="14"><a href="/movies/future/">Future</a></article>'
        . '<article data-watch-date="2026-12-03" data-watch-days="1"><a class="dh-cap" href="https://www.netflix.com/in/title/12">418<small>Netflix</small></a></article>'
        . '<article data-watch-date="2026-12-03" data-watch-days="1"><a class="dh-cap" href="//remote.test/movies/pending/">Pending</a></article>'
        . '</div><div class="dh-row" aria-label="Coming soon">'
        . '<article data-release="2026-12-02"><a href="/movies/expired/">Expired</a></article>'
        . '<article data-release="2026-02-30"><a href="/movies/future/">Invalid date</a></article>'
        . '<article data-release="2026-12-03"><a href="/movies/boundary/">Today</a></article>'
        . '<article><a href="/movies/undated/">Undated</a></article>'
        . '<article><a href="/movies/protected/">Protected</a></article>'
        . '</div>';
    $releaseFixtures = [
        5094 => new WP_Post('page', 'home', 'Home', $home),
        5189 => new WP_Post('wp_block', 'shared-scripts', 'Shared scripts', '<script>var SLUGS={"418":"four-one-eight","pending":"//remote.test"};</script>'),
        new WP_Post('tfbz_movie', 'boundary', 'Boundary <Film>'),
        new WP_Post('tfbz_movie', 'expired', 'Expired'),
        new WP_Post('tfbz_movie', 'future', 'Future'),
        new WP_Post('tfbz_movie', 'four-one-eight', '418'),
        new WP_Post('tfbz_movie', 'undated', 'Undated'),
        new WP_Post('tfbz_movie', 'protected', 'Protected', '', 'publish', 'hidden'),
    ];
    $fixtureArchive = new WP_Post('page', 'streaming-now', 'Streaming');
    $release = tfbz_explorer_release_fallback();
    check(strpos($release, '/movies/boundary/#cd-watch') !== false && strpos($release, 'Boundary &lt;Film&gt;') !== false, 'keep the last valid day and exact escaped title');
    check(strpos($release, '/movies/four-one-eight/#cd-watch') !== false && strpos($release, 'www.netflix.com') === false, 'reuse the authored movie mapping for existing provider cards');
    check(strpos($release, '/movies/expired/') === false && strpos($release, '/movies/future/') === false && strpos($release, 'remote.test') === false, 'exclude expired, future and untrusted destinations from current releases');
    $fixtureArchive = new WP_Post('page', 'coming-soon', 'Coming soon');
    $release = tfbz_explorer_release_fallback();
    check(strpos($release, 'datetime="2026-12-03"') !== false && strpos($release, 'Date to be confirmed') !== false, 'include today and list undated upcoming releases honestly');
    check(strpos($release, '/movies/expired/') === false && strpos($release, '/movies/future/') === false && strpos($release, '/movies/protected/') === false, 'exclude elapsed, impossible and password-protected films');
    $fixtureArchive = new WP_Post('page', 'movies', 'Movies');
    check(tfbz_explorer_release_fallback() === '', 'keep release navigation off unrelated pages');
}

echo $checksPassed . ' Movie Explorer contract checks passed.' . PHP_EOL;
