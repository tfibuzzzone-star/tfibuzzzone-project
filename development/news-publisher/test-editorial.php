<?php
declare(strict_types=1);

define( 'ABSPATH', __DIR__ );
define( 'TFBZ_EDITORIAL_OPENAI_KEY', 'fixture-only' );
define( 'TFBZ_EDITORIAL_OPENAI_MODEL', 'fixture-model' );
define( 'TFBZ_EDITORIAL_CLEARED_MEDIA', array( 70 ) );

class WP_Error {
	private $code;
	public function __construct( $code ) { $this->code = $code; }
	public function get_error_code() { return $this->code; }
}
function add_action() {}
function get_option( $key, $default = false ) { return $GLOBALS['newsroom_options'][ $key ] ?? $default; }
function is_wp_error( $value ) { return $value instanceof WP_Error; }
function wp_parse_url( $url, $component = -1 ) { return parse_url( $url, $component ); }
function wp_strip_all_tags( $html ) { return strip_tags( $html ); }
function wp_kses( $html, $tags ) { return strip_tags( $html, '<' . implode( '><', array_keys( $tags ) ) . '>' ); }
function esc_html( $text ) { return htmlspecialchars( $text, ENT_QUOTES, 'UTF-8' ); }
function esc_url( $url ) { return $url; }
function wp_json_encode( $value ) { return json_encode( $value, JSON_THROW_ON_ERROR ); }
function wp_remote_post( $url, $request ) {
	$GLOBALS['provider_calls'] = 1 + ( $GLOBALS['provider_calls'] ?? 0 );
	if ( isset( $GLOBALS['provider_error'] ) ) {
		return array( 'status' => $GLOBALS['provider_error'], 'body' => '{}' );
	}
	$payload = json_decode( $request['body'], true );
	$checking = false !== strpos( $payload['messages'][0]['content'], 'second editorial check' );
	if ( ! $checking ) {
		expect_editorial( true, false !== strpos( $payload['messages'][0]['content'], 'Senior Entertainment Editor at TFIBuzzZone' ), 'Canonical prompt loaded' );
	}
	expect_editorial( 'json_object', $payload['response_format']['type'], 'Model JSON output requested' );
	return array( 'status' => 200, 'body' => wp_json_encode( array( 'choices' => array(
		array( 'finish_reason' => 'stop', 'message' => array( 'content' => $checking ? $GLOBALS['verification_output'] : $GLOBALS['model_output'] ) ),
	) ) ) );
}
function wp_safe_remote_get( $url ) { return $GLOBALS['source_responses'][ $url ] ?? array( 'status' => 404, 'body' => '' ); }
function wp_remote_retrieve_response_code( $response ) { return $response['status']; }
function wp_remote_retrieve_body( $response ) { return $response['body']; }
function get_category_by_slug( $slug ) { return (object) array( 'term_id' => 31 ); }
function user_can( $user, $capability ) { return 7 === $user && in_array( $capability, array( 'edit_posts', 'publish_posts' ), true ); }
function get_post_type( $id ) { return 12 === $id ? 'tfbz_person' : 'post'; }
function get_post_status( $id ) { return 12 === $id ? 'publish' : $GLOBALS['written']['post_status']; }
function get_post_thumbnail_id( $id ) { return 12 === $id ? 70 : ( $GLOBALS['set_thumbnail'][1] ?? 0 ); }
function wp_attachment_is_image( $id ) { return 70 === $id; }
function get_post_meta() { return ''; }
function add_option() { return true; }
function delete_option() {}
function get_current_user_id() { return 6; }
function wp_set_current_user( $id ) { $GLOBALS['current'] = $id; }
function get_posts() { return $GLOBALS['duplicates'] ?? array(); }
function wp_slash( $post ) { return $post; }
function wp_insert_post( $post ) { $GLOBALS['written'] = $post; return 55; }
function set_post_thumbnail( $id, $media ) { $GLOBALS['set_thumbnail'] = array( $id, $media ); return true; }
function get_post( $id ) { return (object) $GLOBALS['written']; }
function wp_publish_post( $post ) { $GLOBALS['written']['post_status'] = 'publish'; }
function get_permalink( $id ) { return 'https://example.test/?p=' . $id; }
function get_preview_post_link( $id ) { return 'https://example.test/?p=' . $id . '&preview=true'; }

