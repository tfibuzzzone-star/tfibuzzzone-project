<?php
defined( 'ABSPATH' ) || exit;

function tfbz_catalog_type( string $kind ): string {
	return 'person' === $kind ? 'tfbz_person' : 'tfbz_movie';
}

function tfbz_catalog_id_key( string $kind ): string {
	return '_tfbz_tmdb_' . $kind . '_id';
}

function tfbz_catalog_kind( int $id ): string {
	return 'tfbz_person' === get_post_type( $id ) ? 'person' : ( 'tv' === get_post_meta( $id, 'media_type', true ) ? 'tv' : 'movie' );
}

function tfbz_catalog_external_id( int $id ): int {
	$kind = tfbz_catalog_kind( $id );
	$external = (int) get_post_meta( $id, tfbz_catalog_id_key( $kind ), true );
	if ( $external ) {
		return $external;
	}
	$url = (string) get_post_meta( $id, 'person' === $kind ? 'tfbz_bio_source_url' : 'tfbz_source_url', true );
	return preg_match( '~^https://(?:www\.)?themoviedb\.org/' . $kind . '/(\d+)(?:[-/?#]|$)~i', $url, $match ) ? (int) $match[1] : 0;
}

function tfbz_catalog_fields( string $kind ): array {
	if ( 'person' === $kind ) {
		return array( 'tmdb_person_id' => 'integer', 'profile_attachment_id' => 'integer', 'known_for_department' => 'string', 'film_count' => 'integer' );
	}
	return array(
		'tmdb_id' => 'integer', 'media_type' => 'string', 'original_language' => 'string', 'release_date' => 'string',
		'ott_platform' => 'string', 'poster_attachment_id' => 'integer', 'backdrop_attachment_id' => 'integer',
		'tmdb_rating' => 'number', 'tfi_critic_rating' => 'number', 'bo_india_net_cr' => 'number',
		'bo_overseas_usd_m' => 'number', 'bo_worldwide_cr' => 'number', 'cast_ids' => 'array',
	);
}

function tfbz_catalog_local_image( int $id, string $field ): int {
	$attachment = (int) get_post_meta( $id, $field, true );
	if ( $attachment && wp_attachment_is_image( $attachment ) ) {
		return $attachment;
	}
	if ( 'backdrop_attachment_id' === $field ) {
		return 0;
	}
	$legacy = 'profile_attachment_id' === $field ? 'tfbz_portrait_url' : 'tfbz_poster_url';
	$attachment = (int) attachment_url_to_postid( (string) get_post_meta( $id, $legacy, true ) );
	if ( ! $attachment ) {
		$attachment = (int) get_post_thumbnail_id( $id );
	}
	return $attachment && wp_attachment_is_image( $attachment ) ? $attachment : 0;
}

function tfbz_catalog_value( int $id, string $field ) {
	switch ( $field ) {
		case 'tmdb_id':
		case 'tmdb_person_id':
			return tfbz_catalog_external_id( $id ) ?: null;
		case 'media_type':
			return tfbz_catalog_kind( $id );
		case 'original_language':
			$language = (string) get_post_meta( $id, 'tfbz_original_language', true );
			return 'Telugu' === $language ? 'te' : $language;
		case 'release_date':
			return (string) get_post_meta( $id, 'tfbz_release_date', true );
		case 'known_for_department':
			return (string) ( get_post_meta( $id, $field, true ) ?: get_post_meta( $id, 'tfbz_profession', true ) );
		case 'poster_attachment_id':
		case 'backdrop_attachment_id':
		case 'profile_attachment_id':
			return tfbz_catalog_local_image( $id, $field ) ?: null;
		case 'cast_ids':
			$ids = get_post_meta( $id, $field, true );
			if ( ! is_array( $ids ) ) {
				$credits = json_decode( (string) get_post_meta( $id, 'tfbz_credits', true ), true );
				$ids = array();
				foreach ( is_array( $credits ) ? $credits : array() as $credit ) {
					if ( preg_match( '/^(?:lead|cast|actor|actress|supporting)\b/i', $credit['role'] ?? '' ) ) {
						$ids[] = (int) ( $credit['person_id'] ?? 0 );
					}
				}
			}
			return array_values( array_unique( array_filter( array_map( 'intval', $ids ), static function ( $person ) {
				return 'tfbz_person' === get_post_type( $person ) && 'publish' === get_post_status( $person );
			} ) ) );
	}
	if ( ( in_array( $field, tfbz_catalog_box_fields(), true ) && ! tfbz_catalog_module( 'box_office_tracker' ) ) ||
		( 'tfi_critic_rating' === $field && ! tfbz_catalog_module( 'critic_ratings' ) ) ) {
		return null;
	}
	$value = get_post_meta( $id, $field, true );
	if ( 'ott_platform' === $field ) {
		return (string) $value;
	}
	if ( ! is_numeric( $value ) ) {
		return null;
	}
	return 'film_count' === $field ? (int) $value : (float) $value;
}

