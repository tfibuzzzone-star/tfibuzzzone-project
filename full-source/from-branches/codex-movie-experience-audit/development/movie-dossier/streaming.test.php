<?php

// Standalone contract tests. Run with php development/movie-dossier/streaming.test.php.
define('ABSPATH', __DIR__);

class WP_Post {
    public function __construct(
        public int $ID,
        public string $post_name,
        public string $post_title,
        public string $post_status = 'publish',
        public string $post_type = 'tfbz_movie',
        public string $post_password = ''
    ) {
    }
}

function get_post(int $id): ?WP_Post {
    return $GLOBALS['posts'][$id] ?? null;
}

function get_posts(array $query): array {
    $GLOBALS['streaming_queries'][] = $query;
    $matches = [];
    foreach ($query['post__in'] as $id) {
        $post = $GLOBALS['posts'][$id] ?? null;
        if ($post && $post->post_type === $query['post_type'] && $post->post_status === $query['post_status'] && $post->post_password === '') {
            $matches[] = $post;
        }
    }
    return $matches;
}

function get_permalink(WP_Post $post): string {
    return 'https://fixture.test/movies/' . $post->post_name . '/';
}

function get_the_title(WP_Post $post): string {
    return $post->post_title;
}

function home_url(string $path): string {
    return 'https://fixture.test' . $path;
}

function wp_parse_url(string $url, int $part = -1) {
    return parse_url($url, $part);
}

function add_query_arg(array $filters, string $url): string {
    return $url.(strpos($url,'?') === false ? '?' : '&').http_build_query($filters);
}

function tfbz_dossier_meta(int $id, string $key): string {
    return $GLOBALS['movie_meta'][$id][$key] ?? '';
}

function esc_html(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
}

function esc_attr(string $value): string {
    return esc_html($value);
}

function esc_url(string $value): string {
    return esc_html($value);
}

function sanitize_text_field(string $value): string {
    return trim(strip_tags($value));
}

function wp_unslash(string $value): string {
    return stripslashes($value);
}

function remove_accents(string $value): string {
    return $value;
}

function wp_unique_id(string $prefix): string {
    static $counter = 0;
    return $prefix . ++$counter;
}

function add_action(string $event, string $callback): void {
    $GLOBALS['actions'][$event] = $callback;
}

function add_shortcode(string $tag, string $callback): void {
    $GLOBALS['shortcodes'][$tag] = $callback;
}

function check_streaming(bool $condition, string $name): void {
    if (!$condition) {
        fwrite(STDERR, "FAIL $name\n");
        exit(1);
    }
    echo "PASS $name\n";
}

require __DIR__ . '/streaming.php';

$GLOBALS['actions']['init']();
check_streaming($GLOBALS['shortcodes']['tfbz_verified_streaming'] === 'tfbz_verified_streaming', 'register the hub shortcode');

$GLOBALS['posts'] = [
    1098 => new WP_Post(1098, 'mana-shankara-vara-prasad-garu-2026', 'Mana Shankara Vara Prasad Garu (2026)'),
    1629 => new WP_Post(1629, 'keedaa-cola-2023', 'Keedaa Cola <2023>'),
    589 => new WP_Post(589, 'court-state-vs-a-nobody-2025', 'Court: State vs a Nobody'),
    243 => new WP_Post(243, 'hanu-man-2024', 'Hanu-Man', 'draft'),
    1732 => new WP_Post(1732, 'sammathame-2022', 'Sammathame', post_password: 'fixture'),
];

$bundle = tfbz_streaming_catalog();
foreach ($bundle as $listing) {
    foreach ($listing['providers'] as [$provider, $url]) {
        check_streaming(tfbz_streaming_official_url($provider, $url), 'accept seed link for ' . $url);
    }
}

foreach ([
    'http://www.aha.video/movie/keedaa-cola',
    'https://www.aha.video.example/movie/keedaa-cola',
    'https://www.aha.video@example.test/movie/keedaa-cola',
    'https://example.test@www.aha.video/movie/keedaa-cola',
    'https://www.aha.video:444/movie/keedaa-cola',
    'https://www.aha.video/movie/keedaa-cola?continue=https://example.test',
    'https://www.aha.video/movie/keedaa-cola#malformed',
    'https://www.aha.video/trailer/keedaa-cola',
] as $unsafe) {
    check_streaming(!tfbz_streaming_official_url('aha', $unsafe), 'reject an unsupported provider URL');
}
check_streaming(!tfbz_streaming_official_url('ZEE5', $bundle[1629]['providers'][0][1]), 'match a provider name to its own host');

