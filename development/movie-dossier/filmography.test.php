<?php
// Standalone test of the candidate component with local catalogue fixtures.
define('ABSPATH', __DIR__);

class WP_Post {
    public function __construct(
        public int $ID,
        public string $post_name,
        public string $post_title,
        public string $post_type,
        public string $post_status = 'publish',
        public string $post_password = ''
    ) {}
}

class FilmographyTestDB {
    public string $posts = 'wp_posts';
    public string $postmeta = 'wp_postmeta';
    public string $last_error = '';
    public bool $force_fallback = false;
    public bool $suppressed = false;
    public array $prepared = [];

    public function prepare($sql, ...$values) {
        $this->prepared = [$sql, $values];
        return $sql;
    }

    public function suppress_errors($setting) {
        $previous = $this->suppressed;
        $this->suppressed = $setting;
        return $previous;
    }

    public function get_col($sql) {
        $this->last_error = $this->force_fallback ? 'Fixture backend has no JSON_CONTAINS' : '';
        // Overinclusive fixture confirms that read-back cannot introduce credits from another ID.
        return $this->force_fallback ? [] : [100, 103, 104, 105, 106, 107, 108];
    }
}

$wpdb = new FilmographyTestDB();
$current = new WP_Post(12, 'sample-person', 'Sample Person', 'tfbz_person');
$profile = $current;
$movies = [];
$meta = [];
$shortcodes = [];
$queries = [];
$legacy_catalogue = [];
$taxonomy_terms = ['tfbz_film_actor' => 81, 'tfbz_film_director' => 91];
$assignments = [100 => [81, 91], 101 => [81], 102 => [91], 105 => [81], 106 => [81]];
$people = [12 => $profile, 312 => new WP_Post(312, 'sample-person-alike', 'Sample Person', 'tfbz_person')];
$spec = [
    [100, 'Film <A>', '2025-01-02', [[12, 'Lead actor'], [12, 'Writer & director'], [12, 'Lead actor']], 'publish', ''],
    [101, 'Film B', '2025-01-02', [[312, 'Actor']], 'publish', ''],
    [102, 'Film C', '2024-03-01', [], 'publish', ''],
    [103, 'Film D', '2026-01-02', [['12', 'Composer']], 'publish', ''],
    [104, 'Film E', '2027-01-01', [[112, 'Actor'], [12.5, 'Producer']], 'publish', ''],
    [105, 'Private Film', '2027-01-01', [[12, 'Actor']], 'draft', ''],
    [106, 'Protected Film', '2027-01-01', [[12, 'Actor']], 'publish', 'fixture'],
    [107, 'Broken Film', '2026-03-04', null, 'publish', ''],
    [108, 'Undated Film', '2025-02-31', [[12, 'Music director']], 'publish', ''],
];
foreach ($spec as [$id, $title, $date, $credits, $status, $password]) {
    $movies[$id] = new WP_Post($id, 'film-' . $id, $title, 'tfbz_movie', $status, $password);
    $meta[$id] = [
        'tfbz_release_date' => $date,
        'tfbz_credits' => is_array($credits)
            ? json_encode(array_map(fn($row) => ['person_id' => $row[0], 'role' => $row[1]], $credits), JSON_PRESERVE_ZERO_FRACTION)
            : '{invalid json}',
    ];
}

