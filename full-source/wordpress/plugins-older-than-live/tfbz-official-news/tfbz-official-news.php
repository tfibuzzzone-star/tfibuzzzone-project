<?php
/**
 * Plugin Name: TFIBuzzZone Official News
 * Description: Verifies official Telugu cinema announcements and generates editorial drafts from WordPress cron.
 * Version: 1.8.0
 * Requires PHP: 7.4
 */

defined( 'ABSPATH' ) || exit;

const TFBZ_OFFICIAL_NEWS_HOOK = 'tfbz_official_news_hourly';
const TFBZ_OFFICIAL_NEWS_INTERVAL = 30 * 60;
const TFBZ_OFFICIAL_NEWS_ENABLED = 'tfbz_official_news_enabled';
const TFBZ_OFFICIAL_NEWS_LOG = 'tfbz_official_news_log';
const TFBZ_OFFICIAL_NEWS_SOURCES = 'tfbz_official_news_sources';

require_once __DIR__ . '/editorial.php';
require_once __DIR__ . '/artwork.php';
require_once __DIR__ . '/drafts.php';
require_once __DIR__ . '/second-hand.php';
require_once __DIR__ . '/settings.php';
require_once __DIR__ . '/scheduler.php';
require_once __DIR__ . '/templates.php';
require_once __DIR__ . '/catalog-events.php';

add_action( 'admin_menu', static function () {
	add_options_page( 'TFIBuzzZone Newsroom', 'TFIBuzzZone Newsroom', 'manage_options', 'tfbz-official-news', 'tfbz_official_news_admin' );
} );

function tfbz_official_news_default_sources(): string {
	if ( function_exists( 'tfbz_catalog_config' ) ) {
		$lines = array();
		foreach ( tfbz_catalog_config()['first_hand'] ?? array() as $source ) {
			if ( ! empty( $source['auto_publish'] ) && isset( $source['channel_id'], $source['handle'], $source['name'] ) ) {
				$lines[] = implode( ' | ', array( $source['channel_id'], $source['handle'], $source['name'] ) );
			}
		}
		return implode( "\n", $lines );
	}
	return "UCKZSn5C-RzrLjuWJF8wWiDw | @mythrimoviemakers | Mythri Movie Makers\n"
		. "UCiJfiEg1FImWsVuEu0L8X6Q | @geethaarts | Geetha Arts";
}

function tfbz_official_news_parse_sources( string $input ) {
	$channels = array();
	$handles = array();
	foreach ( preg_split( '/\R/u', $input ) ?: array() as $index => $line ) {
		if ( '' === trim( $line ) ) {
			continue;
		}
		$parts = array_map( 'trim', explode( '|', $line ) );
		if ( 3 !== count( $parts ) ) {
			return new WP_Error( 'news_source_format', sprintf( 'Source line %d needs a channel ID, @handle and studio name.', $index + 1 ) );
		}
		list( $channel_id, $handle, $name ) = $parts;
		$handle = strtolower( $handle );
		$name = sanitize_text_field( $name );
		if ( ! preg_match( '/^UC[A-Za-z0-9_-]{22}$/D', $channel_id ) || ! preg_match( '/^@[a-z0-9._-]{3,30}$/D', $handle ) || '' === $name ) {
			return new WP_Error( 'news_source_format', sprintf( 'Check the channel ID, @handle and studio name on source line %d.', $index + 1 ) );
		}
		if ( isset( $channels[ $channel_id ] ) || isset( $handles[ $handle ] ) ) {
			return new WP_Error( 'news_source_duplicate', sprintf( 'Source line %d repeats a channel ID or handle.', $index + 1 ) );
		}
		$channels[ $channel_id ] = array( 'name' => $name, 'handle' => $handle );
		$handles[ $handle ] = true;
	}
	return $channels;
}