$dossier = tfbz_dossier_streaming(1098);
check_streaming(str_contains($dossier, 'https://www.zee5.com/movies/details/mana-shankara-vara-prasad-garu/0-0-1z5904059'), 'render the provider link for the matching film');
check_streaming(str_contains($dossier, '<time datetime="2026-12-02">2 Dec 2026</time>'), 'render the source check date');
check_streaming(str_contains($dossier, 'href="https://fixture.test/streaming-now/"'), 'link the dossier to the canonical hub');
check_streaming(str_contains($dossier, 'Storefront unspecified') && !str_contains($dossier, 'India storefront'), 'do not infer country scope');

$empty = tfbz_dossier_streaming(999);
check_streaming(str_contains($empty, 'No verified streaming link is listed for this film.'), 'describe missing evidence without claiming unavailability');
check_streaming(!str_contains($empty, 'href="https://www.'), 'avoid a provider link for an unverified title');
$GLOBALS['movie_meta'][1098]['tfbz_ott_status'] = 'Premiere notes <dated archive>';
check_streaming(str_contains(tfbz_dossier_streaming(1098), '<summary>Previous streaming notes</summary><p>Premiere notes &lt;dated archive&gt;</p>'), 'preserve and escape the previously published streaming note');
check_streaming(tfbz_streaming_provider_links([['aha', $bundle[1629]['providers'][0][1], '', '2026-02-31']]) === '', 'reject impossible source check dates');

$GLOBALS['streaming_queries'] = [];
$hub = $GLOBALS['shortcodes']['tfbz_verified_streaming']();
check_streaming(count($GLOBALS['streaming_queries']) === 1 && $GLOBALS['streaming_queries'][0]['post__in'] === array_keys($bundle), 'batch the public catalogue query in registry order');
check_streaming(str_contains($hub, 'href="https://fixture.test/movies/keedaa-cola-2023/"'), 'link the hub to movie dossiers');
check_streaming(str_contains($hub, 'Keedaa Cola &lt;2023&gt;'), 'escape titles rendered from WordPress');
check_streaming(str_contains($hub, 'India storefront'), 'label the explicitly localized provider page');
check_streaming(!str_contains($hub, 'hanu-man-2024') && !str_contains($hub, 'sammathame-2022'), 'exclude draft and password-protected films');
check_streaming(str_contains($hub, 'href="https://fixture.test/ott/"'), 'link the hub to OTT editorial coverage');

$_GET = ['tfbz_watch_provider' => 'aha', 'tfbz_watch_q' => 'KEEDAA'];
$filtered = tfbz_verified_streaming();
check_streaming(str_contains($filtered, '1 film') && str_contains($filtered, 'Keedaa Cola'), 'combine title and provider filters');
check_streaming(!str_contains($filtered, '/title/81950906') && !str_contains($filtered, '/0-0-1z5904059'), 'exclude provider links outside the selected service');
check_streaming(str_contains($filtered, 'value="aha" selected') && str_contains($filtered, 'value="KEEDAA"') && str_contains($filtered, 'Clear filters'), 'keep active filter values and provide a reset');
$_GET = ['tfbz_watch_provider' => 'netflix', 'tfbz_watch_q' => 'Keedaa'];
check_streaming(str_contains(tfbz_verified_streaming(), 'No films match these filters.'), 'explain a valid combination with zero results');
$_GET = ['tfbz_watch_provider' => 'https://example.test', 'tfbz_watch_q' => ['Keedaa']];
check_streaming(str_contains(tfbz_verified_streaming(), '3 films'), 'ignore invalid provider names and non-scalar search queries');
$_GET = ['tfbz_watch_market' => 'in', 'tfbz_watch_provider' => 'netflix', 'tfbz_watch_q' => 'COURT'];
$market_hub = tfbz_verified_streaming();
check_streaming(str_contains($market_hub, '1 film with checked listings') && str_contains($market_hub, '/court-state-vs-a-nobody-2025/?tfbz_watch_market=in&amp;tfbz_watch_provider=netflix#cd-watch'), 'combine storefront, provider and title and pass the market and provider to the film');
check_streaming(!str_contains($market_hub, 'www.aha.video') && !str_contains($market_hub, 'www.zee5.com'), 'keep unscoped listings out of selected storefronts');
check_streaming(str_contains(tfbz_dossier_streaming(589), '/streaming-now/?tfbz_watch_market=in'), 'pass the market back to the streaming guide');
check_streaming(!str_contains(tfbz_dossier_streaming(1629), 'www.aha.video'), 'keep an unscoped film listing out of a selected storefront');
$_GET = ['tfbz_watch_market' => 'us'];
$GLOBALS['streaming_queries'] = [];
check_streaming(str_contains(tfbz_verified_streaming(), 'No films match these filters.') && !str_contains(tfbz_dossier_streaming(589), '81950906'), 'never borrow an India listing for a United States request');
check_streaming(!$GLOBALS['streaming_queries'], 'skip the post query when no verified offer matches');
$_GET = ['tfbz_watch_market' => ['in']];
check_streaming(str_contains(tfbz_verified_streaming(), '3 films with checked listings'), 'ignore a non-scalar market parameter');
check_streaming(tfbz_streaming_provider_links([['Netflix', 'https://www.netflix.com/in/title/81950906', '', '2026-12-02', 'us']]) === '', 'reject a Netflix market whose URL contradicts the declared storefront');
check_streaming(tfbz_streaming_provider_links([['Netflix', 'https://www.netflix.com/sg/title/81950906', '', '2026-12-02']]) === '', 'reject a scoped Netflix URL without its storefront');