function add_shortcode($name, $callback) { $GLOBALS['shortcodes'][$name] = $callback; }
function wp_json_encode($value) { return json_encode($value); }
function is_singular($type) { return $GLOBALS['current']->post_type === $type; }
function get_queried_object() { return $GLOBALS['current']; }
function get_the_title($id) { return $GLOBALS['movies'][$id]->post_title; }
function get_permalink($id) { return 'https://example.test/movies/' . $GLOBALS['movies'][$id]->post_name . '/'; }
function esc_html($value) { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
function esc_url($url) { return strpos($url, 'https://') === 0 ? esc_html($url) : ''; }
function tfbz_dossier_meta($id, $key) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function tfbz_fc_dataset() { return $GLOBALS['legacy_catalogue']; }
function tfbz_fc_name($value) { return strtolower(preg_replace('/[^a-z0-9]/i', '', $value)); }
function sanitize_title($value) { return strtolower(str_replace(' ', '-', $value)); }

function get_term_by($kind, $slug, $taxonomy) {
    if ($kind !== 'slug' || $slug !== 'sample-person') return false;
    return (object) ['slug' => $slug, 'term_id' => $GLOBALS['taxonomy_terms'][$taxonomy]];
}

function get_posts($query) {
    $GLOBALS['queries'][] = $query;
    $catalogue = $query['post_type'] === 'tfbz_person' ? $GLOBALS['people'] : $GLOBALS['movies'];
    $matching = array_filter($catalogue, static function ($post) use ($query) {
        if ($query['post_type'] !== $post->post_type || $query['post_status'] !== $post->post_status || (!$query['has_password'] && $post->post_password !== '')) return false;
        if (isset($query['post__in']) && !in_array($post->ID, $query['post__in'], true)) return false;
        if (isset($query['post_name__in']) && !in_array($post->post_name, $query['post_name__in'], true)) return false;
        if (isset($query['tax_query']) && !in_array($query['tax_query'][0]['terms'][0], $GLOBALS['assignments'][$post->ID] ?? [], true)) return false;
        if (!isset($query['meta_query'])) return true;
        $credits = $GLOBALS['meta'][$post->ID]['tfbz_credits'] ?? '';
        return strpos($credits, $query['meta_query'][0]['value']) !== false
            || strpos($credits, $query['meta_query'][1]['value']) !== false;
    });
    return array_values(array_slice($matching, (($query['paged'] ?? 1) - 1) * $query['posts_per_page'], $query['posts_per_page']));
}

function filmography_check($condition, $name) {
    if (!$condition) {
        fwrite(STDERR, "FAIL $name\n");
        exit(1);
    }
    echo "PASS $name\n";
}

require __DIR__ . '/credits.php';
require __DIR__ . '/filmography.php';

filmography_check($shortcodes === ['tfbz_person_filmography' => 'tfbz_filmography_render'], 'one opt-in person shortcode');
$entries = tfbz_filmography_entries($profile);
filmography_check(array_column($entries, 'id') === [103, 100, 101, 102, 108], 'published films deduplicate and sort by confirmed date, title and ID');
filmography_check(array_values($entries[1]['roles']) === ['Lead actor', 'Writer & director'], 'canonical roles replace equivalent generic taxonomy roles');
filmography_check(tfbz_filmography_taxonomy_covered(['Director and Writer'], 'Director')
    && !tfbz_filmography_taxonomy_covered(['Director of photography'], 'Director'), 'deduplicate a combined film directing credit without conflating cinematography');
filmography_check(array_values($entries[2]['roles']) === ['Actor'] && array_values($entries[3]['roles']) === ['Director'], 'taxonomy-only credits remain available');
filmography_check($wpdb->prepared[1] === ['tfbz_credits', 'tfbz_movie', 'publish', '[{"person_id":12}]', '[{"person_id":"12"}]'], 'native query prepares exact numeric and string JSON IDs');
filmography_check(strpos($wpdb->prepared[0], 'JSON_CONTAINS') !== false && stripos($wpdb->prepared[0], ' LIKE ') === false && !$wpdb->suppressed, 'no SQL substring matching and error settings restored');
$rendered = tfbz_filmography_render();
filmography_check(substr_count($rendered, '/movies/film-100/') === 1 && strpos($rendered, 'Film &lt;A&gt;') !== false && strpos($rendered, 'Writer &amp; director') !== false, 'links and labels render once with escaped data');
filmography_check(strpos($rendered, 'Private Film') === false && strpos($rendered, 'Protected Film') === false && strpos($rendered, 'Broken Film') === false, 'private, password-protected and malformed records stay hidden');

$people[13] = new WP_Post(13, 'sample-person', 'Duplicate Slug', 'tfbz_person');
filmography_check(array_column(tfbz_filmography_entries($profile), 'id') === [103, 100, 108], 'ambiguous profile slug leaves exact structured IDs available');
unset($people[13]);

$wpdb->force_fallback = true;
for ($id = 200; $id <= 305; $id++) {
    $movies[$id] = new WP_Post($id, 'fixture-' . $id, 'Fixture ' . $id, 'tfbz_movie');
    $meta[$id]['tfbz_credits'] = json_encode([['person_id' => 312, 'role' => 'Actor']]);
}
$meta[305]['tfbz_credits'] = json_encode([['person_id' => 12, 'role' => 'Actor']]);
$movies[306] = new WP_Post(306, 'fixture-306', 'Fixture 306', 'tfbz_movie');
$meta[306]['tfbz_credits'] = '[{"person_id":"1\u0032","role":"Director"}]';
$queries = [];
$entries = tfbz_filmography_entries($profile);
filmography_check(array_column($entries, 'id') === [103, 100, 101, 102, 305, 306, 108], 'exact portable fallback reads beyond the first 100 candidates and preserves escaped digits');
filmography_check(max(array_column($queries, 'posts_per_page')) === 100 && !$wpdb->suppressed, 'portable query batches stay bounded after native errors');

$legacy_catalogue = [
    100 => ['title' => 'Film <A>', 'rows' => [['Cast', 'Sample Person']]],
    104 => ['title' => 'Film E', 'rows' => [['Screenwriter', 'Sample Person'], ['Cast', 'Sample, Person']]],
    105 => ['title' => 'Private Film', 'rows' => [['Cast', 'Sample Person']]],
    106 => ['title' => 'Protected Film', 'rows' => [['Cast', 'Sample Person']]],
    107 => ['title' => 'Wrong Film Title', 'rows' => [['Cast', 'Sample Person']]],
];
$existing = tfbz_filmography_existing_roles($profile, 'sample-person', [100 => ['Lead actor']]);
filmography_check($existing === [104 => ['screenwriter' => 'Screenwriter']], 'restore only exact public film and profile matches from the installed credits catalogue');

$current = $movies[100];
filmography_check(tfbz_filmography_render() === '', 'shortcode stays inert on movie and generic pages');
$current = new WP_Post(12, 'sample-person', 'Sample Person', 'tfbz_person', 'draft');
filmography_check(tfbz_filmography_render() === '', 'shortcode stays inert for unpublished profiles');
$current = new WP_Post(800, 'other-person', 'Other Person', 'tfbz_person');
filmography_check(strpos(tfbz_filmography_render(), 'No verified film credits are linked yet.') !== false, 'empty exact filmography reports the evidence gap honestly');
