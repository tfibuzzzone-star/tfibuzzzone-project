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
		&& ( ! isset( $brief['lead_person_id'] ) || ( is_int( $brief['lead_person_id'] ) && $brief['lead_person_id'] > 0 ) )
		&& ( ! isset( $brief['newly_announced'] ) || is_bool( $brief['newly_announced'] ) )
		&& ( ! isset( $brief['verification_sources'] ) || is_array( $brief['verification_sources'] ) )
		&& ( ! isset( $brief['video_id'] ) || ( is_string( $brief['video_id'] ) && preg_match( '/^[A-Za-z0-9_-]{11}$/D', $brief['video_id'] ) ) );
}

function tfbz_editorial_prepare_draft( array $article, array $brief, int $category, int $author ): array {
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
	$body .= "\n\n<!-- wp:html -->\n" . tfbz_editorial_drawer( $sources ) . "\n<!-- /wp:html -->";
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

function tfbz_editorial_run( array $brief, int $author, bool $preview, bool $publish = false ): array {
	if ( ! tfbz_editorial_valid_brief( $brief ) ) {
		return array( 'status' => 'editorial_invalid_brief' );
	}
	if ( tfbz_editorial_existing_event( $brief ) ) {
		return array( 'status' => 'already_covered' );
	}
	// Corroboration is an output of the live source check, never an input.
	unset( $brief['corroboration'] );
	$article = tfbz_editorial_generate( $brief );
	// Fail closed before any media upload, post creation, or draft publication.
	if ( is_wp_error( $article ) ) {
		return array( 'status' => $article->get_error_code() );
	}
	if ( $publish && $article['is_second_hand'] ) {
		$proof = tfbz_editorial_check_corroboration( $brief );
		if ( is_wp_error( $proof ) ) {
			return array( 'status' => $proof->get_error_code() );
		}
		$brief['corroboration'] = $proof;
	}
	if ( $publish && ! tfbz_editorial_verify_release( $article, $brief ) ) {
		return array( 'status' => 'editorial_release_not_verified' );
	}
	$category = get_category_by_slug( tfbz_editorial_categories()[ $article['category'] ] );
	if ( ! $category || ! user_can( $author, $publish ? 'publish_posts' : 'edit_posts' ) ) {
		return array( 'status' => 'editorial_wordpress_unconfigured' );
	}
	$post = tfbz_editorial_prepare_draft( $article, $brief, (int) $category->term_id, $author );
	$artwork = tfbz_editorial_tmdb_image( $brief, $article['tmdb_search_query'] );
	$portrait = $artwork ? 0 : tfbz_editorial_portrait( $brief );
	if ( $publish && ! $artwork && ! $portrait ) {
		return array( 'status' => 'editorial_no_cleared_artwork' );
	}
	if ( $preview ) {
		return array( 'status' => $publish ? 'would_publish' : 'would_create_draft', 'title' => $post['post_title'], 'artwork' => $artwork ?: ( $portrait ?: null ) );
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
		$featured_media = $artwork ? tfbz_editorial_upload_image( $artwork, $brief['title'] ) : $portrait;
		if ( is_wp_error( $featured_media ) ) {
			return array( 'status' => $featured_media->get_error_code() );
		}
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
				(int) get_post_thumbnail_id( $id ) !== $featured_media ) {
				return array( 'status' => 'editorial_saved_revision_mismatch', 'id' => $id );
			}
			wp_publish_post( $saved );
			if ( 'publish' !== get_post_status( $id ) ) {
				return array( 'status' => 'editorial_publish_failed', 'id' => $id );
			}
			return array( 'status' => 'published', 'id' => $id, 'featured_media' => $featured_media, 'url' => get_permalink( $id ) );
		}
		return array( 'status' => 'draft_created', 'id' => $id, 'featured_media' => $featured_media, 'preview' => get_preview_post_link( $id ) );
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