$_GET = ['tfbz_watch_market' => 'in', 'tfbz_watch_provider' => 'netflix', 'tfbz_watch_audio' => 'te-original'];
$query = 'tfbz_watch_market=in&amp;tfbz_watch_audio=te-original&amp;tfbz_watch_provider=netflix';
$audio_hub = tfbz_verified_streaming();
check_streaming(str_contains($audio_hub, '1 film with checked listings') && str_contains($audio_hub, 'Audio: Telugu (original)') && !str_contains($audio_hub, 'Keedaa Cola'), 'match sourced original audio independently of notes and the film language');
check_streaming(str_contains($audio_hub, '?'.$query.'#cd-watch') && str_contains($audio_hub, 'value="te-original" selected'), 'pass all viewing filters to the film');
$audio_dossier = tfbz_dossier_streaming(589);
check_streaming(str_contains($audio_dossier, 'name="tfbz_watch_audio" value="te-original"') && str_contains($audio_dossier, 'name="tfbz_watch_provider" value="netflix"'), 'keep audio and provider during film storefront changes');
check_streaming(str_contains($audio_dossier, '/streaming-now/?'.$query) && str_contains($audio_dossier, 'Show all checked listings'), 'return to the guides filters and let viewers reset');
check_streaming(str_contains(esc_url(tfbz_streaming_guide_url($_GET)), '/streaming-now/?'.$query), 'keep filters on the trailer guide link');

$multilingual = $bundle[1280]['providers'];
check_streaming(str_contains(tfbz_streaming_provider_links($multilingual, '', 'Prime Video', 'ta'), 'Audio: Telugu, Tamil'), 'match and display an offer with multiple confirmed tracks');
check_streaming(tfbz_streaming_provider_links($multilingual, '', 'Prime Video', 'te-original') === '', 'require an explicit original designation');
check_streaming(tfbz_streaming_provider_links($bundle[596]['providers'], '', '', 'ta') === '', 'do not borrow a track from a separate provider edition');
$offers = array_merge($bundle[589]['providers'], $multilingual);
check_streaming(tfbz_streaming_provider_links($offers, 'in', '', 'ta') === '', 'match audio and storefront on the same offer');
check_streaming(tfbz_streaming_provider_links($bundle[1629]['providers'], '', '', 'te') === '', 'exclude a title whose offer lacks audio evidence');
check_streaming(str_contains(tfbz_streaming_provider_links($bundle[236]['providers'], 'in', 'Netflix', 'en'), 'Reloaded Version'), 'label a matching provider edition');
$_GET = ['tfbz_watch_audio' => ['te']];
check_streaming(str_contains(tfbz_verified_streaming(), '3 films with checked listings'), 'ignore a non-scalar audio parameter');
$_GET = [];

$GLOBALS['posts'][1629]->post_name = 'unrelated-record';
check_streaming(!str_contains(tfbz_dossier_streaming(1629), 'www.aha.video'), 'avoid linking a mismatched WordPress record');
$GLOBALS['posts'][589]->post_type = 'page';
check_streaming(!str_contains(tfbz_verified_streaming(), '81950906'), 'exclude a non-movie record from the hub');
$GLOBALS['posts'] = [];
check_streaming(str_contains(tfbz_verified_streaming(), 'Verified streaming links will appear here'), 'handle an empty public registry');