require __DIR__ . '/tfbz-official-news/editorial.php';
require __DIR__ . '/tfbz-official-news/settings.php';
require __DIR__ . '/tfbz-official-news/artwork.php';
require __DIR__ . '/tfbz-official-news/drafts.php';
require __DIR__ . '/tfbz-official-news/second-hand.php';
require __DIR__ . '/tfbz-official-news/templates.php';
require __DIR__ . '/tfbz-official-news/catalog-events.php';

function expect_editorial( $expected, $actual, string $label ): void {
	if ( $expected !== $actual ) {
		throw new RuntimeException( $label . ': ' . var_export( $actual, true ) );
	}
}

$brief = array(
	'event_id' => 'editorial-fixture-2026', 'title' => 'Example Film', 'year' => 2026,
	'category' => 'Telugu Cinema', 'media_type' => 'movie', 'is_second_hand' => true,
	'newly_announced' => true, 'lead_person_id' => 12,
	'evidence' => 'Example Film will open on 12 December 2026, with a Telugu theatrical launch, according to Example Trade.',
	'sources' => array( array( 'name' => 'Example Trade', 'url' => 'https://example-trade.test/release' ) ),
);
$model = array(
	'status' => 'PUBLISH', 'headline' => 'Example Film sets a December release',
	'subheadline' => 'The film will reach cinemas in December with a Telugu theatrical launch set for the twelfth.',
	'tmdb_search_query' => 'Example Film', 'media_type' => 'movie', 'category' => 'Telugu Cinema',
	'is_second_hand' => true, 'sources' => $brief['sources'],
	'article_body_html' => '<p>Example Film will open in Telugu cinemas on 12 December 2026.</p>',
);

$model_output = '{"status":"ABORT","reason":"Insufficient verified facts"}';
expect_editorial( 'editorial_aborted', tfbz_editorial_run( $brief, 7, false )['status'], 'Abort parsed' );
expect_editorial( false, isset( $GLOBALS['written'] ) || isset( $GLOBALS['set_thumbnail'] ), 'Abort touches neither posts nor media' );
expect_editorial( 'editorial_invalid_json', tfbz_editorial_parse( ' `not JSON` ', $brief )->get_error_code(), 'JSON only' );
expect_editorial( 'editorial_invalid_contract', tfbz_editorial_parse( wp_json_encode( array_diff_key( $model, array( 'media_type' => true ) ) ), $brief )->get_error_code(), 'Missing required field blocked' );
$leak = array_replace( $model, array( 'article_body_html' => '<p>According to Example <em>Trade</em>, the film opens soon.</p>' ) );
expect_editorial( 'editorial_source_in_copy', tfbz_editorial_parse( wp_json_encode( $leak ), $brief )->get_error_code(), 'Attribution hidden across tags blocked' );
$false_date = array_replace( $model, array( 'article_body_html' => '<p>Example Film opens on 29 December 2026.</p>' ) );
expect_editorial( 'editorial_unverified_number', tfbz_editorial_parse( wp_json_encode( $false_date ), $brief )->get_error_code(), 'Unsourced number blocked' );
$forged = array_replace( $model, array( 'sources' => array( array( 'name' => 'Other', 'url' => 'https://other.test/' ) ) ) );
expect_editorial( 'editorial_unverified_source', tfbz_editorial_parse( wp_json_encode( $forged ), $brief )->get_error_code(), 'Invented source blocked' );

$match = array( 'title' => 'Example Film', 'release_date' => '2026-12-12', 'backdrop_path' => '/frame.jpg', 'poster_path' => '/poster.jpg' );
expect_editorial( 'https://image.tmdb.org/t/p/w1280/frame.jpg', tfbz_editorial_select_image( array( $match ), $brief ), 'Backdrop preferred' );
expect_editorial( 'https://image.tmdb.org/t/p/w780/poster.jpg', tfbz_editorial_select_image( array( array_replace( $match, array( 'backdrop_path' => '' ) ) ), $brief ), 'Poster fallback' );
expect_editorial( null, tfbz_editorial_select_image( array( $match, $match ), $brief ), 'Ambiguity rejected' );
expect_editorial( null, tfbz_editorial_select_image( array( array_replace( $match, array( 'release_date' => '2025-12-12' ) ) ), $brief ), 'Wrong-year movie rejected' );
$tv = array_replace( $brief, array( 'media_type' => 'tv' ) );
expect_editorial( 'https://image.tmdb.org/t/p/w780/series.jpg', tfbz_editorial_select_image( array( array( 'name' => 'Example Film', 'first_air_date' => '2026-01-02', 'poster_path' => '/series.jpg' ) ), $tv ), 'TV uses series date and names' );

