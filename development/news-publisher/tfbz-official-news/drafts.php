<?php
defined( 'ABSPATH' ) || exit;

function tfbz_editorial_valid_brief( array $brief ): bool {
	if ( ! is_string( $brief['event_id'] ?? null ) || ! preg_match( '/^[a-z0-9-]{3,90}$/D', $brief['event_id'] ) ||
		! is_string( $brief['title'] ?? null ) || ! tfbz_editorial_fold( $brief['title'] ) ||
		! is_string( $brief['evidence'] ?? null ) || '' === trim( $brief['evidence'] ) || strlen( $brief['evidence'] ) > 24000 ||
		! in_array( $brief['media_type'] ?? null, array( 'movie', 'tv' ), true ) ||
		! is_string( $brief['category'] ?? null ) || ! isset( tfbz_editorial_categories()[ $brief['category'] ] ) ||
		! is_bool( $brief['is_second_hand'] ?? null ) || ! is_array( $brief['sources'] ?? null ) || ! $brief['sources'] ) {
		return false;
	}
	foreach ( $brief['sources'] as $source ) {
		if ( ! is_array( $source ) || ! is_string( $source['name'] ?? null ) || '' === trim( $source['name'] ) ||
			! is_string( $source['url'] ?? null ) || ! tfbz_editorial_url( $source['url'] ) ) {
			return false;
		}
	}
	return ( ! isset( $brief['year'] ) || ( is_int( $brief['year'] ) && $brief['year'] >= 1900 && $brief['year'] <= 2100 ) )
		&& ( ! isset( $brief['tmdb_id'] ) || ( is_int( $brief['tmdb_id'] ) && $brief['tmdb_id'] > 0 ) )
		&& ( ! isset( $brief['lead_person_id'] ) || ( is_int( $brief['lead_person_id'] ) && $brief['lead_person_id'] > 0 ) )
		&& ( ! isset( $brief['newly_announced'] ) || is_bool( $brief['newly_announced'] ) )
		&& ( ! isset( $brief['verification_sources'] ) || is_array( $brief['verification_sources'] ) )
		&& ( ! isset( $brief['video_id'] ) || ( is_string( $brief['video_id'] ) && preg_match( '/^[A-Za-z0-9_-]{11}$/D', $brief['video_id'] ) ) );
}

function tfbz_editorial_prepare_draft( array $article, array $brief, int $category, int $author, bool $use_drawer = false ): array {
	$body = "<!-- wp:html -->\n" . $article['article_body_html'] . "\n<!-- /wp:html -->";
	if ( ! $article['is_second_hand'] && ! empty( $brief['video_id'] ) ) {
		$video = 'https://www.youtube.com/watch?v=' . $brief['video_id'];
		if ( in_array( $video, array_column( $brief['sources'], 'url' ), true ) ) {
			$body .= "\n\n" . '<!-- wp:embed {"url":"' . $video . '","type":"video","providerNameSlug":"youtube"} -->'
				. '<figure class="wp-block-embed is-type-video is-provider-youtube wp-block-embed-youtube">'
				. '<div class="wp-block-embed__wrapper">' . "\n" . $video . "\n" . '</div></figure><!-- /wp:embed -->';
		}
	}
	$sources = $article['is_second_hand'] ? $article['sources'] : $brief['sources'];
	foreach ( $brief['corroboration'] ?? array() as $reference ) {
		if ( ! in_array( $reference['url'], array_column( $sources, 'url' ), true ) ) {
			$sources[] = $reference;
		}
	}
	if ( $article['is_second_hand'] || $use_drawer ) {
		$body .= "\n\n<!-- wp:html -->\n" . tfbz_editorial_drawer( $sources ) . "\n<!-- /wp:html -->";
	} elseif ( $sources ) {
		$links = array();
		foreach ( $sources as $source ) {
			$links[] = '<a href="' . esc_url( $source['url'] ) . '">' . esc_html( $source['name'] ) . '</a>';
		}
		$body .= "\n\n<!-- wp:paragraph --><p>Official source · " . implode( ', ', $links ) . '</p><!-- /wp:paragraph -->';
	}
	return array(
		'post_type' => 'post', 'post_status' => 'draft', 'post_author' => $author,
		'post_title' => $article['headline'], 'post_excerpt' => $article['subheadline'],
		'post_content' => $body, 'post_name' => $brief['event_id'], 'post_category' => array( $category ),
		'meta_input' => array( '_tfbz_editorial_event' => $brief['event_id'], '_jetpack_dont_email_post_to_subs' => true, 'jetpack_publicize_feature_enabled' => false, '_wpas_skip_all' => true ),
	);
}

