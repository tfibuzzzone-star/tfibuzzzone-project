<?php

define( 'ABSPATH', __DIR__ );
define( 'DAY_IN_SECONDS', 86400 );

class WP_Error {
	private $code;

	public function __construct( $code ) {
		$this->code = $code;
	}

	public function get_error_code() {
		return $this->code;
	}
}

function register_activation_hook() {}
function register_deactivation_hook() {}
function add_action() {}
function is_wp_error( $value ) { return $value instanceof WP_Error; }
function wp_parse_url( $url ) { return parse_url( $url ); }
function wp_strip_all_tags( $text ) { return strip_tags( $text ); }
function esc_html( $text ) { return htmlspecialchars( $text, ENT_QUOTES, 'UTF-8' ); }
function esc_url( $url ) { return $url; }
function wp_date( $format, $time, $zone ) { return ( new DateTimeImmutable( '@' . $time ) )->setTimezone( $zone )->format( $format ); }
function get_permalink( $post ) { return 'https://example.test/post/' . ( is_object( $post ) ? $post->ID : $post ); }
function get_posts( $args ) {
	return 'tfbz_movie' === ( $args['post_type'] ?? '' ) ? $GLOBALS['films'] : $GLOBALS['duplicates'];
}
function has_term( $term, $taxonomy, $film ) { return $film->language === $term && 'tfbz_film_language' === $taxonomy; }
function add_query_arg( $key, $value, $url ) { return $url . '?' . http_build_query( array( $key => $value ) ); }
function wp_safe_remote_get() { return $GLOBALS['remote']; }
function wp_remote_retrieve_response_code( $response ) { return $response['status']; }
function wp_remote_retrieve_body( $response ) { return $response['body']; }
function wp_slash( $post ) { return $post; }
function wp_insert_post( $post ) {
	$GLOBALS['posted'] = (object) $post;
	return 43;
}
function get_post() { return $GLOBALS['posted']; }
function has_post_thumbnail() { return false; }
function wp_publish_post( $draft ) { $GLOBALS['posted']->post_status = 'publish'; }
function get_post_status() { return $GLOBALS['posted']->post_status; }

require __DIR__ . '/tfbz-official-news/tfbz-official-news.php';

function expect_news( $expected, $actual, $label ) {
	if ( $expected !== $actual ) {
		throw new RuntimeException( $label . ': ' . var_export( $actual, true ) );
	}
}

$channels = tfbz_official_news_channels();
$channel_id = array_key_first( $channels );
$channel = $channels[ $channel_id ];
$video_id = 'aBcDeFg1234';
$title = 'Film Name - Official Teaser | Studio';
$published = gmdate( DATE_ATOM, time() - 900 );
$feed = '<?xml version="1.0"?>'
	. '<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015">'
	. '<yt:channelId>' . $channel_id . '</yt:channelId><entry>'
	. '<yt:videoId>' . $video_id . '</yt:videoId><yt:channelId>' . $channel_id . '</yt:channelId>'
	. '<title>' . $title . '</title><published>' . $published . '</published></entry></feed>';
$entry = tfbz_official_news_entries( $feed, $channel_id )[0];
expect_news( $video_id, $entry['id'], 'Atom feed video' );
expect_news( 'unverified_channel_feed', tfbz_official_news_entries( $feed, 'wrong-channel' )->get_error_code(), 'Wrong Atom feed channel' );
expect_news( 'unsupported_feed', tfbz_official_news_entries( '<!DOCTYPE feed>' . $feed, $channel_id )->get_error_code(), 'DTD rejected' );
expect_news( array( 'film' => 'Film Name', 'type' => 'teaser' ), tfbz_official_news_subject( $title ), 'Official teaser' );
expect_news( array( 'film' => 'Film Name', 'type' => 'release-date', 'release_date' => '2027-01-14' ),
	tfbz_official_news_subject( 'Film Name - Official Theatrical Release Date: January 14th, 2027 | Studio' ), 'Explicit release date' );
expect_news( null, tfbz_official_news_subject( 'Film Name in theatres from 29 February 2027' ), 'Invalid calendar date' );
expect_news( null, tfbz_official_news_subject( 'Film Name in theatres on January 14' ), 'Missing year is never inferred' );
expect_news( null, tfbz_official_news_subject( 'Film Name release date rumored to be 14 January 2027' ), 'Speculative date' );
expect_news( null, tfbz_official_news_subject( 'Film Name Official Trailer | Leaked footage' ), 'Rumor exclusion' );
expect_news( null, tfbz_official_news_subject( 'Film Name Trailer Launch Event Highlights' ), 'Coverage is not the trailer' );

$GLOBALS['films'] = array( (object) array( 'ID' => 17, 'post_title' => 'Film Name (2027)', 'language' => 'telugu' ) );
$GLOBALS['duplicates'] = array();
$video = array(
	'type' => 'video',
	'title' => $title,
	'author_url' => 'https://www.youtube.com/' . $channel['handle'],
	'html' => '<iframe src="https://www.youtube.com/embed/' . $video_id . '?feature=oembed"></iframe>',
);
$GLOBALS['remote'] = array( 'status' => 200, 'body' => json_encode( $video ) );

$fact = tfbz_official_news_verify( $entry, $channel_id, $channel );
expect_news( 'teaser', $fact['type'], 'Verified upload classification' );
$post = tfbz_official_news_post( $fact, 24, 7 );
expect_news( 'official-teaser-17', $post['post_name'], 'Stable event identity' );
expect_news( 7, $post['post_author'], 'Newsroom author' );
expect_news( true, strpos( $post['post_content'], '<summary>Sources</summary>' ) !== false, 'Expandable source section' );
expect_news( 'would_publish', tfbz_official_news_release( $post, $video_id, true )['status'], 'Preview result' );
expect_news( false, isset( $GLOBALS['posted'] ), 'Preview performs no post writes' );

$GLOBALS['duplicates'] = array( 5 );
expect_news( 'already_covered', tfbz_official_news_release( $post, $video_id, false )['status'], 'Duplicate blocked' );
$GLOBALS['duplicates'] = array();
expect_news( 'published', tfbz_official_news_release( $post, $video_id, false )['status'], 'Valid draft released' );

$video['title'] = 'Different title';
$GLOBALS['remote']['body'] = json_encode( $video );
expect_news( 'official_video_not_verified', tfbz_official_news_verify( $entry, $channel_id, $channel )->get_error_code(), 'Changed upstream title stops release' );
$GLOBALS['films'][] = (object) array( 'ID' => 20, 'post_title' => 'Film Name (2010)', 'language' => 'hindi' );
expect_news( null, tfbz_official_news_film( 'Film Name' ), 'Ambiguous film identity' );

echo "Official news workflow checks passed.\n";