$model_output = wp_json_encode( $model );
expect_editorial( 'would_create_draft', tfbz_editorial_run( $brief, 7, true )['status'], 'Preview succeeded' );
expect_editorial( false, isset( $GLOBALS['written'] ), 'Preview is read-only' );
$outcome = tfbz_editorial_run( $brief, 7, false );
expect_editorial( 'draft_created', $outcome['status'], 'Creates one draft' );
expect_editorial( 'draft', $GLOBALS['written']['post_status'], 'Never promotes to public' );
expect_editorial( array( 55, 70 ), $GLOBALS['set_thumbnail'], 'Cleared lead portrait reused' );
expect_editorial( 6, $GLOBALS['current'], 'WordPress user restored' );
expect_editorial( true, false !== strpos( $GLOBALS['written']['post_content'], '<summary style="cursor: pointer; font-weight: 600; list-style: none;">Source +</summary>' ), 'Collapsed Source + appended' );
expect_editorial( false, false !== strpos( $GLOBALS['written']['post_content'], '<details open' ), 'Drawer stays collapsed' );
$GLOBALS['duplicates'] = array( 55 );
expect_editorial( 'already_covered', tfbz_editorial_run( $brief, 7, false )['status'], 'Already staged event skipped' );
unset( $GLOBALS['duplicates'], $GLOBALS['written'], $GLOBALS['set_thumbnail'] );
$official_brief = array_replace( $brief, array( 'is_second_hand' => false ) );
$model_output = wp_json_encode( array_replace( $model, array( 'is_second_hand' => false ) ) );
$verification_output = '{"approved":false}';
expect_editorial( 'editorial_release_not_verified', tfbz_editorial_run( $official_brief, 7, false, true )['status'], 'Unverified generated claims stop public release' );
expect_editorial( false, isset( $GLOBALS['written'] ), 'Rejected release creates no draft' );
$verification_output = '{"approved":true}';
expect_editorial( 'editorial_no_cleared_artwork', tfbz_editorial_run( array_replace( $official_brief, array( 'newly_announced' => false ) ), 7, false, true )['status'], 'Missing cleared artwork stops public release' );
expect_editorial( 'would_publish', tfbz_editorial_run( $official_brief, 7, true, true )['status'], 'Public release preview verifies without writing' );
expect_editorial( false, isset( $GLOBALS['written'] ), 'Public release preview does not write' );
expect_editorial( 'published', tfbz_editorial_run( $official_brief, 7, false, true )['status'], 'Verified official revision publishes directly' );
expect_editorial( 'publish', $GLOBALS['written']['post_status'], 'WordPress post is public' );
expect_editorial( false, strpos( $GLOBALS['written']['post_content'], '>Source +</summary>' ), 'Published first-hand story has direct attribution' );
$model_output = wp_json_encode( $model );
unset( $GLOBALS['written'], $GLOBALS['set_thumbnail'] );
expect_editorial( 'editorial_independent_sources_required', tfbz_editorial_run( $brief, 7, false, true )['status'], 'Second-hand brief without independent proof stays unpublished' );
$quote = 'Example Film will open on 12 December 2026, with a Telugu theatrical launch.';
$brief['verification_sources'] = array( array( 'name' => 'Example Studio', 'url' => 'https://example-studio.test/announce', 'quote' => $quote ) );
expect_editorial( 'editorial_corroboration_unverified', tfbz_editorial_run( $brief, 7, false, true )['status'], 'Unreachable corroboration prevents publishing' );
$GLOBALS['source_responses']['https://example-studio.test/announce'] = array( 'status' => 200, 'body' => '<p>' . $quote . '</p>' );
$verification_output = '{"approved":false}';
expect_editorial( 'editorial_release_not_verified', tfbz_editorial_run( $brief, 7, false, true )['status'], 'Corroborated report vetoed by fact check' );
expect_editorial( false, isset( $GLOBALS['written'] ), 'Vetoed report creates no draft' );
$verification_output = '{"approved":true}';
expect_editorial( 'published', tfbz_editorial_run( $brief, 7, false, true )['status'], 'Verified second-hand story publishes directly' );
expect_editorial( 'publish', $GLOBALS['written']['post_status'], 'Second-hand story is public' );
list( $copy, $drawer ) = explode( '<details class="tfi-source-drawer"', $GLOBALS['written']['post_content'], 2 );
expect_editorial( false, strpos( $copy, 'Example Trade' ), 'Third-party source absent from published main copy' );
expect_editorial( true, false !== strpos( $drawer, 'Example Trade' ) && false !== strpos( $drawer, 'Example Studio' ), 'Collapsed drawer retains report and corroborating sources' );
echo "Editorial contract, abort, artwork selection, and draft checks passed.\n";