function tfbz_editorial_existing_event( array $brief ): bool {
	$identity = array( array( 'key' => '_tfbz_editorial_event', 'value' => $brief['event_id'] ) );
	if ( ! empty( $brief['video_id'] ) ) {
		$identity['relation'] = 'OR';
		$identity[] = array( 'key' => '_tfbz_news_official_video', 'value' => $brief['video_id'] );
	}
	$existing = get_posts( array(
		'post_type' => 'post', 'post_status' => array( 'publish', 'draft', 'pending', 'future', 'private', 'trash' ),
		'numberposts' => 1, 'fields' => 'ids',
		'meta_query' => $identity,
	) );
	$already_in_copy = ! empty( $brief['video_id'] ) && get_posts( array(
		'post_type' => 'post', 'post_status' => array( 'publish', 'draft', 'pending', 'future', 'private', 'trash' ),
		's' => $brief['video_id'], 'search_columns' => array( 'post_content' ), 'numberposts' => 1, 'fields' => 'ids',
	) );
	$legacy_event = get_posts( array(
		'post_type' => 'post', 'post_status' => array( 'publish', 'draft', 'pending', 'future', 'private', 'trash' ),
		'name' => $brief['event_id'], 'numberposts' => 1, 'fields' => 'ids',
	) );
	return $existing || $already_in_copy || $legacy_event;
}

function tfbz_editorial_is_telugu_title( array $brief ): bool {
	if ( ! function_exists( 'tfbz_catalog_find' ) ) {
		return 'movie' === $brief['media_type'] && function_exists( 'tfbz_official_news_film' )
			&& (bool) tfbz_official_news_film( $brief['title'] );
	}
	$kind = $brief['media_type'];
	$id = (int) ( $brief['tmdb_id'] ?? 0 );
	$year = (int) ( $brief['year'] ?? 0 );
	$local = tfbz_catalog_find( $kind, 0, $brief['title'], $year );
	if ( is_wp_error( $local ) ) {
		return false;
	}
	if ( $local ) {
		if ( $id && $local !== tfbz_catalog_find( $kind, $id ) ) {
			return false;
		}
		$language = tfbz_catalog_value( $local, 'original_language' );
		return 'te' === $language || ( ! $language && has_term( 'telugu', 'tfbz_film_language', $local ) );
	}
	$matched = tfbz_catalog_tmdb_find( $kind, $brief['title'], $year );
	if ( ! is_int( $matched ) || $matched < 1 || ( $id && $id !== $matched ) ) {
		return false;
	}
	$detail = tfbz_catalog_tmdb_details( $kind, $matched );
	return is_array( $detail ) && 'te' === ( $detail['original_language'] ?? '' );
}

function tfbz_editorial_publish_scope_error( array $brief, ?array $event ): string {
	if ( ! empty( $event['catalog_sync'] ) ) {
		return 'editorial_catalog_only';
	}
	$has_news_source = false;
	foreach ( $brief['sources'] as $source ) {
		$host = strtolower( (string) wp_parse_url( $source['url'], PHP_URL_HOST ) );
		if ( ! preg_match( '/(?:^|\.)(?:themoviedb\.org|tmdb\.org)$/D', rtrim( $host, '.' ) ) ) {
			$has_news_source = true;
			break;
		}
	}
	if ( ! $has_news_source || ( ! $brief['is_second_hand'] && empty( $event['verified_official'] ) ) ) {
		return 'editorial_primary_news_source_required';
	}
	$kind = $event['kind'] ?? $brief['story_kind'] ?? '';
	$allowed = array( 'release', 'released', 'streaming', 'premiere', 'teaser', 'trailer', 'glimpse', 'poster', 'cast', 'production', 'celebrity', 'ticket-pricing' );
	if ( ! in_array( $kind, $allowed, true ) || in_array( $brief['category'], array( 'Box Office', 'Indian Cinema' ), true ) ) {
		return 'editorial_story_out_of_scope';
	}
	if ( ! tfbz_editorial_is_telugu_title( $brief ) ) {
		return 'editorial_telugu_title_unverified';
	}
	return '';
}