function tfbz_official_news_sanitize_sources( $input ): string {
	$channels = is_string( $input ) ? tfbz_official_news_parse_sources( $input ) : new WP_Error( 'news_source_format', 'The source list must be text.' );
	if ( is_wp_error( $channels ) ) {
		add_settings_error( TFBZ_OFFICIAL_NEWS_SOURCES, $channels->get_error_code(), $channels->get_error_message() );
		return (string) get_option( TFBZ_OFFICIAL_NEWS_SOURCES, tfbz_official_news_default_sources() );
	}
	$lines = array();
	foreach ( $channels as $channel_id => $source ) {
		$lines[] = implode( ' | ', array( $channel_id, $source['handle'], $source['name'] ) );
	}
	return implode( "\n", $lines );
}

function tfbz_official_news_channels(): array {
	$defaults = tfbz_official_news_default_sources();
	$channels = tfbz_official_news_parse_sources( (string) get_option( TFBZ_OFFICIAL_NEWS_SOURCES, $defaults ) );
	if ( is_wp_error( $channels ) || ! function_exists( 'tfbz_catalog_config' ) ) {
		return is_wp_error( $channels ) ? array() : $channels;
	}
	$approved = tfbz_official_news_parse_sources( $defaults );
	if ( is_wp_error( $approved ) ) {
		return array();
	}
	return array_intersect_key( $approved, array_filter( $channels, static function ( $source, $id ) use ( $approved ) {
		return ( $approved[ $id ]['handle'] ?? null ) === $source['handle'];
	}, ARRAY_FILTER_USE_BOTH ) );
}

function tfbz_official_news_get( $url ) {
	$result = wp_safe_remote_get( $url, array( 'timeout' => 6, 'redirection' => 0, 'limit_response_size' => 1024 * 512 ) );
	if ( is_wp_error( $result ) ) {
		return $result;
	}
	$status = wp_remote_retrieve_response_code( $result );
	return 200 === $status ? wp_remote_retrieve_body( $result ) : new WP_Error( 'source_http_' . $status );
}

function tfbz_official_news_entries( $body, $channel_id ) {
	if ( ! function_exists( 'simplexml_load_string' ) || false !== stripos( $body, '<!DOCTYPE' ) ) {
		return new WP_Error( 'unsupported_feed' );
	}
	$feed = simplexml_load_string( $body, 'SimpleXMLElement', LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING );
	$atom = 'http://www.w3.org/2005/Atom';
	$yt = 'http://www.youtube.com/xml/schemas/2015';
	if ( false === $feed || 'feed' !== $feed->getName() ) {
		return new WP_Error( 'unverified_channel_feed' );
	}
	$feed_channel = (string) ( $feed->children( $yt )->channelId ?? '' );
	// Some channel feeds omit the UC prefix at the feed level. Keep exact entry
	// channel and oEmbed verification before a video can qualify.
	if ( ! in_array( $feed_channel, array( $channel_id, substr( $channel_id, 2 ) ), true ) ) {
		return new WP_Error( 'unverified_channel_feed' );
	}
	$entries = array();
	foreach ( $feed->children( $atom )->entry as $entry ) {
		$data = $entry->children( $yt );
		if ( $channel_id !== (string) $data->channelId ) {
			continue;
		}
		$entries[] = array(
			'id'        => (string) $data->videoId,
			'channel'   => (string) $data->channelId,
			'title'     => (string) $entry->title,
			'published' => (string) $entry->published,
		);
	}
	return $entries;
}