$currency = array(
	'category' => 'Box Office', 'headline' => 'Example Film grosses ₹ 42.5 Crore',
	'subheadline' => 'The film added $ 2.4 Million overseas.',
	'article_body_html' => '<p>Example Film reached ₹ 42.5 Crore in India and $ 2.4 Million overseas.</p>',
);
expect_editorial( true, tfbz_editorial_currency_valid( $currency ), 'Exact crore and million formats pass' );
expect_editorial( false, tfbz_editorial_currency_valid( array_replace( $currency, array( 'subheadline' => 'The film added $850K overseas.' ) ) ), 'USD shorthand is rejected' );
expect_editorial( false, tfbz_editorial_currency_valid( array_replace( $currency, array( 'article_body_html' => '<p>The film reached INR 42.5 crore.</p>' ) ) ), 'INR aliases are rejected' );
expect_editorial( false, tfbz_editorial_currency_valid( array_replace( $currency, array( 'headline' => 'Example Film grosses ₹ 42.5 Crores' ) ) ), 'Pluralized unit rejected' );
expect_editorial( true, tfbz_editorial_currency_valid( array_replace( $currency, array( 'subheadline' => 'The film added $ 0.85 Million overseas.' ) ) ), 'Sub-million USD in decimal millions' );
$first_hand = tfbz_editorial_prepare_draft( array_replace( $model, array( 'is_second_hand' => false ) ), $brief, 31, 7 );
expect_editorial( false, strpos( $first_hand['post_content'], 'Source +</summary>' ), 'Official story uses a direct attribution link' );
expect_editorial( true, false !== strpos( $first_hand['post_content'], 'Official source' ), 'Official attribution retained' );
expect_editorial( 'fixture-model', tfbz_editorial_setting( 'TFBZ_EDITORIAL_OPENAI_MODEL', 'gpt-4o' ), 'Existing constants stay usable' );
expect_editorial( 'gpt-4o', tfbz_editorial_setting( 'UNSET_FIXTURE_KEY', 'gpt-4o' ), 'Default model when unset' );
$GLOBALS['newsroom_options']['TFBZ_EDITORIAL_OPENAI_MODEL'] = 'gpt-4o-mini';
expect_editorial( 'gpt-4o-mini', tfbz_editorial_setting( 'TFBZ_EDITORIAL_OPENAI_MODEL', 'gpt-4o' ), 'Saved model takes precedence' );
$test_token = str_repeat( 'token-', 8 );
$GLOBALS['newsroom_options']['tfbz_news_cron_token_digest'] = hash( 'sha256', $test_token );
expect_editorial( true, tfbz_editorial_schedule_authorized( $test_token ), 'Correct scheduler token authorized' );
expect_editorial( false, tfbz_editorial_schedule_authorized( $test_token . 'incorrect' ), 'Invalid scheduler token denied' );
expect_editorial( array( 'briefs' => array(), 'discovered' => 0 ), tfbz_editorial_parse_brief_feed( '{"briefs":[]}', 'auto' ), 'JSON brief feed parses' );
$rss = '<rss version="2.0" xmlns:tfi="urn:tfibuzzzone:verified-briefs:v1"><channel><item><title>Discovery headline</title></item><item><tfi:brief><![CDATA[{"event_id":"fixture"}]]></tfi:brief></item></channel></rss>';
if ( function_exists( 'simplexml_load_string' ) ) {
	expect_editorial( array( 'briefs' => array( array( 'event_id' => 'fixture' ) ), 'discovered' => 1 ), tfbz_editorial_parse_brief_feed( $rss, 'auto' ), 'RSS discovery stays separate from a structured brief' );
}
expect_editorial( array( 'status' => 'editorial_verified_feed_invalid' ), tfbz_editorial_parse_brief_feed( '<!DOCTYPE rss><rss/>', 'rss' ), 'RSS DTD rejected' );
echo "Newsroom options, authenticated tokens, currency and feed tests passed.\n";