function tfbz_catalog_title_key( string $title ): string {
	$title = trim( html_entity_decode( $title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
	$title = preg_replace( '/\s+\(\d{4}\)$/u', '', $title );
	return function_exists( 'mb_strtolower' ) ? mb_strtolower( $title, 'UTF-8' ) : strtolower( $title );
}

/** The options table already has a unique index on option_name. IDs are namespaced by TMDB type. */
function tfbz_catalog_identity_key( string $kind, int $external ): string {
	return 'tfbz_catalog_identity_' . $kind . '_' . $external;
}

/** Run the same local lookup for REST consumers, WP cron, and existing report records. */
function tfbz_catalog_find( string $kind, int $external = 0, string $title = '', int $year = 0 ) {
	$args = array( 'post_type' => tfbz_catalog_type( $kind ), 'post_status' => array_values( get_post_stati() ),
		'numberposts' => -1, 'suppress_filters' => true );
	if ( $external ) {
		$indexed = (int) get_option( tfbz_catalog_identity_key( $kind, $external ), 0 );
		$args['meta_query'] = array( 'relation' => 'OR',
			array( 'key' => tfbz_catalog_id_key( $kind ), 'value' => $external ),
			array( 'key' => 'person' === $kind ? 'tfbz_bio_source_url' : 'tfbz_source_url', 'value' => 'themoviedb.org/' . $kind . '/' . $external, 'compare' => 'LIKE' ),
		);
		// Still check legacy writers for collisions. They may predate the identity registry.
		$matches = array();
		foreach ( get_posts( $args ) as $post ) {
			if ( $kind === tfbz_catalog_kind( $post->ID ) && $external === tfbz_catalog_external_id( $post->ID ) ) {
				$matches[] = (int) $post->ID;
			}
		}
		if ( $indexed && get_post( $indexed ) && ! in_array( $indexed, $matches, true ) ) {
			return new WP_Error( 'catalog_identity_conflict' );
		}
	} elseif ( '' !== trim( $title ) ) {
		$args['s'] = $title;
		$args['search_columns'] = array( 'post_title' );
		$key = tfbz_catalog_title_key( $title );
		$matches = array();
		foreach ( get_posts( $args ) as $post ) {
			if ( $kind !== tfbz_catalog_kind( $post->ID ) || $key !== tfbz_catalog_title_key( $post->post_title ) ) {
				continue;
			}
			$date = (string) get_post_meta( $post->ID, 'tfbz_release_date', true );
			preg_match( '/\((\d{4})\)$/u', $post->post_title, $suffix );
			if ( ! $year || $year === (int) ( substr( $date, 0, 4 ) ?: ( $suffix[1] ?? '' ) ) ) {
				$matches[] = (int) $post->ID;
			}
		}
	} else {
		return 0;
	}
	return count( $matches ) > 1 ? new WP_Error( 'catalog_ambiguous_identity' ) : ( $matches[0] ?? 0 );
}

add_action( 'rest_api_init', static function () {
	foreach ( array( 'tfi_title' => 'movie', 'tfi_person' => 'person' ) as $base => $default_kind ) {
		$type = get_post_type_object( tfbz_catalog_type( $default_kind ) );
		if ( ! $type || ! $type->show_in_rest ) {
			continue;
		}
		$controller = new WP_REST_Posts_Controller( $type->name );
		foreach ( tfbz_catalog_fields( $default_kind ) as $field => $data_type ) {
			$schema = array( 'type' => array( $data_type, 'null' ), 'context' => array( 'view', 'edit', 'embed' ), 'readonly' => true );
			if ( 'array' === $data_type ) {
				$schema['items'] = array( 'type' => 'integer' );
			}
			register_rest_field( $type->name, $field, array(
				'get_callback' => static function ( $record ) use ( $field ) {
					return tfbz_catalog_value( (int) $record['id'], $field );
				},
				'schema' => $schema,
			) );
		}
		$id_key = 'person' === $default_kind ? 'tmdb_person_id' : 'tmdb_id';
		register_rest_route( 'wp/v2', '/' . $base, array(
			'methods' => WP_REST_Server::READABLE,
			'permission_callback' => array( $controller, 'get_items_permissions_check' ),
			'args' => $controller->get_collection_params() + array(
				$id_key => array( 'type' => 'integer', 'minimum' => 1 ),
				'title' => array( 'type' => 'string', 'minLength' => 1 ),
				'year' => array( 'type' => 'integer', 'minimum' => 1800, 'maximum' => 2200 ),
			) + ( 'person' === $default_kind ? array() : array( 'media_type' => array( 'type' => 'string', 'enum' => array( 'movie', 'tv' ) ) ) ),
			'callback' => static function ( $request ) use ( $default_kind, $id_key, $controller ) {
				$kind = $request['media_type'] ?: $default_kind;
				if ( $request[ $id_key ] || $request['title'] ) {
					$id = tfbz_catalog_find( $kind, (int) $request[ $id_key ], (string) $request['title'], (int) $request['year'] );
					if ( is_wp_error( $id ) ) {
						return new WP_Error( $id->get_error_code(), 'Multiple or conflicting catalog records.', array( 'status' => 409 ) );
					}
					if ( ! $id || 'publish' !== get_post_status( $id ) || ! empty( get_post( $id )->post_password ) ) {
						$empty = rest_ensure_response( array() );
						$empty->header( 'X-WP-Total', 0 );
						$empty->header( 'X-WP-TotalPages', 0 );
						return $empty;
					}
					$request->set_param( 'include', array( $id ) );
				}
				$filter = static function ( $args ) use ( $request, $kind ) {
					if ( $request['media_type'] ) {
						$args['meta_query'][] = 'tv' === $kind
							? array( 'key' => 'media_type', 'value' => 'tv' )
							: array( 'relation' => 'OR', array( 'key' => 'media_type', 'compare' => 'NOT EXISTS' ), array( 'key' => 'media_type', 'value' => 'tv', 'compare' => '!=' ) );
					}
					return $args;
				};
				$hook = 'rest_' . tfbz_catalog_type( $default_kind ) . '_query';
				add_filter( $hook, $filter );
				try {
					return $controller->get_items( $request );
				} finally {
					remove_filter( $hook, $filter );
				}
			},
		) );
		register_rest_route( 'wp/v2', '/' . $base . '/(?P<id>[\d]+)', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $controller, 'get_item' ),
			'permission_callback' => array( $controller, 'get_item_permissions_check' ),
			'args' => $controller->get_endpoint_args_for_item_schema( WP_REST_Server::READABLE ),
		) );
	}
	register_post_meta( 'post', 'related_title_id', array( 'type' => 'integer', 'single' => true, 'show_in_rest' => array(
		'schema' => array( 'type' => 'integer', 'minimum' => 0 ),
	) ) );
} );

