<?php
/**
 * Plugin Name: TFIBuzzZone Official News
 * Description: Verifies official Telugu cinema announcements and generates editorial drafts from WordPress cron.
 * Version: 1.5.0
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

add_filter( 'cron_schedules', function ( $schedules ) {
	$schedules['tfbz_news_half_hour'] = array( 'interval' => TFBZ_OFFICIAL_NEWS_INTERVAL, 'display' => 'Every 30 minutes (TFIBuzzZone)' );
	return $schedules;
} );
register_activation_hook( __FILE__, 'tfbz_official_news_schedule' );

function tfbz_official_news_schedule() {
	if ( 'tfbz_news_half_hour' === wp_get_schedule( TFBZ_OFFICIAL_NEWS_HOOK ) ) {
		return;
	}
	wp_clear_scheduled_hook( TFBZ_OFFICIAL_NEWS_HOOK );
	wp_schedule_event( time() + 60, 'tfbz_news_half_hour', TFBZ_OFFICIAL_NEWS_HOOK );
}

register_deactivation_hook( __FILE__, function () {
	wp_clear_scheduled_hook( TFBZ_OFFICIAL_NEWS_HOOK );
} );
add_action( TFBZ_OFFICIAL_NEWS_HOOK, 'tfbz_official_news_cron' );
add_action( 'admin_menu', function () {
	add_options_page( 'TFIBuzzZone Official News', 'TFIBuzzZone Official News', 'manage_options', 'tfbz-official-news', 'tfbz_official_news_admin' );
} );
add_action( 'admin_init', function () {
	tfbz_official_news_schedule();
	register_setting( 'tfbz_official_news', TFBZ_OFFICIAL_NEWS_ENABLED, array( 'type' => 'boolean' ) );
	register_setting( 'tfbz_official_news', TFBZ_OFFICIAL_NEWS_SOURCES, array(
		'type' => 'string', 'sanitize_callback' => 'tfbz_official_news_sanitize_sources',
	) );
} );
add_action( 'admin_post_tfbz_official_news_preview', function () {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'Administrator access required.', '', array( 'response' => 403 ) );
	}
	check_admin_referer( 'tfbz_official_news_preview' );
	update_option( 'tfbz_official_news_preview', tfbz_official_news_run( true ), false );
	wp_safe_redirect( admin_url( 'options-general.php?page=tfbz-official-news' ) );
	exit;
} );

function tfbz_official_news_cron() {
	if ( ! get_option( TFBZ_OFFICIAL_NEWS_ENABLED, false ) ) {
		return;
	}
	global $wpdb;
	$slot = intdiv( time(), TFBZ_OFFICIAL_NEWS_INTERVAL );
	$claimed = $wpdb->query( $wpdb->prepare(
		"INSERT INTO {$wpdb->options} (option_name, option_value, autoload)
		 VALUES ('tfbz_official_news_last_slot', %d, 'no')
		 ON DUPLICATE KEY UPDATE option_value = GREATEST(CAST(option_value AS UNSIGNED), %d)",
		$slot,
		$slot
	) );
	if ( false === $claimed ) {
		update_option( TFBZ_OFFICIAL_NEWS_LOG, array( 'checked_at' => gmdate( DATE_ATOM ), 'status' => 'claim_failed' ), false );
	} elseif ( $claimed > 0 ) {
		update_option( TFBZ_OFFICIAL_NEWS_LOG, tfbz_official_news_run( false ), false );
	}
}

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
	if ( false === $feed || 'feed' !== $feed->getName() || $channel_id !== (string) ( $feed->children( $yt )->channelId ?? '' ) ) {
		return new WP_Error( 'unverified_channel_feed' );
	}
	$entries = array();
	foreach ( $feed->children( $atom )->entry as $entry ) {
		$data = $entry->children( $yt );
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
	if ( preg_match( '/\b(?:rumou?rs?|leak(?:ed)?|alleg(?:ed|ations?)|controversy|exposed|arrest(?:ed)?|affair|divorce|reaction|breakdown|launch event|glimpse|promo|fan\s*made|concept)\b/iu', $title ) ) {
		return null;
	}
	if ( preg_match( '/^(.+?)\s*(?:[–—:\-]\s*)?\s+(?:Official\s+Theatrical\s+Release\s+Date\s*[:–—-]\s*|In\s+(?:Theatres|Theaters|Cinemas)\s+(?:On|From)\s+)(\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4}|[A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})$/iu', $heading, $matches ) ) {
		$date = tfbz_official_news_release_date( $matches[2] );
		return $date ? array( 'film' => trim( $matches[1], " -\t" ), 'type' => 'release-date', 'release_date' => $date ) : null;
	}
	if ( ! preg_match( '/^(.+?)\s*(?:[–—:\-]\s*)?\s+Official\s+(?:(?:Telugu|Theatrical)\s+)?(Trailer|Teaser)(?:\s*\(Telugu\))?$/iu', $heading, $matches ) ) {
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
	foreach ( $verified as $index => $fact ) {
		$result = $fact['release_date'] && count( $release_dates[ $fact['subject_key'] ] ) > 1
			? array( 'status' => 'conflicting_release_dates' )
			: tfbz_editorial_run( tfbz_official_news_brief( $fact ), (int) $author->ID, $preview, true );
		$report['results'][ $index ] += $result;
	}
	$report['second_hand'] = tfbz_editorial_run_second_hand_feed( (int) $author->ID, $preview );
	return $report;
}

function tfbz_official_news_admin() {
	?>
	<div class="wrap">
		<h1>TFIBuzzZone Official News</h1>
		<p>WordPress checks configured sources every 30 minutes and publishes eligible news when enabled.</p>
		<form method="post" action="options.php">
			<?php settings_fields( 'tfbz_official_news' ); ?>
			<label><input type="checkbox" name="<?php echo esc_attr( TFBZ_OFFICIAL_NEWS_ENABLED ); ?>" value="1" <?php checked( (bool) get_option( TFBZ_OFFICIAL_NEWS_ENABLED ) ); ?>> Automatically publish verified news</label>
			<h2><label for="tfbz-official-news-sources">Production house and distributor sources</label></h2>
			<p id="tfbz-official-news-source-help">Enable a channel from the central source list using <code>channel ID | @handle | studio name</code>. Remove a line to stop checking that channel. If the saved list is empty, intake pauses. Use the source preview to confirm changes.</p>
			<textarea id="tfbz-official-news-sources" name="<?php echo esc_attr( TFBZ_OFFICIAL_NEWS_SOURCES ); ?>" rows="8" class="large-text code" aria-describedby="tfbz-official-news-source-help"><?php echo esc_textarea( (string) get_option( TFBZ_OFFICIAL_NEWS_SOURCES, tfbz_official_news_default_sources() ) ); ?></textarea>
			<?php submit_button(); ?>
		</form>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="tfbz_official_news_preview">
			<?php wp_nonce_field( 'tfbz_official_news_preview' ); ?>
			<?php submit_button( 'Check sources without publishing', 'secondary' ); ?>
		</form>
		<h2>Connections</h2>
		<p>OpenAI: <?php echo defined( 'TFBZ_EDITORIAL_OPENAI_KEY' ) && TFBZ_EDITORIAL_OPENAI_KEY && defined( 'TFBZ_EDITORIAL_OPENAI_MODEL' ) && TFBZ_EDITORIAL_OPENAI_MODEL ? 'Configured' : 'Key or model missing'; ?>.</p>
		<p>Verified second-hand feed: <?php echo defined( 'TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED' ) && TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED ? 'Configured' : 'Feed URL missing'; ?>.</p>
		<h2>Next scheduled check</h2>
		<p><?php $next = wp_next_scheduled( TFBZ_OFFICIAL_NEWS_HOOK ); echo $next ? esc_html( wp_date( 'j F Y H:i T', $next, new DateTimeZone( 'Asia/Kolkata' ) ) ) : 'Unscheduled'; ?></p>
		<h2>Latest preview</h2>
		<pre><?php echo esc_html( wp_json_encode( get_option( 'tfbz_official_news_preview' ), JSON_PRETTY_PRINT ) ); ?></pre>
		<h2>Last scheduled run</h2>
		<pre><?php echo esc_html( wp_json_encode( get_option( TFBZ_OFFICIAL_NEWS_LOG ), JSON_PRETTY_PRINT ) ); ?></pre>
	</div>
	<?php
}