$breaking = array_replace( $brief, array( 'category' => 'Box Office', 'evidence' => 'Example Film earned ₹42.5 Crore in India and $2.4 Million overseas.' ) );
$breaking['verification_sources'][0]['quote'] = $breaking['evidence'];
$GLOBALS['source_responses']['https://example-studio.test/announce']['body'] = '<p>' . $breaking['evidence'] . '</p>';
$GLOBALS['source_responses']['https://example-trade.test/release'] = array( 'status' => 200, 'body' => '<p>' . $breaking['evidence'] . '</p>' );
$GLOBALS['provider_error'] = 429;
$outcome = tfbz_editorial_run( $breaking, 7, false, true );
expect_editorial( 'published', $outcome['status'], 'Verified breaking story publishes after a provider error' );
expect_editorial( 'template_fallback', $outcome['generation'], '429 routes to template' );
expect_editorial( true, false !== strpos( $GLOBALS['written']['post_content'], '₹ 42.5 Crore' ) && false !== strpos( $GLOBALS['written']['post_content'], '$ 2.4 Million' ), 'Verified numbers rendered with required currency units' );
expect_editorial( false, strpos( explode( '<details', $GLOBALS['written']['post_content'] )[0], 'Example Trade' ), 'Template keeps source out of article body' );
unset( $GLOBALS['provider_error'] );
$GLOBALS['newsroom_options']['tfbz_editorial_generation_mode'] = 'template';
$calls = $GLOBALS['provider_calls'];
$outcome = tfbz_editorial_run( $breaking, 7, false, true );
expect_editorial( 'template', $outcome['generation'], 'Forced templates do not require the provider' );
expect_editorial( $calls, $GLOBALS['provider_calls'], 'No AI call for a template' );
$broken = $breaking;
$broken['evidence'] = 'Example Film earned ₹ 45 Crore in India.';
$GLOBALS['source_responses']['https://example-trade.test/release']['body'] = $broken['evidence'];
expect_editorial( 'editorial_template_no_verified_figures', tfbz_editorial_run( $broken, 7, false, true )['status'], 'An independently disputed figure is withheld' );
$GLOBALS['source_responses']['https://example-trade.test/release']['body'] = '<p>Unrelated text.</p>';
expect_editorial( 'editorial_template_source_unverified', tfbz_editorial_run( $breaking, 7, false, true )['status'], 'Template checks the live first cited evidence' );
unset( $GLOBALS['newsroom_options']['tfbz_editorial_generation_mode'] );
$official_release = array( 'kind' => 'release', 'date' => '2026-12-12' );
$GLOBALS['provider_error'] = 402;
expect_editorial( 'template_fallback', tfbz_editorial_run( $official_brief, 7, false, true, $official_release )['generation'], 'Billing error falls back for verified studio news' );
unset( $GLOBALS['provider_error'] );
$model_output = '{"status":"ABORT","reason":"Insufficient verified facts"}';
expect_editorial( 'editorial_aborted', tfbz_editorial_run( $official_brief, 7, false, true, $official_release )['status'], 'AI editorial abort never falls back' );

$tmdb = array( 'release_dates' => array( 'results' => array(
	array( 'iso_3166_1' => 'US', 'release_dates' => array( array( 'type' => 3, 'release_date' => '2026-12-08T00:00:00Z' ) ) ),
	array( 'iso_3166_1' => 'IN', 'release_dates' => array(
		array( 'type' => 3, 'release_date' => '2026-12-11T00:00:00Z' ), array( 'type' => 4, 'release_date' => '2026-12-15T00:00:00Z' ),
	) ),
) ) );
$announcements = tfbz_newsroom_catalog_events( 'movie', $tmdb, 'IN', '2026-12-07', '2026-11-30', '2026-12-28' );
expect_editorial( array( 'release', 'streaming' ), array_column( $announcements, 'kind' ), 'TMDB distinguishes Indian theatrical and digital dates' );
expect_editorial( '2026-12-11', $announcements[0]['date'], 'International date does not override regional release' );
expect_editorial( array(), tfbz_newsroom_catalog_events( 'tv', array( 'origin_country' => array( 'IN' ), 'first_air_date' => '2025-12-05' ), 'IN', '2026-12-07', '2026-11-30', '2026-12-28' ), 'An on-air older series is not presented as a new premiere' );
echo "Hybrid routing, template verification, and regional release tests passed.\n";
