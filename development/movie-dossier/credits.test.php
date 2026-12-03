<?php
// Standalone renderer contract test. Fixtures never come from the live site.
define('ABSPATH', __DIR__);

function person_fixture($id, $slug, $title, $extra = []) {
    return (object) ($extra + [
        'ID' => $id,
        'post_name' => $slug,
        'post_title' => $title,
        'post_type' => 'tfbz_person',
        'post_status' => 'publish',
        'post_password' => '',
    ]);
}

$people = [
    1 => person_fixture(1, 'sameera-example', 'Sameera Example'),
    2 => person_fixture(2, 'example-director', 'Example <Director>'),
    3 => person_fixture(3, 'draft-cameo', 'Draft Cameo', ['post_status' => 'draft']),
    4 => person_fixture(4, 'shared-actor', 'First Profile'),
    5 => person_fixture(5, 'shared-actor', 'Second Profile'),
    6 => person_fixture(6, 'known-actor', 'Known Actor'),
    7 => person_fixture(7, 'example-director-other', 'Example Director Other'),
    8 => person_fixture(8, 'protected-person', 'Protected Person', ['post_password' => 'fixture']),
];
$terms = [
    'tfbz_film_actor' => [
        (object) ['slug' => 'sameera-example', 'name' => 'Sameera Example'],
        (object) ['slug' => 'known-actor', 'name' => 'Known Actor'],
        (object) ['slug' => 'draft-cameo', 'name' => 'Cast listing with draft profile'],
        (object) ['slug' => 'shared-actor', 'name' => 'Shared Actor'],
    ],
    'tfbz_film_director' => [
        (object) ['slug' => 'example-director', 'name' => 'Example Director'],
        (object) ['slug' => 'example-director-unlinked', 'name' => 'Unlinked Director'],
    ],
];
$images = [101 => 'image/jpeg', 102 => 'image/webp', 106 => 'application/pdf'];
$thumbnails = [1 => 101, 2 => 102, 6 => 106];
$clearances = [];
$queries = [];
$credits = json_encode([
    ['person_id' => 1, 'role' => 'Lead actor'],
    ['person_id' => '1', 'role' => 'Lead actor'],
    ['person_id' => 1, 'role' => 'Producer'],
    ['person_id' => 1, 'role' => 'Screenwriter'],
    ['person_id' => 2, 'role' => 'Writer & director'],
    ['person_id' => 3, 'role' => 'Cameo'],
    ['person_id' => 8, 'role' => 'Composer'],
    ['person_id' => 99, 'role' => 'Director'],
    ['person_id' => '7text', 'role' => 'Actor'],
    ['person_id' => -7, 'role' => 'Actor'],
]);