add_filter( 'rest_post_collection_params', static function ( $params ) {
	$params['related_title_id'] = array( 'type' => 'integer', 'minimum' => 1 );
	return $params;
} );

add_filter( 'rest_post_query', static function ( $args, $request ) {
	if ( $request['related_title_id'] ) {
		$args['meta_query'][] = array( 'key' => 'related_title_id', 'value' => (int) $request['related_title_id'] );
	}
	return $args;
}, 10, 2 );

add_action( 'deleted_post', static function ( $id, $post ) {
	if ( ! in_array( $post->post_type, array( 'tfbz_movie', 'tfbz_person' ), true ) ) {
		return;
	}
	// Remove only index entries owned by this deleted post.
	global $wpdb;
	$keys = $wpdb->get_col( $wpdb->prepare(
		"SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s AND option_value = %s",
		$wpdb->esc_like( 'tfbz_catalog_identity_' ) . '%', (string) $id
	) );
	foreach ( $keys as $key ) {
		delete_option( $key );
	}
}, 10, 2 );

add_filter( 'render_block_core/post-content', static function ( $html, $block, $instance ) {
	$id = (int) ( $instance->context['postId'] ?? 0 );
	if ( ! $id || $id !== (int) get_queried_object_id() || ! is_singular( 'tfbz_movie' ) || ! tfbz_catalog_module( 'news_feed' ) ) {
		return $html;
	}
	$posts = get_posts( array( 'post_type' => 'post', 'post_status' => 'publish', 'numberposts' => 12,
		'meta_key' => 'related_title_id', 'meta_value' => $id ) );
	if ( ! $posts ) {
		return $html;
	}
	$html .= '<section class="tfbz-related-news"><h2>Related news</h2><ul>';
	foreach ( $posts as $post ) {
		$html .= '<li><a href="' . esc_url( get_permalink( $post ) ) . '">' . esc_html( get_the_title( $post ) ) . '</a></li>';
	}
	return $html . '</ul></section>';
}, 10, 3 );