function tfbz_official_news_subject( $title ) {
	$parts = preg_split( '/\s*[|｜]\s*/u', trim( $title ), 2 );
	$heading = $parts[0] ?? '';
	if ( preg_match( '/\b(?:rumou?rs?|leak(?:ed)?|alleg(?:ed|ations?)|controversy|exposed|arrest(?:ed)?|affair|divorce|reaction|breakdown|launch event|promo|fan\s*made|concept)\b/iu', $title ) ) {
		return null;
	}
	if ( preg_match( '/^(.+?)\s*(?:[–—:\-]\s*)?\s+(?:Official\s+Theatrical\s+Release\s+Date\s*[:–—-]\s*|In\s+(?:Theatres|Theaters|Cinemas)\s+(?:On|From)\s+)(\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4}|[A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})$/iu', $heading, $matches ) ) {
		$date = tfbz_official_news_release_date( $matches[2] );
		return $date ? array( 'film' => trim( $matches[1], " -\t" ), 'type' => 'release-date', 'release_date' => $date ) : null;
	}
	if ( ! preg_match( '/^(.+?)\s*(?:[–—:\-]\s*)?\s+Official\s+(?:(?:Telugu|Theatrical)\s+)?(Trailer|Teaser|Glimpse)(?:\s*\(Telugu\))?$/iu', $heading, $matches ) ) {
		return null;
	}
	return array( 'film' => trim( $matches[1], " -\t" ), 'type' => strtolower( $matches[2] ) );
}

function tfbz_official_news_release_date( $value ) {
	$value = preg_replace( '/(?<=\d)(?:st|nd|rd|th)\b|,/i', '', $value );
	$value = preg_replace( '/\s+/', ' ', $value );
	$zone = new DateTimeZone( 'Asia/Kolkata' );
	foreach ( array( 'Y-m-d', 'j F Y', 'j M Y', 'F j Y', 'M j Y' ) as $format ) {
		$date = DateTimeImmutable::createFromFormat( '!' . $format, $value, $zone );
		$errors = DateTimeImmutable::getLastErrors();
		if ( $date && ( false === $errors || ( 0 === $errors['warning_count'] && 0 === $errors['error_count'] ) ) ) {
			return $date->format( 'Y-m-d' );
		}
	}
	return null;
}

function tfbz_official_news_film( $title ) {
	if ( function_exists( 'tfbz_catalog_find' ) ) {
		$id = tfbz_catalog_find( 'movie', 0, $title );
		return ! is_wp_error( $id ) && $id && 'publish' === get_post_status( $id ) && has_term( 'telugu', 'tfbz_film_language', $id )
			? get_post( $id ) : null;
	}
	$films = get_posts( array(
		'post_type' => 'tfbz_movie',
		'post_status' => 'publish',
		'numberposts' => 30,
		// Include any matching language so an ambiguous title cannot be assigned to Telugu.
		's' => $title,
		'search_columns' => array( 'post_title' ),
		'suppress_filters' => true,
	) );
	if ( 30 === count( $films ) ) {
		return null;
	}
	$fold = static function ( $value ) {
		return function_exists( 'mb_strtolower' ) ? mb_strtolower( $value, 'UTF-8' ) : strtolower( $value );
	};
	$films = array_values( array_filter( $films, static function ( $film ) use ( $title, $fold ) {
		$film_title = preg_replace( '/\s+\(\d{4}\)$/u', '', $film->post_title );
		return $fold( $film_title ) === $fold( $title );
	} ) );
	if ( 1 !== count( $films ) || ! has_term( 'telugu', 'tfbz_film_language', $films[0] ) ) {
		return null;
	}
	return $films[0];
}