function esc_html($value) { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
function esc_url($url) { return esc_html(esc_url_raw($url)); }
function esc_url_raw($url) { return strpos($url, 'https://') === 0 ? $url : ''; }
function home_url($path) { return 'https://example.test' . $path; }
function add_query_arg($key, $value, $url) { return $url . '?' . $key . '=' . $value; }
function tfbz_dossier_meta($id, $key) { return $GLOBALS['credits']; }
function tfbz_dossier_pending($reason) { return '<p>Pending: ' . esc_html($reason) . '</p>'; }
function get_the_terms($id, $taxonomy) { return $GLOBALS['terms'][$taxonomy] ?? false; }
function get_the_title($id) { return $GLOBALS['people'][$id]->post_title ?? ''; }
function get_permalink($id) { return 'https://example.test/people/' . $GLOBALS['people'][is_object($id) ? $id->ID : $id]->post_name . '/'; }
function wp_parse_url($url, $part = -1) { return parse_url($url, $part); }
function get_post_thumbnail_id($pid) { return $GLOBALS['thumbnails'][$pid] ?? 0; }
function wp_get_attachment_image_url($id, $size) { return 'https://example.test/media/' . $id . '-' . $size . '.jpg'; }
function tfbz_dossier_artwork_credit($pid, $kind, $url) {
    return $pid === 1 && $kind === 'portrait' && $url === 'https://example.test/media/101-full.jpg' ? '<a href="https://example.test/portrait-source">Fixture credit</a>' : '';
}

function tfbz_dossier_cleared($pid, $kind, $url) {
    $GLOBALS['clearances'][] = [$pid, $kind, $url];
    return $pid === 1 && $kind === 'portrait' && $url === 'https://example.test/media/101-full.jpg';
}

function get_posts($query) {
    $GLOBALS['queries'][] = $query;
    if ($query['post_type'] === 'attachment') {
        return array_map(
            fn($id) => (object) ['ID' => $id],
            array_values(array_filter($query['post__in'], fn($id) => strpos($GLOBALS['images'][$id], 'image/') === 0))
        );
    }
    return array_slice(array_values(array_filter($GLOBALS['people'], static function ($person) use ($query) {
        if ($person->post_type !== $query['post_type'] || $person->post_status !== $query['post_status']) return false;
        if (!$query['has_password'] && $person->post_password !== '') return false;
        return isset($query['post__in'])
            ? in_array($person->ID, $query['post__in'], true)
            : in_array($person->post_name, $query['post_name__in'], true);
    })), 0, $query['posts_per_page']);
}

function credit_check($condition, $name) {
    if (!$condition) {
        fwrite(STDERR, "FAIL $name\n");
        exit(1);
    }
    echo "PASS $name\n";
}

require __DIR__ . '/credits.php';

$html = tfbz_dossier_credits(10);
credit_check(strpos($html, '<h3>Cast</h3>') !== false && strpos($html, '<h3>Crew</h3>') !== false, 'cast and crew render in separate groups');
credit_check(substr_count($html, '/people/sameera-example/') === 2 && substr_count($html, '>Lead actor<') === 1 && strpos($html, '>Producer · Screenwriter<') !== false, 'group roles on one card per person in each section');
credit_check(strpos($html, '<img class="cd-credit-avatar" loading="lazy" decoding="async" width="64" height="64" src="https://example.test/media/101-full.jpg"') !== false, 'only the approved image URL renders and it loads lazily');
credit_check(strpos($html, '/media/101-thumbnail.jpg') === false && strpos($html, '/media/102-') === false && strpos($html, '/media/106-') === false, 'unapproved renditions and a non-image attachment are withheld');
credit_check(strpos($html, '<summary>Portrait sources</summary>') !== false && substr_count($html, 'Fixture credit') === 1, 'one approved attribution outside the profile links');
credit_check(substr_count($html, 'cd-credit-initials') >= 3, 'initials cover missing or uncleared headshots');
credit_check(strpos($html, 'Example &lt;Director&gt;') !== false && strpos($html, 'Writer &amp; director') !== false, 'names and roles are escaped');
credit_check(strpos($html, '/people/draft-cameo/') === false && strpos($html, 'Protected Person') === false && strpos($html, 'Example Director Other') === false, 'draft, protected and malformed identity references are excluded');
credit_check(strpos($html, '/people/known-actor/') !== false && strpos($html, '/people/shared-actor/') === false, 'an exact unique taxonomy slug can reach a profile, ambiguous slugs cannot');
credit_check(strpos($html, '/movies/?tfbz_actor=shared-actor') !== false && strpos($html, '/movies/?tfbz_director=example-director-unlinked') !== false && substr_count($html, '>Browse films<') === 3, 'unlinked terms lead to accurately labelled directory filters');
credit_check(count($queries) === 3 && count($clearances) === 6, 'profiles, exact-slug matches and attachments are queried in bounded batches');
credit_check(tfbz_dossier_credit_initials('శ్రీ దేవి') === 'శ్రీదే', 'initials retain combining marks in Telugu');
credit_check(tfbz_dossier_credit_group('Presenter') === 'Crew' && tfbz_dossier_credit_group('Actor as a presenter') === 'Cast', 'keep a film presenter credit in crew and cast role labels in cast');
if (class_exists('DOMDocument')) {
    $legacy = '<section class="tfbz-film-credits"><h2>Cast &amp; crew</h2><ul>'
        . '<li><a href="https://example.test/people/sameera-example/"><span class="tfbz-credit-name">Sameera</span></a></li>'
        . '<li><a href="https://example.test/people/sameera-example/"><img src="https://example.test/legacy.jpg" alt=""><span class="tfbz-credit-name">Existing</span></a></li>'
        . '<li><a href="https://another.test/people/sameera-example/"><span class="tfbz-credit-name">Different website</span></a></li></ul></section>';
    $restored = tfbz_dossier_existing_portraits($legacy);
    credit_check(str_contains($restored, '<section class="tfbz-film-credits">') && str_contains($restored, 'Sameera</span></a>'),
        'retain the existing credit section while adding an approved image to a name-only card');
    credit_check(substr_count($restored, '101-full.jpg') === 1 && substr_count($restored, 'legacy.jpg') === 1
        && str_contains($restored, 'Additional portrait sources'), 'keep the existing image and credit only the one approved local addition');
}

$credits = '{malformed';
$terms = [];
$queries = [];
credit_check(stripos(tfbz_dossier_credits(11), 'awaiting verification') !== false, 'invalid JSON without taxonomy stays pending');
credit_check(!$queries, 'empty credit inputs issue no profile or media query');
