<?php
defined( 'ABSPATH' ) || exit;

const TFBZ_NEWSROOM_QUEUE_HOOK = 'tfbz_newsroom_queued_intake';

register_activation_hook( __DIR__ . '/tfbz-official-news.php', 'tfbz_official_news_schedule' );
register_deactivation_hook( __DIR__ . '/tfbz-official-news.php', static function () {
	wp_clear_scheduled_hook( TFBZ_OFFICIAL_NEWS_HOOK );
	wp_unschedule_hook( TFBZ_NEWSROOM_QUEUE_HOOK );
} );
add_action( 'init', 'tfbz_official_news_schedule' );

function tfbz_official_news_schedule(): void {
	if ( 'hourly' === wp_get_schedule( TFBZ_OFFICIAL_NEWS_HOOK ) ) {
		return;
	}
	wp_clear_scheduled_hook( TFBZ_OFFICIAL_NEWS_HOOK );
	wp_schedule_event( time() + 60, 'hourly', TFBZ_OFFICIAL_NEWS_HOOK );
}

function tfbz_newsroom_record_outcome( array $report ): void {
	$results = array_merge( $report['results'] ?? array(), $report['second_hand']['results'] ?? array(), $report['catalog']['results'] ?? array() );
	foreach ( $results as $result ) {
		if ( in_array( $result['status'] ?? '', array( 'published', 'editorial_aborted' ), true ) ) {
			update_option( 'tfbz_newsroom_last_outcome', array(
				'status' => $result['status'], 'checked_at' => gmdate( DATE_ATOM ), 'id' => (int) ( $result['id'] ?? 0 ),
			), false );
		}
	}
}

function tfbz_newsroom_dispatch( string $trigger, bool $preview = false ): array {
	$checked = array( 'checked_at' => gmdate( DATE_ATOM ), 'trigger' => $trigger );
	if ( ! $preview && 'catalog_sample' !== $trigger && ! get_option( TFBZ_OFFICIAL_NEWS_ENABLED, false ) ) {
		return $checked + array( 'status' => 'publishing_paused' );
	}
	if ( $preview ) {
		return tfbz_official_news_run( true ) + $checked + array( 'status' => 'dry_run_complete' );
	}

	// Serialize all publishing runs. A unique option per half-hour also deduplicates scheduled delivery.
	global $wpdb;
	$lock = 'tfbz_newsroom_active_run';
	$lease = time() . ':' . wp_generate_uuid4();
	$claimed = $wpdb->query( $wpdb->prepare(
		"INSERT IGNORE INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s, %s, 'no')",
		$lock, $lease
	) );
	if ( 0 === $claimed ) {
		// Recover if a worker was killed before its shutdown callback ran.
		$claimed = $wpdb->query( $wpdb->prepare(
			"UPDATE {$wpdb->options} SET option_value = %s WHERE option_name = %s AND CAST(option_value AS UNSIGNED) < %d",
			$lease, $lock, time() - 45 * MINUTE_IN_SECONDS
		) );
	}
	if ( 1 !== $claimed ) {
		return $checked + array( 'status' => false === $claimed ? 'claim_failed' : 'run_in_progress' );
	}
	$release = static function () use ( $wpdb, $lock, $lease ) {
		$wpdb->delete( $wpdb->options, array( 'option_name' => $lock, 'option_value' => $lease ) );
	};
	register_shutdown_function( $release );
	try {
		if ( ! in_array( $trigger, array( 'manual', 'catalog_sample' ), true ) ) {
			$slot = intdiv( time(), TFBZ_OFFICIAL_NEWS_INTERVAL );
			$initialized = $wpdb->query(
				"INSERT IGNORE INTO {$wpdb->options} (option_name, option_value, autoload)
				 VALUES ('tfbz_official_news_last_slot', '0', 'no')"
			);
			$claimed_slot = false === $initialized ? false : $wpdb->query( $wpdb->prepare(
				"UPDATE {$wpdb->options} SET option_value = %s
				 WHERE option_name = 'tfbz_official_news_last_slot' AND CAST(option_value AS UNSIGNED) < %d",
				(string) $slot, $slot
			) );
			if ( ! $claimed_slot ) {
				return $checked + array( 'status' => false === $claimed_slot ? 'claim_failed' : 'slot_already_checked' );
			}
			update_option( 'tfbz_newsroom_last_scheduled', $checked + array( 'status' => 'running' ), false );
		}
		if ( 'catalog_sample' === $trigger ) {
			$author = get_user_by( 'login', 'tfibuzzzone' );
			$catalog = $author ? tfbz_newsroom_run_catalog( (int) $author->ID, false, 1 ) : array( 'status' => 'missing_newsroom_author' );
			$report = $checked + array( 'catalog' => $catalog, 'status' => $catalog['status'] );
		} else {
			$report = tfbz_official_news_run( false ) + $checked + array( 'status' => 'complete' );
		}
		tfbz_newsroom_record_outcome( $report );
		if ( ! in_array( $trigger, array( 'manual', 'catalog_sample' ), true ) ) {
			update_option( 'tfbz_newsroom_last_scheduled', $report, false );
		}
		return $report;
	} finally {
		$release();
	}
}

