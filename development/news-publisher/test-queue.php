<?php

define( 'ABSPATH', __DIR__ );
class WP_Post {
	public $post_type = 'post';
	public $post_status = 'pending';
	public $post_author = '7';
	public $post_modified_gmt = '2026-12-05 00:00:00';
	public $ID;
	public $approved = true;

	public function __construct( $id ) {
		$this->ID = $id;
	}
}
class WP_Term {}

function register_activation_hook() {}
function register_deactivation_hook() {}
function add_action() {}
function get_user_by( $field, $id ) { return 7 === $id ? (object) array( 'ID' => 7 ) : false; }
function user_can() { return true; }
function get_term( $id ) { return 12 === $id ? new WP_Term() : null; }
function has_term( $id, $taxonomy, $post ) { return $post->approved; }
function get_posts( $args ) {
	$GLOBALS['query'] = $args;
	return $GLOBALS['queue'];
}
function clean_post_cache( $id ) {
	if ( $GLOBALS['withdraw'] === $id ) {
		$GLOBALS['fresh'][ $id ]->approved = false;
	}
}
function get_post( $id ) { return $GLOBALS['fresh'][ $id ]; }
function get_post_status( $id ) { return get_post( $id )->post_status; }
function current_datetime() { return new DateTimeImmutable( '2026-12-07 08:00:00 Asia/Kolkata' ); }
function is_wp_error() { return false; }
function wp_update_post( $update ) {
	$GLOBALS['writes'][] = $update;
	$id = $update['ID'];
	if ( $id === $GLOBALS['fail'] ) {
		return 0;
	}
	$GLOBALS['fresh'][ $id ]->post_status = $update['post_status'];
	return $id;
}

require __DIR__ . '/tfbz-news-publisher/tfbz-news-publisher.php';

function reset_queue( $count ) {
	$GLOBALS['fresh'] = $GLOBALS['queue'] = $GLOBALS['writes'] = array();
	$GLOBALS['withdraw'] = $GLOBALS['fail'] = 0;
	for ( $id = 1; $id <= $count; ++$id ) {
		$GLOBALS['fresh'][ $id ] = new WP_Post( $id );
		$GLOBALS['queue'][] = clone $GLOBALS['fresh'][ $id ];
	}
}

function verify( $expected, $actual, $context ) {
	if ( $expected !== $actual ) {
		throw new RuntimeException( $context . ' failed. Got ' . var_export( $actual, true ) );
	}
}

$config = array( 'author_id' => 7, 'tag_id' => 12 );
reset_queue( 0 );
verify( 'invalid_queue_settings', tfbz_news_publish_batch( array(), false )['status'], 'Invalid settings' );

reset_queue( 1 );
verify( 'insufficient_approved_posts', tfbz_news_publish_batch( $config, false )['status'], 'Minimum queue size' );
verify( array(), $GLOBALS['writes'], 'Short queue leaves posts untouched' );

reset_queue( 3 );
$result = tfbz_news_publish_batch( $config, true );
verify( 'would_publish', $result['status'], 'Preview result' );
verify( array( 1, 2, 3 ), $result['selected'], 'Preview selections' );
verify( array(), $GLOBALS['writes'], 'Preview leaves posts untouched' );
verify( array( 12 ), $GLOBALS['query']['tag__in'], 'Queue query approval tag' );
verify( 'pending', $GLOBALS['query']['post_status'], 'Queue query status' );
verify( 7, $GLOBALS['query']['author'], 'Queue query author' );

reset_queue( 2 );
$GLOBALS['withdraw'] = 2;
verify( 'insufficient_posts_after_recheck', tfbz_news_publish_batch( $config, false )['status'], 'Withdrawn approval' );
verify( array(), $GLOBALS['writes'], 'Withdrawal prevents both writes in a two-post batch' );

reset_queue( 3 );
$GLOBALS['fail'] = 2;
$result = tfbz_news_publish_batch( $config, false );
verify( 'incomplete', $result['status'], 'Partial write status' );
verify( array( 1, 3 ), $result['published'], 'Successful publications' );
verify( array( 2 ), $result['failed'], 'Failed publication' );
verify( '2026-12-07 02:30:00', $GLOBALS['writes'][0]['post_date_gmt'], 'UTC publication timestamp' );

reset_queue( 2 );
verify( 'published', tfbz_news_publish_batch( $config, false )['status'], 'Successful batch' );
verify( 'insufficient_posts_after_recheck', tfbz_news_publish_batch( $config, false )['status'], 'Replay never republishes posts' );
verify( 2, count( $GLOBALS['writes'] ), 'Replay adds no writes' );
echo "News queue checks passed.\n";