function tfbz_editorial_run( array $brief, int $author, bool $preview, bool $publish = false, ?array $catalog = null ): array {
	if ( ! tfbz_editorial_valid_brief( $brief ) ) {
		return array( 'status' => 'editorial_invalid_brief' );
	}
	if ( function_exists( 'tfbz_catalog_module' ) ) {
		if ( ! tfbz_catalog_module( 'news_feed' ) ||
			( 'tv' === $brief['media_type'] && ! tfbz_catalog_module( 'ott_originals' ) ) ||
			( 'Box Office' === $brief['category'] && ! tfbz_catalog_module( 'box_office_tracker' ) ) ) {
			return array( 'status' => 'editorial_module_disabled' );
		}
		if ( $publish && $brief['is_second_hand'] ) {
			$policy = tfbz_catalog_config()['second_hand'] ?? array();
			if ( empty( $policy['auto_publish'] ) || empty( $policy['require_fact_check'] ) || empty( $policy['source_drawer'] ) ) {
				return array( 'status' => 'editorial_second_hand_disabled' );
			}
			foreach ( $brief['sources'] as $source ) {
				if ( ! tfbz_catalog_approved_url( $source['url'], $policy['approved_sources'] ?? array() ) ) {
					return array( 'status' => 'editorial_source_not_approved' );
				}
			}
		}
		if ( isset( $brief['box_office'] ) &&
			( 'Box Office' !== $brief['category'] || ! is_array( $brief['box_office'] ) ||
			  ! in_array( $brief['box_office']['source_url'] ?? null, array_column( $brief['sources'], 'url' ), true ) ||
			  ! tfbz_catalog_box_observation( $brief['box_office'] ) ) ) {
			return array( 'status' => 'editorial_invalid_box_office' );
		}
	}
	if ( tfbz_editorial_existing_event( $brief ) ) {
		return array( 'status' => 'already_covered' );
	}
	if ( $publish && ( $scope_error = tfbz_editorial_publish_scope_error( $brief, $catalog ) ) ) {
		return array( 'status' => $scope_error );
	}
	if ( ! empty( $catalog['verified_official'] ) ) {
		$brief['story_kind'] = $catalog['kind'];
	}
	// Editorial rejections are final. Only availability errors route to a verified template.
	unset( $brief['corroboration'] );
	$template = ! empty( $catalog['catalog_sync'] ) || 'template' === tfbz_editorial_generation_mode();
	$route = $template ? 'template' : 'ai';
	$article = $template ? null : tfbz_editorial_generate( $brief );
	if ( tfbz_editorial_can_fallback( $article ) ) {
		$template = true;
		$route = 'template_fallback';
	} elseif ( is_wp_error( $article ) ) {
		return array( 'status' => $article->get_error_code(), 'generation' => $route );
	}
	if ( ( $publish || $template ) && $brief['is_second_hand'] ) {
		$proof = tfbz_editorial_check_corroboration( $brief );
		if ( is_wp_error( $proof ) ) {
			return array( 'status' => $proof->get_error_code(), 'generation' => $route );
		}
		$brief['corroboration'] = $proof;
	}
	if ( $publish && ! $template ) {
		$verdict = tfbz_editorial_release_verdict( $article, $brief );
		if ( tfbz_editorial_can_fallback( $verdict ) ) {
			$template = true;
			$route = 'template_fallback';
		} elseif ( true !== $verdict ) {
			return array( 'status' => 'editorial_release_not_verified', 'generation' => $route );
		}
	}
	if ( $template ) {
		$article = tfbz_template_story( $brief, $catalog );
		if ( is_wp_error( $article ) ) {
			return array( 'status' => $article->get_error_code(), 'generation' => $route );
		}
	}
	if ( $publish && ( $copy_error = tfbz_editorial_copy_error( $article['article_body_html'] ) ) ) {
		return array( 'status' => $copy_error, 'generation' => $route );
	}
	$category = get_category_by_slug( tfbz_editorial_categories()[ $article['category'] ] );
	if ( ! $category && ! empty( $catalog['catalog_sync'] ) && 'Indian Cinema' === $article['category'] ) {
		if ( $preview ) {
			// The live run creates this category only for a verified catalog story.
			$category = (object) array( 'term_id' => 0 );
		} elseif ( user_can( $author, 'manage_categories' ) ) {
			wp_insert_term( 'Indian Cinema', 'category', array( 'slug' => 'indian-cinema' ) );
			$category = get_category_by_slug( 'indian-cinema' );
		}
	}
	if ( ! $category || ! user_can( $author, $publish ? 'publish_posts' : 'edit_posts' ) ) {
		return array( 'status' => 'editorial_wordpress_unconfigured' );
	}
	$use_drawer = ! empty( $catalog['use_drawer'] );
	$post = tfbz_editorial_prepare_draft( $article, $brief, (int) $category->term_id, $author, $use_drawer );
	$central = function_exists( 'tfbz_catalog_find' );
	$year = (int) ( $brief['year'] ?? 0 );
	$lead = (int) ( $brief['lead_person_id'] ?? 0 );
	$related = $central ? tfbz_catalog_find( $brief['media_type'], (int) ( $brief['tmdb_id'] ?? 0 ), $brief['title'], $year ) : 0;
	if ( is_wp_error( $related ) ) {
		return array( 'status' => $related->get_error_code() );
	}
	if ( $related && 'publish' !== get_post_status( $related ) && ! get_post_meta( $related, '_tfbz_catalog_sync_incomplete', true ) ) {
		return array( 'status' => 'editorial_catalog_record_unpublished' );
	}
	$matched_path = (string) ( $catalog['artwork_path'] ?? '' );
	$artwork = $central
		? ( $preview && ! $related && empty( $catalog['catalog_sync'] ) ? tfbz_editorial_tmdb_image( $brief, $article['tmdb_search_query'] ) : null )
		: tfbz_editorial_tmdb_image( $brief, $article['tmdb_search_query'] );
	if ( $preview && ! empty( $catalog['catalog_sync'] ) && preg_match( '~^/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$~D', $matched_path ) &&
		( ! defined( 'TFBZ_EDITORIAL_TMDB_ARTWORK' ) || TFBZ_EDITORIAL_TMDB_ARTWORK ) ) {
		$artwork = $matched_path;
	}
	$portrait = $central ? tfbz_catalog_featured_image( $related, $lead ) : ( $artwork ? 0 : tfbz_editorial_portrait( $brief ) );
	if ( $publish && ! $artwork && ! $portrait && ( $preview || ! $central ) ) {
		return array( 'status' => 'editorial_no_cleared_artwork' );
	}
	if ( $preview ) {
		return array( 'status' => $publish ? 'would_publish' : 'would_create_draft', 'title' => $post['post_title'], 'artwork' => $artwork ?: ( $portrait ?: null ), 'generation' => $route );
	}

	$lock = 'tfbz_editorial_' . hash( 'sha256', $brief['event_id'] );
	if ( ! add_option( $lock, '1', '', false ) ) {
		return array( 'status' => 'editorial_event_busy' );
	}
	$previous = get_current_user_id();
	try {
		wp_set_current_user( $author );
		if ( tfbz_editorial_existing_event( $brief ) ) {
			return array( 'status' => 'already_covered' );
		}
		if ( $central ) {
			$enrich = ! empty( $catalog['catalog_sync'] ) && $related &&
				( ! tfbz_catalog_local_image( $related, 'backdrop_attachment_id' ) && ! tfbz_catalog_local_image( $related, 'poster_attachment_id' ) );
			$related = tfbz_catalog_sync( $brief['media_type'], (int) ( $brief['tmdb_id'] ?? 0 ), $brief['title'], $year, $enrich );
			if ( is_wp_error( $related ) ) {
				return array( 'status' => $related->get_error_code() );
			}
			if ( 'publish' !== get_post_status( $related ) ) {
				return array( 'status' => 'editorial_catalog_record_unpublished' );
			}
			if ( $template && ! empty( $catalog['catalog_sync'] ) ) {
				$article = tfbz_template_story( $brief, tfbz_newsroom_catalog_details( $related, $catalog ) );
				if ( is_wp_error( $article ) ) {
					return array( 'status' => $article->get_error_code(), 'generation' => $route );
				}
				$post = tfbz_editorial_prepare_draft( $article, $brief, (int) $category->term_id, $author, $use_drawer );
			}
			$post['meta_input']['related_title_id'] = $related;
			if ( $publish && isset( $brief['box_office'] ) ) {
				$post['meta_input']['_tfbz_catalog_box_office'] = $brief['box_office'];
			}
			$featured_media = tfbz_catalog_featured_image( $related, $lead );
			if ( ! empty( $catalog['catalog_sync'] ) ) {
				if ( defined( 'TFBZ_EDITORIAL_TMDB_ARTWORK' ) && ! TFBZ_EDITORIAL_TMDB_ARTWORK ) {
					return array( 'status' => 'editorial_no_cleared_artwork' );
				}
				$role = $catalog['artwork_role'];
				$featured_media = tfbz_catalog_store_image( $role, $matched_path, $brief['title'] );
				if ( ! is_wp_error( $featured_media ) && $featured_media && ! tfbz_catalog_local_image( $related, $role . '_attachment_id' ) ) {
					update_post_meta( $related, $role . '_attachment_id', $featured_media );
				}
			}
			if ( $publish && ! $featured_media ) {
				return array( 'status' => 'editorial_no_cleared_artwork' );
			}
		} else {
			$featured_media = $artwork ? tfbz_editorial_upload_image( $artwork, $brief['title'] ) : $portrait;
		}
		if ( is_wp_error( $featured_media ) ) {
			return array( 'status' => $featured_media->get_error_code() );
		}
		$post['meta_input']['_tfbz_editorial_generation'] = $route;
		if ( ! empty( $brief['video_id'] ) ) {
			$post['meta_input']['_tfbz_news_official_video'] = $brief['video_id'];
		}
		$id = wp_insert_post( wp_slash( $post ), true );
		if ( is_wp_error( $id ) || ! $id || 'draft' !== get_post_status( $id ) ) {
			return array( 'status' => 'editorial_draft_write_failed' );
		}
		if ( $featured_media && ! set_post_thumbnail( $id, $featured_media ) && (int) get_post_thumbnail_id( $id ) !== $featured_media ) {
			return array( 'status' => 'draft_featured_media_failed', 'id' => $id );
		}
		if ( $publish ) {
			$saved = get_post( $id );
			if ( ! $saved || 'draft' !== $saved->post_status || $saved->post_title !== $post['post_title'] ||
				$saved->post_excerpt !== $post['post_excerpt'] || $saved->post_content !== $post['post_content'] ||
				(int) get_post_thumbnail_id( $id ) !== $featured_media ||
				( $central && (int) get_post_meta( $id, 'related_title_id', true ) !== $related ) ) {
				return array( 'status' => 'editorial_saved_revision_mismatch', 'id' => $id );
			}
			wp_publish_post( $saved );
			if ( 'publish' !== get_post_status( $id ) ) {
				return array( 'status' => 'editorial_publish_failed', 'id' => $id );
			}
			return array( 'status' => 'published', 'id' => $id, 'featured_media' => $featured_media, 'url' => get_permalink( $id ), 'generation' => $route );
		}
		return array( 'status' => 'draft_created', 'id' => $id, 'featured_media' => $featured_media, 'preview' => get_preview_post_link( $id ), 'generation' => $route );
	} finally {
		wp_set_current_user( $previous );
		delete_option( $lock );
	}
}

if ( defined( 'WP_CLI' ) && WP_CLI ) {
	WP_CLI::add_command( 'tfbz editorial', static function ( $args, $options ) {
		if ( ! isset( $args[0], $options['author'] ) || ! is_readable( $args[0] ) ) {
			WP_CLI::error( 'Usage: wp tfbz editorial <verified-brief.json> --author=<id> [--preview]' );
		}
		try {
			$brief = json_decode( file_get_contents( $args[0] ), true, 20, JSON_THROW_ON_ERROR );
		} catch ( JsonException $error ) {
			WP_CLI::error( 'The brief must be valid JSON.' );
		}
		if ( ! is_array( $brief ) ) {
			WP_CLI::error( 'The brief must be a JSON object.' );
		}
		WP_CLI::line( wp_json_encode( tfbz_editorial_run( $brief, (int) $options['author'], isset( $options['preview'] ), ! empty( $brief['is_second_hand'] ) ) ) );
	} );
}
