<?php
/**
 * Plugin Name: TFIBuzzZone Official News
 * Description: Verifies and publishes official Telugu cinema announcements from WordPress cron.
 * Version: 1.0.0
 * Requires PHP: 7.4
 */

defined( 'ABSPATH' ) || exit;

const TFBZ_OFFICIAL_NEWS_HOOK = 'tfbz_official_news_hourly';
const TFBZ_OFFICIAL_NEWS_ENABLED = 'tfbz_official_news_enabled';
const TFBZ_OFFICIAL_NEWS_LOG = 'tfbz_official_news_log';

register_activation_hook( __FILE__, function () {
	if ( ! wp_next_scheduled( TFBZ_OFFICIAL_NEWS_HOOK ) ) {
		wp_schedule_event( time() + MINUTE_IN_SECONDS, 'hourly', TFBZ_OFFICIAL_NEWS_HOOK );
	}
} );
register_deactivation_hook( __FILE__, function () {
	wp_clear_scheduled_hook( TFBZ_OFFICIAL_NEWS_HOOK );
} );
add_action( TFBZ_OFFICIAL_NEWS_HOOK, 'tfbz_official_news_cron' );
add_action( 'admin_menu', function () {
	add_options_page( 'TFIBuzzZone Official News', 'TFIBuzzZone Official News', 'manage_options', 'tfbz-official-news', 'tfbz_official_news_admin' );
} );
add_action( 'admin_init', function () {
	register_setting( 'tfbz_official_news', TFBZ_OFFICIAL_NEWS_ENABLED, array( 'type' => 'boolean' ) );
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
	$hour = (int) current_datetime()->setTimezone( new DateTimeZone( 'Asia/Kolkata' ) )->format( 'G' );
	if ( $hour < 7 || $hour > 22 ) {
		return;
	}
	global $wpdb;
	$slot = intdiv( time(), HOUR_IN_SECONDS );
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

function tfbz_official_news_channels() {
	return array(
		'UCKZSn5C-RzrLjuWJF8wWiDw' => array( 'name' => 'Mythri Movie Makers', 'handle' => '@mythrimoviemakers' ),
		'UCiJfiEg1FImWsVuEu0L8X6Q' => array( 'name' => 'Geetha Arts', 'handle' => '@geethaarts' ),
	);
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
	$film = $subject ? tfbz_official_news_film( $subject['film'] ) : null;
	if ( ! $film ) {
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

	return array( 'video' => $entry['id'], 'film' => $film, 'type' => $subject['type'],
		'studio' => $channel['name'], 'date' => $start, 'url' => $url, 'release_date' => $release_date );
}

function tfbz_official_news_post( $fact, $category, $author_id ) {
	$film = $fact['film'];
	$film_name = wp_strip_all_tags( preg_replace( '/\s+\(\d{4}\)$/u', '', $film->post_title ) );
	$url = esc_url( $fact['url'] );
	$film_url = esc_url( get_permalink( $film ) );
	$date = wp_date( 'j F Y', $fact['date'], new DateTimeZone( 'Asia/Kolkata' ) );
	$source_name = $fact['studio'] . ' official ' . $fact['type'];
	$title = sprintf( '%s releases the official %s for %s', $fact['studio'], $fact['type'], $film_name );
	$intro = sprintf( '%s released the official %s for <a href="%s">%s</a> on %s.',
		esc_html( $fact['studio'] ), esc_html( $fact['type'] ), $film_url, esc_html( $film_name ), esc_html( $date ) );
	if ( $fact['release_date'] ) {
		$release = ( new DateTimeImmutable( $fact['release_date'], new DateTimeZone( 'Asia/Kolkata' ) ) )->format( 'j F Y' );
		$source_name = $fact['studio'] . ' official theatrical release announcement';
		$title = sprintf( '%s announces a %s theatrical release for %s', $fact['studio'], $release, $film_name );
		$intro = sprintf( '%s announced on %s that <a href="%s">%s</a> is scheduled to open in theatres on %s.',
			esc_html( $fact['studio'] ), esc_html( $date ), $film_url, esc_html( $film_name ), esc_html( $release ) );
	}
	$body = sprintf(
		"<!-- wp:paragraph --><p>%s</p><!-- /wp:paragraph -->\n\n" .
		'<!-- wp:embed {"url":"%s","type":"video","providerNameSlug":"youtube"} -->' . "\n" .
		'<figure class="wp-block-embed is-type-video is-provider-youtube wp-block-embed-youtube"><div class="wp-block-embed__wrapper">' . "\n%s\n" .
		'</div></figure><!-- /wp:embed -->' . "\n\n" .
		'<!-- wp:details --><details class="wp-block-details"><summary>Sources</summary>' .
		'<!-- wp:paragraph --><p><a href="%s">%s</a></p><!-- /wp:paragraph --></details><!-- /wp:details -->',
		$intro, $url, $url, $url, esc_html( $source_name )
	);
	return array(
		'post_title' => $title,
		'post_content' => $body,
		'post_status' => 'draft',
		'post_type' => 'post',
		'post_author' => $author_id,
		'post_name' => 'official-' . $fact['type'] . '-' . $film->ID,
		'post_category' => array( $category ),
		'meta_input' => array( '_tfbz_news_official_video' => $fact['video'], '_tfbz_news_source_url' => $fact['url'] ),
	);
}

function tfbz_official_news_release( $data, $video, $preview ) {
	$statuses = array( 'publish', 'draft', 'future', 'private', 'pending', 'trash' );
	$existing = get_posts( array(
		'post_status' => $statuses,
		'name' => $data['post_name'],
		'numberposts' => 1,
		'fields' => 'ids',
	) );
	$related = get_posts( array(
		'post_status' => $statuses,
		's' => $video,
		'search_columns' => array( 'post_content' ),
		'numberposts' => 1,
		'fields' => 'ids',
	) );
	if ( $existing || $related ) {
		return array( 'status' => 'already_covered' );
	}
	if ( $preview ) {
		return array( 'status' => 'would_publish', 'title' => $data['post_title'] );
	}
	$id = wp_insert_post( wp_slash( $data ), true );
	if ( is_wp_error( $id ) || ! $id ) {
		return array( 'status' => 'draft_write_failed' );
	}
	$draft = get_post( $id );
	if ( ! $draft || 'draft' !== $draft->post_status || $data['post_title'] !== $draft->post_title
		|| $data['post_content'] !== $draft->post_content || has_post_thumbnail( $id ) ) {
		return array( 'status' => 'draft_did_not_match', 'id' => $id );
	}
	wp_publish_post( $draft );
	if ( 'publish' !== get_post_status( $id ) ) {
		return array( 'status' => 'publish_failed', 'id' => $id );
	}
	return array( 'status' => 'published', 'id' => $id, 'url' => get_permalink( $id ) );
}

function tfbz_official_news_run( $preview ) {
	$report = array( 'checked_at' => gmdate( DATE_ATOM ), 'results' => array() );
	$verified = array();
	$release_dates = array();
	$category = get_category_by_slug( 'telugu' );
	if ( ! $category ) {
		$report['status'] = 'missing_telugu_news_category';
		return $report;
	}
	$author = get_user_by( 'login', 'tfibuzzzone' );
	if ( ! $author || ! user_can( $author, 'publish_posts' ) ) {
		$report['status'] = 'missing_newsroom_author';
		return $report;
	}
	foreach ( tfbz_official_news_channels() as $channel_id => $channel ) {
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
				$release_dates[ $fact['film']->ID ][ $fact['release_date'] ] = true;
			}
		}
	}
	foreach ( $verified as $index => $fact ) {
		$result = $fact['release_date'] && count( $release_dates[ $fact['film']->ID ] ) > 1
			? array( 'status' => 'conflicting_release_dates' )
			: tfbz_official_news_release( tfbz_official_news_post( $fact, (int) $category->term_id, (int) $author->ID ), $fact['video'], $preview );
		$report['results'][ $index ] += $result;
	}
	return $report;
}

function tfbz_official_news_admin() {
	?>
	<div class="wrap">
		<h1>TFIBuzzZone Official News</h1>
		<p>WordPress checks verified studios hourly between 7 AM and 10 PM IST.</p>
		<form method="post" action="options.php">
			<?php settings_fields( 'tfbz_official_news' ); ?>
			<label><input type="checkbox" name="<?php echo esc_attr( TFBZ_OFFICIAL_NEWS_ENABLED ); ?>" value="1" <?php checked( (bool) get_option( TFBZ_OFFICIAL_NEWS_ENABLED ) ); ?>> Publish verified official news briefs</label>
			<?php submit_button(); ?>
		</form>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="tfbz_official_news_preview">
			<?php wp_nonce_field( 'tfbz_official_news_preview' ); ?>
			<?php submit_button( 'Check sources without publishing', 'secondary' ); ?>
		</form>
		<h2>Next scheduled check</h2>
		<p><?php $next = wp_next_scheduled( TFBZ_OFFICIAL_NEWS_HOOK ); echo $next ? esc_html( wp_date( 'j F Y H:i T', $next, new DateTimeZone( 'Asia/Kolkata' ) ) ) : 'Unscheduled'; ?></p>
		<h2>Latest preview</h2>
		<pre><?php echo esc_html( wp_json_encode( get_option( 'tfbz_official_news_preview' ), JSON_PRETTY_PRINT ) ); ?></pre>
		<h2>Last scheduled run</h2>
		<pre><?php echo esc_html( wp_json_encode( get_option( TFBZ_OFFICIAL_NEWS_LOG ), JSON_PRETTY_PRINT ) ); ?></pre>
	</div>
	<?php
}