function tfbz_official_news_verify( $entry, $channel_id, $channel ) {
	$start = strtotime( $entry['published'] );
	if ( $channel_id !== $entry['channel'] || ! preg_match( '/^[A-Za-z0-9_-]{11}$/D', $entry['id'] )
		|| false === $start || $start > time() || $start < time() - 2 * DAY_IN_SECONDS ) {
		return new WP_Error( 'stale_or_unverified_upload' );
	}
	$subject = tfbz_official_news_subject( $entry['title'] );
	if ( ! $subject ) {
		return new WP_Error( 'no_exact_telugu_announcement_match' );
	}
	$release_date = $subject['release_date'] ?? null;
	$today = wp_date( 'Y-m-d', time(), new DateTimeZone( 'Asia/Kolkata' ) );
	if ( $release_date && $release_date < $today ) {
		return new WP_Error( 'past_release_date' );
	}
	$url = 'https://www.youtube.com/watch?v=' . $entry['id'];
	$response = tfbz_official_news_get( add_query_arg( 'url', $url, 'https://www.youtube.com/oembed' ) );
	$video = is_wp_error( $response ) ? null : json_decode( $response, true );
	$author = wp_parse_url( $video['author_url'] ?? '' );
	$verified_path = strtolower( rtrim( $author['path'] ?? '', '/' ) );
	$embedded = preg_match( '~https://(?:www\.)?youtube(?:-nocookie)?\.com/embed/' . preg_quote( $entry['id'], '~' ) . '[?"]~', $video['html'] ?? '' );
	if ( 'video' !== ( $video['type'] ?? '' ) || $entry['title'] !== ( $video['title'] ?? '' )
		|| 'https' !== ( $author['scheme'] ?? '' ) || 'www.youtube.com' !== ( $author['host'] ?? '' )
		|| ! in_array( $verified_path, array( '/' . $channel['handle'], '/channel/' . strtolower( $channel_id ) ), true )
		|| ! $embedded ) {
		return new WP_Error( 'official_video_not_verified' );
	}

	$film = tfbz_official_news_film( $subject['film'] );
	$tmdb_id = 0;
	if ( ! $film && function_exists( 'tfbz_catalog_find' ) &&
		0 === tfbz_catalog_find( 'movie', 0, $subject['film'] ) ) {
		$year = $release_date ? (int) substr( $release_date, 0, 4 ) : 0;
		$match = tfbz_catalog_tmdb_find( 'movie', $subject['film'], $year );
		$data = is_wp_error( $match ) ? null : tfbz_catalog_tmdb_details( 'movie', $match );
		if ( is_array( $data ) && 'te' === ( $data['original_language'] ?? '' ) ) {
			$tmdb_id = $match;
		}
	}
	if ( ! $film && ! $tmdb_id ) {
		return new WP_Error( 'no_exact_telugu_announcement_match' );
	}
	return array( 'video' => $entry['id'], 'film' => $film, 'type' => $subject['type'],
		'studio' => $channel['name'], 'date' => $start, 'url' => $url, 'release_date' => $release_date,
		'catalog_title' => $subject['film'], 'tmdb_id' => $tmdb_id,
		'subject_key' => $film ? (string) $film->ID : 'tmdb-' . $tmdb_id );
}

function tfbz_official_news_brief( $fact ): array {
	$film = $fact['film'];
	$title = wp_strip_all_tags( preg_replace( '/\s+\(\d{4}\)$/u', '', $film->post_title ?? $fact['catalog_title'] ) );
	$evidence = sprintf( '%s posted the official %s for %s on %s.',
		$fact['studio'], $fact['type'], $title, wp_date( 'j F Y', $fact['date'], new DateTimeZone( 'Asia/Kolkata' ) ) );
	if ( $fact['release_date'] ) {
		$evidence = sprintf( '%s announced on %s that %s is scheduled for a theatrical release on %s.',
			$fact['studio'], wp_date( 'j F Y', $fact['date'], new DateTimeZone( 'Asia/Kolkata' ) ), $title, $fact['release_date'] );
	}
	$brief = array(
		'event_id' => 'official-' . $fact['type'] . '-' . ( $fact['subject_key'] ?? $film->ID ),
		'title' => $title,
		'media_type' => 'movie',
		'category' => 'Telugu Cinema',
		'is_second_hand' => false,
		'newly_announced' => (bool) $fact['release_date'],
		'evidence' => $evidence,
		'video_id' => $fact['video'],
		'sources' => array( array( 'name' => $fact['studio'], 'url' => $fact['url'] ) ),
	);
	if ( ! empty( $fact['tmdb_id'] ) ) {
		$brief['tmdb_id'] = $fact['tmdb_id'];
	}
	if ( $film && preg_match( '/\((\d{4})\)$/u', $film->post_title, $year ) ) {
		$brief['year'] = (int) $year[1];
	}
	if ( $film && $brief['newly_announced'] ) {
		$credits = json_decode( (string) get_post_meta( $film->ID, 'tfbz_credits', true ), true );
		$leads = array();
		foreach ( is_array( $credits ) ? $credits : array() as $credit ) {
			if ( preg_match( '/^lead(?: actor| actress| cast)?$/i', $credit['role'] ?? '' ) && ! empty( $credit['person_id'] ) ) {
				$leads[] = (int) $credit['person_id'];
			}
		}
		$leads = array_values( array_unique( $leads ) );
		if ( 1 === count( $leads ) ) {
			$brief['lead_person_id'] = $leads[0];
		}
	}
	return $brief;
}

