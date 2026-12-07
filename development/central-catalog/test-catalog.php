<?php
declare(strict_types=1);
define( 'ABSPATH', __DIR__ );
define( 'TFBZ_TMDB_CONNECTION_OPTION', 'tmdb-fixture-connection' );

class WP_Error {
	private string $code;
	public function __construct( string $code ) { $this->code = $code; }
	public function get_error_code(): string { return $this->code; }
}

function is_wp_error( $value ) { return $value instanceof WP_Error; }
function add_action() {}
function add_filter() {}
function get_option( $key, $fallback = false ) { return $GLOBALS['options'][ $key ] ?? $fallback; }
function get_post_stati() { return array( 'publish', 'draft', 'trash' ); }
function get_post_type( $id ) { return $GLOBALS['rows'][ $id ]['type'] ?? null; }
function get_post_status( $id ) { return $GLOBALS['rows'][ $id ]['status'] ?? false; }
function get_post( $id ) { return isset( $GLOBALS['rows'][ $id ] ) ? (object) $GLOBALS['rows'][ $id ] : null; }
function get_post_meta( $id, $key = '', $single = false ) { return $GLOBALS['rows'][ $id ]['meta'][ $key ] ?? ''; }
function get_post_thumbnail_id( $id ) { return $GLOBALS['rows'][ $id ]['thumb'] ?? 0; }
function wp_attachment_is_image( $id ) { return in_array( $id, array( 61, 62, 63 ), true ); }
function attachment_url_to_postid( $url ) { return 'https://example.com/poster.jpg' === $url ? 61 : 0; }
function wp_parse_url( $url, $part ) { return parse_url( $url, $part ); }
function wp_safe_remote_get() { throw new RuntimeException( 'Unexpected external request for a local match' ); }
function get_posts( $args ) {
	$matches = array();
	foreach ( $GLOBALS['rows'] as $id => $record ) {
		if ( $record['type'] !== $args['post_type'] || ! in_array( $record['status'], (array) $args['post_status'], true ) ) {
			continue;
		}
		if ( isset( $args['s'] ) && false === stripos( $record['post_title'], $args['s'] ) ) {
			continue;
		}
		if ( isset( $args['meta_query'] ) ) {
			$meta = $args['meta_query'];
			$value = (string) ( $record['meta'][ $meta[0]['key'] ] ?? '' );
			$source = (string) ( $record['meta'][ $meta[1]['key'] ] ?? '' );
			if ( (string) $meta[0]['value'] !== $value && false === strpos( $source, $meta[1]['value'] ) ) {
				continue;
			}
		}
		$matches[] = (object) ( array( 'ID' => $id ) + $record );
	}
	return $matches;
}

require __DIR__ . '/tfbz-central-catalog/tfbz-central-catalog.php';

