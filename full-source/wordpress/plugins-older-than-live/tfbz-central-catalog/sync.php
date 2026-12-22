<?php
defined( 'ABSPATH' ) || exit;

function tfbz_catalog_lock( string $identity, callable $callback ) {
	global $wpdb;
	$key = 'tfbz_catalog_lock_' . hash( 'sha256', $identity );
	$claimed = $wpdb->query( $wpdb->prepare(
		"INSERT IGNORE INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s, %s, 'no')",
		$key, (string) time()
	) );
	if ( 1 !== $claimed ) {
		return new WP_Error( 'catalog_write_busy' );
	}
	try {
		return $callback();
	} finally {
		delete_option( $key );
	}
}

function tfbz_catalog_tmdb( string $path, array $query = array() ) {
	$api = tfbz_catalog_config()['tmdb'] ?? array();
	$token = get_option( 'TFBZ_TMDB_API_KEY', '' );
	if ( ! $token && defined( 'TFBZ_TMDB_API_KEY' ) ) {
		$token = TFBZ_TMDB_API_KEY;
	}
	if ( ! $token && defined( 'TFBZ_TMDB_CONNECTION_OPTION' ) ) {
		$token = get_option( TFBZ_TMDB_CONNECTION_OPTION, '' );
	}
	if ( empty( $api['api_endpoint'] ) || ! is_string( $token ) || ! $token ) {
		return new WP_Error( 'catalog_tmdb_unconfigured' );
	}
	$headers = array( 'Accept' => 'application/json' );
	if ( preg_match( '/^[a-f0-9]{32}$/iD', $token ) ) {
		$query['api_key'] = $token;
	} else {
		$headers['Authorization'] = 'Bearer ' . $token;
	}
	$url = add_query_arg( $query, rtrim( $api['api_endpoint'], '/' ) . '/' . $path );
	$response = wp_safe_remote_get( $url, array(
		'headers' => $headers,
		'timeout' => 10, 'redirection' => 0, 'limit_response_size' => 2 * 1024 * 1024,
	) );
	$data = is_wp_error( $response ) ? null : json_decode( wp_remote_retrieve_body( $response ), true );
	if ( ! is_array( $data ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
		return new WP_Error( 'catalog_tmdb_request_failed' );
	}
	return $data;
}

function tfbz_catalog_tmdb_find( string $kind, string $title, int $year ) {
	$config = tfbz_catalog_config()['tmdb'];
	$key = tfbz_catalog_title_key( $title );
	$matches = array();
	foreach ( $config['languages'] as $language ) {
		$args = array( 'query' => $title, 'language' => $language, 'include_adult' => 'false' );
		if ( 'movie' === $kind ) {
			$args['region'] = $config['region'];
			if ( $year ) {
				$args['primary_release_year'] = $year;
			}
		} elseif ( 'tv' === $kind && $year ) {
			$args['first_air_date_year'] = $year;
		}
		$response = tfbz_catalog_tmdb( 'search/' . $kind, $args );
		if ( is_wp_error( $response ) ) {
			return $response;
		}
		if ( (int) ( $response['total_pages'] ?? 0 ) > 1 ) {
			return new WP_Error( 'catalog_tmdb_ambiguous' );
		}
		foreach ( $response['results'] ?? array() as $row ) {
			$names = array( $row['title'] ?? '', $row['original_title'] ?? '', $row['name'] ?? '', $row['original_name'] ?? '' );
			$date = $row['release_date'] ?? $row['first_air_date'] ?? '';
			$id = (int) ( $row['id'] ?? 0 );
			if ( $id && empty( $row['adult'] ) && in_array( $key, array_map( 'tfbz_catalog_title_key', $names ), true ) &&
				( ! $year || $year === (int) substr( $date, 0, 4 ) ) ) {
				$matches[ $id ] = true;
			}
		}
	}
	return 1 === count( $matches ) ? (int) array_key_first( $matches ) : new WP_Error( $matches ? 'catalog_tmdb_ambiguous' : 'catalog_tmdb_no_match' );
}

function tfbz_catalog_tmdb_details( string $kind, int $external ) {
	$config = tfbz_catalog_config()['tmdb'];
	$fields = 'person' === $kind ? 'combined_credits' : 'credits,watch/providers';
	$data = tfbz_catalog_tmdb( "$kind/$external", array( 'language' => $config['languages'][0], 'append_to_response' => $fields ) );
	if ( is_wp_error( $data ) ) {
		return $data;
	}
	if ( empty( $data[ 'person' === $kind ? 'biography' : 'overview' ] ) ) {
		$fallback = tfbz_catalog_tmdb( "$kind/$external", array( 'language' => $config['languages'][1], 'append_to_response' => $fields ) );
		if ( ! is_wp_error( $fallback ) ) {
			$data = array_replace( $fallback, array_filter( $data, static function ( $value ) { return null !== $value && '' !== $value; } ) );
		}
	}
	if ( (int) ( $data['id'] ?? 0 ) !== $external || ! empty( $data['adult'] ) ) {
		return new WP_Error( 'catalog_tmdb_identity_mismatch' );
	}
	return $data;
}

function tfbz_catalog_store_image( string $role, string $path, string $title ) {
	if ( ! preg_match( '~^/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$~D', $path ) ) {
		return 0;
	}
	$config = tfbz_catalog_config()['tmdb'];
	return tfbz_catalog_lock( 'image:' . $path, static function () use ( $path, $role, $title, $config ) {
		$urls = array();
		foreach ( $config['images'][ $role ] as $size ) {
			$urls[] = rtrim( $config['image_endpoint'], '/' ) . '/' . $size . $path;
		}
		$existing = get_posts( array( 'post_type' => 'attachment', 'post_status' => 'inherit', 'fields' => 'ids', 'numberposts' => -1,
			'meta_query' => array( 'relation' => 'OR',
				array( 'key' => '_tfbz_tmdb_image_path', 'value' => $path ),
				array( 'key' => '_tfbz_editorial_tmdb_image_url', 'value' => $urls, 'compare' => 'IN' ),
			) ) );
		foreach ( $existing as $id ) {
			if ( wp_attachment_is_image( $id ) ) {
				return (int) $id;
			}
		}
		$limit = 12 * 1024 * 1024;
		foreach ( $urls as $url ) {
			$response = wp_safe_remote_get( $url, array( 'timeout' => 15, 'redirection' => 0, 'limit_response_size' => $limit ) );
			if ( is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
				continue;
			}
			$bytes = wp_remote_retrieve_body( $response );
			$image = @getimagesizefromstring( $bytes );
			$extensions = array( 'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp' );
			$extension = $extensions[ $image['mime'] ?? '' ] ?? '';
			if ( ! $extension || strlen( $bytes ) >= $limit ) {
				continue;
			}
			$request = new WP_REST_Request( 'POST', '/wp/v2/media' );
			$request->set_header( 'Content-Type', $image['mime'] );
			$request->set_header( 'Content-Disposition', 'attachment; filename="tmdb-' . pathinfo( $path, PATHINFO_FILENAME ) . '.' . $extension . '"' );
			$request->set_body( $bytes );
			$request->set_query_params( array( 'title' => $title, 'alt_text' => $title, 'caption' => 'Artwork provided by TMDB.' ) );
			$result = rest_do_request( $request );
			$id = (int) ( $result->get_data()['id'] ?? 0 );
			if ( 201 !== $result->get_status() || ! $id ) {
				return new WP_Error( 'catalog_media_upload_failed' );
			}
			update_post_meta( $id, '_tfbz_tmdb_image_path', $path );
			return $id;
		}
		return new WP_Error( 'catalog_media_download_failed' );
	} );
}

/** Resolve locally before any network request. Explicit enrichment is for a trusted, known TMDB ID. */
function tfbz_catalog_sync( string $kind, int $external = 0, string $title = '', int $year = 0, bool $enrich = false ) {
	if ( ! in_array( $kind, array( 'movie', 'tv', 'person' ), true ) || ( ! $external && ! tfbz_catalog_title_key( $title ) ) ||
		( 'tv' === $kind && ! tfbz_catalog_module( 'ott_originals' ) ) ) {
		return new WP_Error( 'catalog_invalid_subject' );
	}
	$local = tfbz_catalog_find( $kind, $external, $title, $year );
	if ( is_wp_error( $local ) ) {
		return $local;
	}
	if ( ! $local && $external && $title ) {
		$local = tfbz_catalog_find( $kind, 0, $title, $year );
		if ( is_wp_error( $local ) ) {
			return $local;
		}
		if ( $local && tfbz_catalog_external_id( $local ) && $external !== tfbz_catalog_external_id( $local ) ) {
			return new WP_Error( 'catalog_identity_conflict' );
		}
	}
	if ( $local && ! get_post_meta( $local, '_tfbz_catalog_sync_incomplete', true ) && ! $enrich ) {
		return $local;
	}
	$type = get_post_type_object( tfbz_catalog_type( $kind ) );
	if ( ! $type || ! current_user_can( $type->cap->create_posts ) || ! current_user_can( $type->cap->publish_posts ) ||
		! current_user_can( 'upload_files' ) || ( $local && ! current_user_can( 'edit_post', $local ) ) ) {
		return new WP_Error( 'catalog_sync_forbidden' );
	}
	$external = $external ?: ( $local ? tfbz_catalog_external_id( $local ) : 0 );
	$external = $external ?: tfbz_catalog_tmdb_find( $kind, $title, $year );
	if ( is_wp_error( $external ) ) {
		return $external;
	}
	return tfbz_catalog_lock( tfbz_catalog_identity_key( $kind, $external ), static function () use ( $kind, $external, $title, $year, $enrich, $type, $local ) {
		$id = tfbz_catalog_find( $kind, $external );
		if ( is_wp_error( $id ) ) {
			return $id;
		}
		if ( $id && ! get_post_meta( $id, '_tfbz_catalog_sync_incomplete', true ) && ! $enrich ) {
			return $id;
		}
		if ( $id && ! current_user_can( 'edit_post', $id ) ) {
			return new WP_Error( 'catalog_sync_forbidden' );
		}
		$data = tfbz_catalog_tmdb_details( $kind, $external );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$person = 'person' === $kind;
		$name = sanitize_text_field( $data['title'] ?? $data['name'] ?? '' );
		$date = sanitize_text_field( $data['release_date'] ?? $data['first_air_date'] ?? '' );
		$local_year = $year ?: (int) substr( $date, 0, 4 );
		// Historical and manually curated records may only have names. Never create a competing entry.
		if ( ! $id ) {
			foreach ( array_unique( array_filter( array( $title, $name, $data['original_title'] ?? $data['original_name'] ?? '' ) ) ) as $alias ) {
				$other = tfbz_catalog_find( $kind, 0, $alias, $local_year );
				if ( is_wp_error( $other ) ) {
					return $other;
				}
				if ( $other && ( ( $id && $id !== $other ) || ( tfbz_catalog_external_id( $other ) && $external !== tfbz_catalog_external_id( $other ) ) ) ) {
					return new WP_Error( 'catalog_identity_conflict' );
				}
				$id = $other ?: $id;
			}
		}
		if ( $local && $local !== $id ) {
			return new WP_Error( 'catalog_identity_conflict' );
		}
		if ( $id && ! current_user_can( 'edit_post', $id ) ) {
			return new WP_Error( 'catalog_sync_forbidden' );
		}
		if ( ! $name ) {
			return new WP_Error( 'catalog_tmdb_missing_name' );
		}
		if ( ! $id ) {
			$id = wp_insert_post( wp_slash( array(
				'post_type' => $type->name, 'post_status' => 'draft',
				'post_title' => $name . ( ! $person && $local_year ? ' (' . $local_year . ')' : '' ),
				'post_content' => sanitize_textarea_field( $data[ $person ? 'biography' : 'overview' ] ?? '' ),
				'meta_input' => array( tfbz_catalog_id_key( $kind ) => $external, 'media_type' => $kind, '_tfbz_catalog_sync_incomplete' => 1 ),
			) ), true );
			if ( ! $id || is_wp_error( $id ) ) {
				return new WP_Error( 'catalog_insert_failed' );
			}
		}
		$key = tfbz_catalog_identity_key( $kind, $external );
		if ( ! add_option( $key, $id, '', false ) && (int) get_option( $key ) !== $id ) {
			return new WP_Error( 'catalog_identity_conflict' );
		}
		update_post_meta( $id, tfbz_catalog_id_key( $kind ), $external );
		if ( $external !== tfbz_catalog_external_id( $id ) ) {
			return new WP_Error( 'catalog_identity_write_failed' );
		}
		$result = tfbz_catalog_enrich( $id, $kind, $data, $name, $date );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		if ( get_post_meta( $id, '_tfbz_catalog_sync_incomplete', true ) ) {
			if ( 'draft' === get_post_status( $id ) ) {
				wp_publish_post( $id );
			}
			if ( 'publish' !== get_post_status( $id ) ) {
				return new WP_Error( 'catalog_publish_failed' );
			}
			delete_post_meta( $id, '_tfbz_catalog_sync_incomplete' );
		}
		return $id;
	} );
}

function tfbz_catalog_fill( int $id, string $key, $value ): void {
	if ( '' !== $value && null !== $value && '' === get_post_meta( $id, $key, true ) ) {
		update_post_meta( $id, $key, wp_slash( $value ) );
	}
}

function tfbz_catalog_enrich( int $id, string $kind, array $data, string $name, string $date ) {
	$is_person = 'person' === $kind;
	$url = 'https://www.themoviedb.org/' . $kind . '/' . (int) $data['id'];
	if ( $is_person ) {
		tfbz_catalog_fill( $id, 'tfbz_bio_source_url', $url );
		tfbz_catalog_fill( $id, 'known_for_department', sanitize_text_field( $data['known_for_department'] ?? '' ) );
		$films = array();
		foreach ( array_merge( $data['combined_credits']['cast'] ?? array(), $data['combined_credits']['crew'] ?? array() ) as $credit ) {
			if ( 'movie' === ( $credit['media_type'] ?? '' ) && ! empty( $credit['id'] ) ) {
				$films[ (int) $credit['id'] ] = true;
			}
		}
		if ( isset( $data['combined_credits'] ) ) {
			tfbz_catalog_fill( $id, 'film_count', count( $films ) );
		}
	} else {
		$language = sanitize_text_field( $data['original_language'] ?? '' );
		tfbz_catalog_fill( $id, 'tfbz_source_url', $url );
		tfbz_catalog_fill( $id, 'tfbz_release_date', $date );
		tfbz_catalog_fill( $id, 'tfbz_tmdb_synopsis', sanitize_textarea_field( $data['overview'] ?? '' ) );
		tfbz_catalog_fill( $id, 'tfbz_original_language', 'te' === $language ? 'Telugu' : $language );
		tfbz_catalog_fill( $id, 'tmdb_rating', ! empty( $data['vote_count'] ) ? (float) ( $data['vote_average'] ?? 0 ) : null );
		$region = tfbz_catalog_config()['tmdb']['region'];
		$platforms = $data['watch/providers']['results'][ $region ]['flatrate'] ?? array();
		tfbz_catalog_fill( $id, 'ott_platform', implode( ', ', array_unique( array_map( 'sanitize_text_field', array_column( $platforms, 'provider_name' ) ) ) ) );
		$runtime = 'movie' === $kind ? (int) ( $data['runtime'] ?? 0 ) : (int) ( $data['episode_run_time'][0] ?? 0 );
		tfbz_catalog_fill( $id, 'tfbz_runtime', $runtime ?: null );
		foreach ( array( 'tfbz_film_year' => substr( $date, 0, 4 ), 'tfbz_film_language' => 'te' === $language ? 'telugu' : $language ) as $taxonomy => $slug ) {
			$term = $slug && taxonomy_exists( $taxonomy ) ? get_term_by( 'slug', $slug, $taxonomy ) : null;
			if ( $term ) {
				wp_set_object_terms( $id, (int) $term->term_id, $taxonomy, true );
			}
		}
		$cast = array();
		foreach ( array_slice( $data['credits']['cast'] ?? array(), 0, 12 ) as $credit ) {
			$external = (int) ( $credit['id'] ?? 0 );
			if ( ! $external ) {
				continue;
			}
			$related = tfbz_catalog_sync( 'person', $external, (string) ( $credit['name'] ?? '' ) );
			if ( is_wp_error( $related ) ) {
				return $related;
			}
			if ( $related && 'publish' === get_post_status( $related ) ) {
				$cast[] = array( 'person_id' => $related, 'role' => 'Cast' . ( ! empty( $credit['character'] ) ? ' · ' . sanitize_text_field( $credit['character'] ) : '' ) );
			}
		}
		if ( $cast ) {
			tfbz_catalog_fill( $id, 'tfbz_credits', wp_json_encode( $cast ) );
		}
	}
	$images = $is_person ? array( 'profile' ) : array( 'poster', 'backdrop' );
	foreach ( $images as $role ) {
		if ( ( 'profile' === $role && ( ! defined( 'TFBZ_CATALOG_PROFILE_ARTWORK' ) || ! TFBZ_CATALOG_PROFILE_ARTWORK ) ) ||
			( ! $is_person && defined( 'TFBZ_EDITORIAL_TMDB_ARTWORK' ) && ! TFBZ_EDITORIAL_TMDB_ARTWORK ) ) {
			continue;
		}
		$field = $role . '_attachment_id';
		$attachment = tfbz_catalog_local_image( $id, $field );
		if ( ! $attachment && ! empty( $data[ $role . '_path' ] ) ) {
			$attachment = tfbz_catalog_store_image( $role, $data[ $role . '_path' ], $name );
			if ( is_wp_error( $attachment ) ) {
				return $attachment;
			}
		}
		if ( $attachment ) {
			update_post_meta( $id, $field, $attachment );
			if ( 'backdrop' !== $role && ! get_post_thumbnail_id( $id ) ) {
				set_post_thumbnail( $id, $attachment );
			}
		}
	}
	return true;
}

function tfbz_catalog_featured_image( int $title, int $lead = 0 ): int {
	if ( $title && 'publish' === get_post_status( $title ) ) {
		foreach ( array( 'backdrop_attachment_id', 'poster_attachment_id' ) as $field ) {
			$art = tfbz_catalog_local_image( $title, $field );
			if ( $art ) {
				return $art;
			}
		}
		$lead = $lead ?: ( tfbz_catalog_value( $title, 'cast_ids' )[0] ?? 0 );
	}
	if ( $lead && 'tfbz_person' === get_post_type( $lead ) && 'publish' === get_post_status( $lead ) ) {
		$art = tfbz_catalog_local_image( $lead, 'profile_attachment_id' );
		$cleared = defined( 'TFBZ_EDITORIAL_CLEARED_MEDIA' ) ? (array) TFBZ_EDITORIAL_CLEARED_MEDIA : array();
		if ( $art && ( in_array( $art, $cleared, true ) || '1' === get_post_meta( $art, '_tfbz_editorial_image_cleared', true ) ||
			( defined( 'TFBZ_CATALOG_PROFILE_ARTWORK' ) && TFBZ_CATALOG_PROFILE_ARTWORK && get_post_meta( $art, '_tfbz_tmdb_image_path', true ) ) ) ) {
			return $art;
		}
	}
	return 0;
}

add_action( 'rest_api_init', static function () {
	register_rest_route( 'tfbz-catalog/v1', '/sync', array(
		'methods' => WP_REST_Server::CREATABLE,
		'permission_callback' => static function ( $request ) {
			$type = get_post_type_object( tfbz_catalog_type( $request['kind'] ) );
			return $type && current_user_can( $type->cap->create_posts ) && current_user_can( $type->cap->publish_posts ) && current_user_can( 'upload_files' );
		},
		'args' => array(
			'kind' => array( 'type' => 'string', 'enum' => array( 'movie', 'tv', 'person' ), 'required' => true ),
			'tmdb_id' => array( 'type' => 'integer', 'minimum' => 1 ),
			'title' => array( 'type' => 'string', 'minLength' => 1 ),
			'year' => array( 'type' => 'integer', 'minimum' => 1800, 'maximum' => 2200 ),
			'enrich' => array( 'type' => 'boolean', 'default' => false ),
		),
		'callback' => static function ( $request ) {
			if ( $request['enrich'] && ! $request['tmdb_id'] ) {
				return new WP_Error( 'catalog_enrichment_requires_tmdb_id', 'Supply the verified TMDB ID.', array( 'status' => 400 ) );
			}
			$id = tfbz_catalog_sync( $request['kind'], (int) $request['tmdb_id'], (string) $request['title'], (int) $request['year'], $request['enrich'] );
			if ( is_wp_error( $id ) ) {
				return new WP_Error( $id->get_error_code(), 'Catalog sync could not complete.', array( 'status' => 409 ) );
			}
			if ( 'publish' !== get_post_status( $id ) && ! current_user_can( 'edit_post', $id ) ) {
				return new WP_Error( 'catalog_subject_unavailable', 'Catalog record is unavailable.', array( 'status' => 403 ) );
			}
			return rest_ensure_response( array( 'id' => $id, 'featured_media' => 'person' === $request['kind']
				? tfbz_catalog_local_image( $id, 'profile_attachment_id' ) : tfbz_catalog_featured_image( $id ) ) );
		},
	) );
} );