function tfbz_official_news_run( $preview ) {
	$report = array( 'checked_at' => gmdate( DATE_ATOM ), 'results' => array() );
	if ( function_exists( 'tfbz_catalog_module' ) && ! tfbz_catalog_module( 'news_feed' ) ) {
		$report['status'] = 'editorial_module_disabled';
		return $report;
	}
	$verified = array();
	$release_dates = array();
	$category = get_category_by_slug( 'telugu' );
	if ( ! $category ) {
		$report['status'] = 'missing_telugu_news_category';
		return $report;
	}
	$author = get_user_by( 'login', 'tfibuzzzone' );
	if ( ! $author || ! user_can( $author, 'edit_posts' ) ) {
		$report['status'] = 'missing_newsroom_author';
		return $report;
	}
	$channels = tfbz_official_news_channels();
	if ( ! $channels ) {
		$report['status'] = 'no_official_sources_configured';
	}
	foreach ( $channels as $channel_id => $channel ) {
		$body = tfbz_official_news_get( add_query_arg( 'channel_id', $channel_id, 'https://www.youtube.com/feeds/videos.xml' ) );
		$entries = is_wp_error( $body ) ? $body : tfbz_official_news_entries( $body, $channel_id );
		if ( is_wp_error( $entries ) ) {
			$report['results'][] = array( 'studio' => $channel['name'], 'status' => $entries->get_error_code() );
			continue;
		}
		foreach ( $entries as $entry ) {
			$fact = tfbz_official_news_verify( $entry, $channel_id, $channel );
			$index = count( $report['results'] );
			$report['results'][ $index ] = array(
				'studio' => $channel['name'],
				'source' => preg_match( '/^[A-Za-z0-9_-]{11}$/D', $entry['id'] ) ? 'https://www.youtube.com/watch?v=' . $entry['id'] : null,
			);
			if ( is_wp_error( $fact ) ) {
				$report['results'][ $index ]['status'] = $fact->get_error_code();
				continue;
			}
			$verified[ $index ] = $fact;
			if ( $fact['release_date'] ) {
				$release_dates[ $fact['subject_key'] ][ $fact['release_date'] ] = true;
			}
		}
	}
	$processed = 0;
	foreach ( $verified as $index => $fact ) {
		if ( $processed >= 3 ) {
			$report['results'][ $index ]['status'] = 'deferred_to_next_run';
			continue;
		}
		$studio_event = array(
			'verified_official' => true,
			'kind' => $fact['release_date'] ? 'release' : $fact['type'],
			'date' => $fact['release_date'] ?: wp_date( 'Y-m-d', $fact['date'], new DateTimeZone( 'Asia/Kolkata' ) ),
		);
		$result = $fact['release_date'] && count( $release_dates[ $fact['subject_key'] ] ) > 1
			? array( 'status' => 'conflicting_release_dates' )
			: tfbz_editorial_run( tfbz_official_news_brief( $fact ), (int) $author->ID, $preview, true, $studio_event );
		$report['results'][ $index ] += $result;
		if ( 'already_covered' !== $result['status'] ) {
			++$processed;
		}
	}
	$report['second_hand'] = tfbz_editorial_run_second_hand_feed( (int) $author->ID, $preview );
	return $report;
}
