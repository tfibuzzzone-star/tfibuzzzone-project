<?php
defined( 'ABSPATH' ) || exit;

function tfbz_editorial_select_image( array $results, array $brief ): ?string {
	$type = $brief['media_type'];
	$title = tfbz_editorial_fold( $brief['title'] );
	$matches = array();
	foreach ( $results as $result ) {
		$names = 'movie' === $type ? array( 'title', 'original_title' ) : array( 'name', 'original_name' );
		$date = $result[ 'movie' === $type ? 'release_date' : 'first_air_date' ] ?? '';
		$matches_title = $title === tfbz_editorial_fold( (string) ( $result[ $names[0] ] ?? '' ) )
			|| $title === tfbz_editorial_fold( (string) ( $result[ $names[1] ] ?? '' ) );
		if ( ! empty( $result['adult'] ) || ! $matches_title || ( ! empty( $brief['year'] ) && (int) substr( $date, 0, 4 ) !== $brief['year'] ) ) {
			continue;
		}
		$matches[] = $result;
	}
	if ( 1 !== count( $matches ) ) {
		return null;
	}
	foreach ( array( 'backdrop_path', 'poster_path' ) as $field ) {
		$path = $matches[0][ $field ] ?? '';
		if ( is_string( $path ) && preg_match( '~^/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$~D', $path ) ) {
			return 'https://image.tmdb.org/t/p/' . ( 'backdrop_path' === $field ? 'w1280' : 'w780' ) . $path;
		}
	}
	return null;
}

function tfbz_editorial_tmdb_image( array $brief, string $query ): ?string {
	if ( defined( 'TFBZ_EDITORIAL_TMDB_ARTWORK' ) && ! TFBZ_EDITORIAL_TMDB_ARTWORK ) {
		return null;
	}
	$args = array( 'query' => $query, 'include_adult' => 'false' );
	if ( function_exists( 'tfbz_catalog_tmdb' ) ) {
		$config = tfbz_catalog_config()['tmdb'];
		$args['language'] = $config['languages'][0];
		if ( 'movie' === $brief['media_type'] ) {
			$args['region'] = $config['region'];
		}
		if ( ! empty( $brief['year'] ) ) {
			$args[ 'movie' === $brief['media_type'] ? 'primary_release_year' : 'first_air_date_year' ] = $brief['year'];
		}
		$result = tfbz_catalog_tmdb( 'search/' . $brief['media_type'], $args );
	} elseif ( function_exists( 'tfbz_tmdb_request' ) && defined( 'TFBZ_TMDB_CONNECTION_OPTION' ) ) {
		$token = get_option( TFBZ_TMDB_CONNECTION_OPTION, '' );
		$result = is_string( $token ) && '' !== $token ? tfbz_tmdb_request( $token, 'search/' . $brief['media_type'], $args ) : null;
	} else {
		$result = null;
	}
	if ( ! is_array( $result ) || ! is_array( $result['results'] ?? null ) || (int) ( $result['total_pages'] ?? 1 ) > 1 ) {
		return null;
	}
	return tfbz_editorial_select_image( $result['results'], $brief );
}

function tfbz_editorial_portrait( array $brief ): int {
	$person_id = $brief['lead_person_id'] ?? 0;
	if ( empty( $brief['newly_announced'] ) || ! $person_id ||
		'tfbz_person' !== get_post_type( $person_id ) || 'publish' !== get_post_status( $person_id ) ) {
		return 0;
	}
	$id = (int) get_post_thumbnail_id( $person_id );
	$cleared = defined( 'TFBZ_EDITORIAL_CLEARED_MEDIA' ) && is_array( TFBZ_EDITORIAL_CLEARED_MEDIA ) ? TFBZ_EDITORIAL_CLEARED_MEDIA : array();
	return $id && wp_attachment_is_image( $id ) && ( in_array( $id, $cleared, true ) || '1' === get_post_meta( $id, '_tfbz_editorial_image_cleared', true ) ) ? $id : 0;
}

function tfbz_editorial_upload_image( string $url, string $title ) {
	$existing = get_posts( array(
		'post_type' => 'attachment', 'post_status' => 'inherit', 'numberposts' => 1, 'fields' => 'ids',
		'meta_key' => '_tfbz_editorial_tmdb_image_url', 'meta_value' => $url,
	) );
	if ( $existing && wp_attachment_is_image( $existing[0] ) ) {
		return (int) $existing[0];
	}
	$response = wp_safe_remote_get( $url, array( 'timeout' => 12, 'redirection' => 0, 'limit_response_size' => 5 * 1024 * 1024 ) );
	if ( is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
		return new WP_Error( 'editorial_artwork_download_failed' );
	}
	$bytes = wp_remote_retrieve_body( $response );
	$image = @getimagesizefromstring( $bytes );
	$extensions = array( 'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp' );
	$mime = $image['mime'] ?? '';
	if ( ! isset( $extensions[ $mime ] ) || ! $image[0] || ! $image[1] || strlen( $bytes ) >= 5 * 1024 * 1024 ) {
		return new WP_Error( 'editorial_invalid_artwork' );
	}

	// Use WordPress's POST /wp-json/wp/v2/media controller in-process under the scoped author.
	$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
	$filename = sanitize_title( $title ) . '-tmdb.' . $extensions[ $mime ];
	$request->set_header( 'Content-Type', $mime );
	$request->set_header( 'Content-Disposition', 'attachment; filename="' . $filename . '"' );
	$request->set_body( $bytes );
	$request->set_query_params( array( 'title' => $title . ' — TMDB artwork', 'alt_text' => $title . ' artwork', 'caption' => 'Film artwork provided by TMDB.' ) );
	$result = rest_do_request( $request );
	$id = (int) ( $result->get_data()['id'] ?? 0 );
	if ( 201 !== $result->get_status() || ! $id ) {
		return new WP_Error( 'editorial_artwork_upload_failed' );
	}
	update_post_meta( $id, '_tfbz_editorial_tmdb_image_url', $url );
	return $id;
}
