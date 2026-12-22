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

function tfbz_editorial_feed_sources(): array {
	$configured = function_exists( 'tfbz_catalog_config' ) ? (array) ( tfbz_catalog_config()['second_hand']['feeds'] ?? array() ) : array();
	$admin_url = tfbz_editorial_setting( 'TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED' );
	if ( '' !== $admin_url ) {
		array_unshift( $configured, array( 'url' => $admin_url, 'format' => 'auto' ) );
	}
	$feeds = array();
	foreach ( $configured as $feed ) {
		if ( ! is_array( $feed ) || ! is_string( $feed['url'] ?? null ) || ! tfbz_editorial_url( $feed['url'] ) ||
			! in_array( $feed['format'] ?? '', array( 'json', 'rss', 'auto' ), true ) ) {
			continue;
		}
		$feeds[ $feed['url'] ] = $feeds[ $feed['url'] ] ?? $feed;
		if ( count( $feeds ) >= 8 ) {
			break;
		}
	}
	return array_values( $feeds );
}

function tfbz_editorial_parse_brief_feed( string $content, string $format ): array {
	$content = ltrim( substr( $content, 0, 3 ) === "\xEF\xBB\xBF" ? substr( $content, 3 ) : $content );
	if ( 'auto' === $format ) {
		$format = '<' === substr( $content, 0, 1 ) ? 'rss' : 'json';
	}
	if ( 'json' === $format ) {
		$payload = json_decode( $content, true, 25 );
		$briefs = $payload['briefs'] ?? null;
		return is_array( $briefs ) && array_values( $briefs ) === $briefs
			? array( 'briefs' => $briefs, 'discovered' => 0 ) : array( 'status' => 'editorial_verified_feed_invalid' );
	}
	if ( 'rss' !== $format || ! function_exists( 'simplexml_load_string' ) || false !== stripos( $content, '<!DOCTYPE' ) ) {
		return array( 'status' => 'editorial_verified_feed_invalid' );
	}
	$doc = simplexml_load_string( $content, 'SimpleXMLElement', LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING );
	if ( false === $doc || ! in_array( $doc->getName(), array( 'rss', 'feed' ), true ) ) {
		return array( 'status' => 'editorial_verified_feed_invalid' );
	}
	$items = 'rss' === $doc->getName() ? ( $doc->channel->item ?? array() ) : ( $doc->children( 'http://www.w3.org/2005/Atom' )->entry ?? array() );
	$briefs = array();
	$discovered = 0;
	foreach ( $items as $item ) {
		$encoded = (string) ( $item->children( 'urn:tfibuzzzone:verified-briefs:v1' )->brief ?? '' );
		$brief = json_decode( $encoded, true, 25 );
		if ( is_array( $brief ) ) {
			$briefs[] = $brief;
		} else {
			++$discovered;
		}
	}
	return array( 'briefs' => $briefs, 'discovered' => $discovered );
}

function tfbz_editorial_run_second_hand_feed( int $author, bool $preview ): array {
	$feeds = tfbz_editorial_feed_sources();
	if ( ! $feeds ) {
		return array( 'status' => 'editorial_verified_feed_unconfigured' );
	}
	$results = array();
	$feed_status = array();
	$already_covered = 0;
	$seen = array();
	foreach ( $feeds as $index => $feed ) {
		$response = wp_safe_remote_get( $feed['url'], array( 'timeout' => 6, 'redirection' => 0, 'limit_response_size' => 256 * 1024 ) );
		if ( is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
			$feed_status[ $index ] = array( 'status' => 'editorial_verified_feed_unavailable' );
			continue;
		}
		$payload = tfbz_editorial_parse_brief_feed( wp_remote_retrieve_body( $response ), $feed['format'] );
		$feed_status[ $index ] = array(
			'status' => $payload['status'] ?? 'editorial_verified_feed_checked',
			'discovered' => $payload['discovered'] ?? 0,
		);
		foreach ( $payload['briefs'] ?? array() as $brief ) {
			if ( ! is_array( $brief ) || true !== ( $brief['is_second_hand'] ?? null ) || ! tfbz_editorial_valid_brief( $brief ) ||
				isset( $seen[ $brief['event_id'] ] ) ) {
				continue;
			}
			$seen[ $brief['event_id'] ] = true;
			$result = tfbz_editorial_run( $brief, $author, $preview, true );
			if ( 'already_covered' === $result['status'] ) {
				++$already_covered;
				continue;
			}
			$results[] = array( 'event_id' => $brief['event_id'] ) + $result;
			if ( count( $results ) >= 3 ) {
				break 2;
			}
		}
	}
	return array( 'status' => 'editorial_verified_feed_checked', 'feeds' => $feed_status, 'already_covered' => $already_covered, 'results' => $results );
}
