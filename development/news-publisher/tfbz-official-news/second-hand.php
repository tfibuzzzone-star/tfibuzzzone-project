<?php
defined( 'ABSPATH' ) || exit;

function tfbz_editorial_evidence_text( string $text ): string {
	$text = preg_replace( '~<(script|style)\b[^>]*>.*?</\1\s*>~is', ' ', $text ) ?? '';
	$text = preg_replace( '/<[^>]+>/', ' ', $text ) ?? '';
	return trim( preg_replace( '/\s+/u', ' ', html_entity_decode( $text, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ) ?? '' );
}

function tfbz_editorial_check_corroboration( array $brief ) {
	$references = $brief['verification_sources'] ?? array();
	if ( ! $references || count( $references ) > 5 ) {
		return new WP_Error( 'editorial_independent_sources_required' );
	}
	$origin = static function ( string $url ): string {
		return preg_replace( '/^www\./i', '', strtolower( (string) wp_parse_url( $url, PHP_URL_HOST ) ) ) ?? '';
	};
	$coverage_hosts = array_map( $origin, array_column( $brief['sources'], 'url' ) );
	$proof = array();
	foreach ( $references as $reference ) {
		if ( ! is_array( $reference ) || ! tfbz_editorial_keys( $reference, array( 'name', 'url', 'quote' ) ) ||
			! is_string( $reference['name'] ) || '' === trim( $reference['name'] ) ||
			! is_string( $reference['url'] ) || ! tfbz_editorial_url( $reference['url'] ) ||
			! is_string( $reference['quote'] ) || strlen( $reference['quote'] ) > 4000 ||
			in_array( $origin( $reference['url'] ), $coverage_hosts, true ) || isset( $proof[ $reference['url'] ] ) ) {
			return new WP_Error( 'editorial_independent_sources_required' );
		}
		$quote = tfbz_editorial_evidence_text( $reference['quote'] );
		if ( strlen( $quote ) < 25 ) {
			return new WP_Error( 'editorial_incomplete_corroboration' );
		}
		$result = wp_safe_remote_get( $reference['url'], array( 'timeout' => 8, 'redirection' => 0, 'limit_response_size' => 1024 * 1024 ) );
		if ( is_wp_error( $result ) || 200 !== wp_remote_retrieve_response_code( $result ) ||
			false === strpos( tfbz_editorial_evidence_text( wp_remote_retrieve_body( $result ) ), $quote ) ) {
			return new WP_Error( 'editorial_corroboration_unverified' );
		}
		$proof[ $reference['url'] ] = array( 'name' => $reference['name'], 'url' => $reference['url'], 'quote' => $quote );
	}
	return array_values( $proof );
}

function tfbz_editorial_run_second_hand_feed( int $author, bool $preview ): array {
	$url = defined( 'TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED' ) ? TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED : '';
	if ( ! is_string( $url ) || ! tfbz_editorial_url( $url ) ) {
		return array( 'status' => 'editorial_verified_feed_unconfigured' );
	}
	$response = wp_safe_remote_get( $url, array( 'timeout' => 10, 'redirection' => 0, 'limit_response_size' => 256 * 1024 ) );
	if ( is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
		return array( 'status' => 'editorial_verified_feed_unavailable' );
	}
	try {
		$payload = json_decode( wp_remote_retrieve_body( $response ), true, 25, JSON_THROW_ON_ERROR );
	} catch ( JsonException $error ) {
		return array( 'status' => 'editorial_verified_feed_invalid' );
	}
	if ( ! is_array( $payload['briefs'] ?? null ) || array_values( $payload['briefs'] ) !== $payload['briefs'] ) {
		return array( 'status' => 'editorial_verified_feed_invalid' );
	}
	$results = array();
	$already_covered = 0;
	foreach ( $payload['briefs'] as $brief ) {
		if ( count( $results ) >= 3 ) {
			break;
		}
		if ( ! is_array( $brief ) || true !== ( $brief['is_second_hand'] ?? null ) || ! tfbz_editorial_valid_brief( $brief ) ) {
			continue;
		}
		$result = tfbz_editorial_run( $brief, $author, $preview, true );
		if ( 'already_covered' === $result['status'] ) {
			++$already_covered;
			continue;
		}
		$results[] = array( 'event_id' => $brief['event_id'] ) + $result;
	}
	return array( 'status' => 'editorial_verified_feed_checked', 'already_covered' => $already_covered, 'results' => $results );
}