function same( $expected, $actual ): void {
	if ( $expected !== $actual ) {
		throw new RuntimeException( 'Expected ' . var_export( $expected, true ) . ', got ' . var_export( $actual, true ) );
	}
}
$GLOBALS['rows'] = array(
	10 => array( 'type' => 'tfbz_movie', 'status' => 'publish', 'post_title' => 'Example (2025)', 'meta' => array(
		'tfbz_release_date' => '2025-10-25', '_tfbz_tmdb_movie_id' => 99, 'tfbz_original_language' => 'Telugu',
		'tfbz_poster_url' => 'https://example.com/poster.jpg', 'backdrop_attachment_id' => 62,
		'tfbz_credits' => '[{"person_id":20,"role":"Lead actor · Sam"},{"person_id":21,"role":"Director"}]',
	) ),
	11 => array( 'type' => 'tfbz_movie', 'status' => 'publish', 'post_title' => 'Example (2024)', 'meta' => array(
		'tfbz_source_url' => 'https://www.themoviedb.org/movie/995-other-title', 'tfbz_release_date' => '2024-10-25' ) ),
	12 => array( 'type' => 'tfbz_movie', 'status' => 'publish', 'post_title' => 'Example Series', 'meta' => array(
		'media_type' => 'tv', '_tfbz_tmdb_tv_id' => 99 ) ),
	20 => array( 'type' => 'tfbz_person', 'status' => 'publish', 'post_title' => 'Example Actor', 'thumb' => 63,
		'meta' => array( 'tfbz_bio_source_url' => 'https://www.themoviedb.org/person/99-example-actor' ) ),
	21 => array( 'type' => 'tfbz_person', 'status' => 'publish', 'post_title' => 'Example Director', 'meta' => array() ),
);
$options = array( 'tmdb-fixture-connection' => 'fixture-secret', 'tfbz_catalog_identity_movie_99' => 10 );
same( 10, tfbz_catalog_sync( 'movie', 99, 'Example' ) );
same( 12, tfbz_catalog_sync( 'tv', 99 ) );
same( 20, tfbz_catalog_sync( 'person', 99 ) );
same( 0, tfbz_catalog_find( 'movie', 9 ) );
same( 11, tfbz_catalog_find( 'movie', 0, 'Example', 2024 ) );
same( 'catalog_ambiguous_identity', tfbz_catalog_find( 'movie', 0, 'Example' )->get_error_code() );
same( 99, tfbz_catalog_value( 10, 'tmdb_id' ) );
same( 'te', tfbz_catalog_value( 10, 'original_language' ) );
same( null, tfbz_catalog_value( 10, 'bo_india_net_cr' ) );
same( array( 20 ), tfbz_catalog_value( 10, 'cast_ids' ) );
same( 62, tfbz_catalog_featured_image( 10 ) );
unset( $rows[10]['meta']['backdrop_attachment_id'] );
same( 61, tfbz_catalog_featured_image( 10 ) );
same( 0, tfbz_catalog_featured_image( 11, 20 ) );
$options['tfbz_catalog_modules'] = array( 'ott_originals' => false );
same( 'catalog_invalid_subject', tfbz_catalog_sync( 'tv', 99 )->get_error_code() );
$rows[13] = array( 'type' => 'tfbz_movie', 'status' => 'draft', 'post_title' => 'Duplicate',
	'meta' => array( '_tfbz_tmdb_movie_id' => 99 ) );
same( 'catalog_ambiguous_identity', tfbz_catalog_find( 'movie', 99 )->get_error_code() );

$report = array( 'cutoff' => '2020-10-25T00:00:00Z', 'verified_at' => '2020-10-26T00:00:00Z',
	'source_url' => 'https://www.example.com/box-office', 'source_type' => 'producer', 'language_scope' => 'all_languages', 'kind' => 'cumulative',
	'bo_india_net_cr' => '0', 'bo_overseas_usd_m' => '2.4', 'bo_worldwide_cr' => '-5' );
$approved = array( array( 'host' => 'example.com', 'auto_publish' => true ) );
same( array(), tfbz_catalog_box_observation( $report ) );
$result = tfbz_catalog_box_observation( $report, $approved );
same( 0.0, $result['bo_india_net_cr'] );
same( 2.4, $result['bo_overseas_usd_m'] );
same( 3, $result['priority'] );
same( array(), tfbz_catalog_box_observation( array_replace( $report, array( 'source_type' => 'unlicensed' ) ), $approved ) );
same( false, isset( $result['bo_worldwide_cr'] ) );
same( array(), tfbz_catalog_box_observation( array_replace( $report, array( 'kind' => 'daily' ) ), $approved ) );
same( array(), tfbz_catalog_box_observation( array_replace( $report, array( 'source_url' => 'https://example.com.evil.test/report' ) ), $approved ) );
same( 0, tfbz_catalog_instant( '2020-02-30T00:00:00Z' ) );
echo "Central catalog identity, artwork, local-first sync and report scope checks passed.\n";