add_action( TFBZ_OFFICIAL_NEWS_HOOK, static function () {
	tfbz_newsroom_dispatch( 'wordpress_backup' );
} );

add_action( TFBZ_NEWSROOM_QUEUE_HOOK, static function ( $slot ) {
	tfbz_newsroom_dispatch( 'github_actions' );
} );

add_action( 'admin_post_tfbz_newsroom_run', static function () {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'Administrator access required.', '', array( 'response' => 403 ) );
	}
	check_admin_referer( 'tfbz_newsroom_run' );
	$preview = empty( $_POST['publish'] ) || ! get_option( TFBZ_OFFICIAL_NEWS_ENABLED, false );
	$report = tfbz_newsroom_dispatch( 'manual', $preview );
	if ( $preview ) {
		update_option( 'tfbz_official_news_preview', $report, false );
	}
	update_option( 'tfbz_newsroom_last_manual', $report, false );
	tfbz_editorial_settings_redirect();
} );

add_action( 'admin_post_tfbz_newsroom_catalog_sample', static function () {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'Administrator access required.', '', array( 'response' => 403 ) );
	}
	check_admin_referer( 'tfbz_newsroom_catalog_sample' );
	update_option( 'tfbz_newsroom_last_manual', tfbz_newsroom_dispatch( 'catalog_sample' ), false );
	tfbz_editorial_settings_redirect();
} );

add_action( 'rest_api_init', static function () {
	register_rest_route( 'tfbz-newsroom/v1', '/intake', array(
		'methods' => WP_REST_Server::CREATABLE,
		'permission_callback' => static function ( $request ) {
			return tfbz_editorial_schedule_authorized( (string) $request->get_header( 'X-TFBZ-Scheduler-Token' ) )
				? true : new WP_Error( 'tfbz_scheduler_unauthorized', 'Scheduler authentication required.', array( 'status' => 401 ) );
		},
		'callback' => static function () {
			if ( ! get_option( TFBZ_OFFICIAL_NEWS_ENABLED, false ) ) {
				return new WP_Error( 'tfbz_publishing_paused', 'Automatic publishing is disabled.', array( 'status' => 409 ) );
			}
			$slot = intdiv( time(), TFBZ_OFFICIAL_NEWS_INTERVAL );
			$args = array( $slot );
			if ( ! wp_next_scheduled( TFBZ_NEWSROOM_QUEUE_HOOK, $args ) ) {
				$queued = wp_schedule_single_event( time() - 1, TFBZ_NEWSROOM_QUEUE_HOOK, $args, true );
				if ( false === $queued || ( is_wp_error( $queued ) && 'duplicate_event' !== $queued->get_error_code() ) ) {
					return new WP_Error( 'tfbz_scheduler_queue_failed', 'Could not queue the editorial intake.', array( 'status' => 503 ) );
				}
			}
			spawn_cron();
			return new WP_REST_Response( array( 'status' => 'queued' ), 202 );
		},
	) );
} );
