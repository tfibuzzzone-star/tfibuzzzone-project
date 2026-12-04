<?php
/**
 * Plugin Name: TFIBuzzZone News Trigger
 * Description: Sends an authenticated request to the newsroom n8n workflow each hour from 7 AM through 10 PM IST.
 * Version: 1.0.0
 * Requires PHP: 7.4
 */

defined( 'ABSPATH' ) || exit;

const TFBZ_NEWS_TRIGGER_HOOK = 'tfbz_news_trigger_hourly';
const TFBZ_NEWS_TRIGGER_SETTINGS = 'tfbz_news_trigger_settings';
const TFBZ_NEWS_TRIGGER_RESULT = 'tfbz_news_trigger_result';

register_activation_hook( __FILE__, 'tfbz_news_trigger_activate' );
register_deactivation_hook( __FILE__, 'tfbz_news_trigger_deactivate' );
add_action( TFBZ_NEWS_TRIGGER_HOOK, 'tfbz_news_trigger_scheduled' );
add_action( 'admin_menu', 'tfbz_news_trigger_menu' );
add_action( 'admin_post_tfbz_news_trigger_save', 'tfbz_news_trigger_save' );
add_action( 'admin_post_tfbz_news_trigger_test', 'tfbz_news_trigger_test' );

function tfbz_news_trigger_now() {
	return new DateTimeImmutable( 'now', new DateTimeZone( 'Asia/Kolkata' ) );
}

function tfbz_news_trigger_activate() {
	if ( false === wp_next_scheduled( TFBZ_NEWS_TRIGGER_HOOK ) ) {
		$now  = tfbz_news_trigger_now();
		$next = $now->setTime( (int) $now->format( 'G' ), 0 )->modify( '+1 hour' );
		$result = wp_schedule_event( $next->getTimestamp(), 'hourly', TFBZ_NEWS_TRIGGER_HOOK, array(), true );
		if ( is_wp_error( $result ) ) {
			tfbz_news_trigger_record( 'WordPress could not schedule the hourly event.' );
		}
	}
}

function tfbz_news_trigger_deactivate() {
	wp_clear_scheduled_hook( TFBZ_NEWS_TRIGGER_HOOK );
}

function tfbz_news_trigger_scheduled() {
	$hour = (int) tfbz_news_trigger_now()->format( 'G' );
	if ( $hour >= 7 && $hour <= 22 ) {
		tfbz_news_trigger_send( false );
	}
}

function tfbz_news_trigger_base64url( $value ) {
	return rtrim( strtr( base64_encode( $value ), '+/', '-_' ), '=' );
}

function tfbz_news_trigger_token( $secret, $dry_run ) {
	$time = time();
	$header = tfbz_news_trigger_base64url( '{"alg":"HS256","typ":"JWT"}' );
	$claims = tfbz_news_trigger_base64url(
		wp_json_encode(
			array(
				'iat'     => $time,
				'exp'     => $time + 120,
				'siteUrl' => home_url( '/' ),
				'dryRun'  => $dry_run,
			)
		)
	);
	$unsigned = $header . '.' . $claims;
	return $unsigned . '.' . tfbz_news_trigger_base64url( hash_hmac( 'sha256', $unsigned, $secret, true ) );
}

function tfbz_news_trigger_send( $dry_run ) {
	$settings = get_option( TFBZ_NEWS_TRIGGER_SETTINGS, array() );
	if ( empty( $settings['url'] ) || empty( $settings['secret'] ) ) {
		if ( $dry_run ) {
			tfbz_news_trigger_record( 'Save the webhook URL and shared secret before sending a test.' );
		}
		return;
	}

	$response = wp_safe_remote_post(
		$settings['url'],
		array(
			'timeout'     => 10,
			'redirection' => 0,
			'headers'     => array(
				'Content-Type'  => 'application/json',
				'Authorization' => 'Bearer ' . tfbz_news_trigger_token( $settings['secret'], $dry_run ),
			),
			'body'        => '{}',
		)
	);

	$context = $dry_run ? 'Dry run' : 'Scheduled run';
	if ( is_wp_error( $response ) ) {
		tfbz_news_trigger_record( $context . ' could not reach the webhook.' );
		return;
	}
	$status = wp_remote_retrieve_response_code( $response );
	if ( $status >= 200 && $status < 300 ) {
		tfbz_news_trigger_record( $context . ' accepted by n8n. See n8n for the execution result.' );
		return;
	}
	tfbz_news_trigger_record( $context . ' received HTTP ' . $status . ' from n8n.' );
}

function tfbz_news_trigger_record( $message ) {
	update_option( TFBZ_NEWS_TRIGGER_RESULT, tfbz_news_trigger_now()->format( 'Y-m-d H:i' ) . ' IST — ' . $message, false );
}

function tfbz_news_trigger_menu() {
	add_options_page( 'TFIBuzzZone News Trigger', 'TFIBuzzZone News Trigger', 'manage_options', 'tfbz-news-trigger', 'tfbz_news_trigger_page' );
}

function tfbz_news_trigger_require_admin( $action ) {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'You do not have permission to manage this trigger.', '', array( 'response' => 403 ) );
	}
	check_admin_referer( $action );
}

function tfbz_news_trigger_save() {
	tfbz_news_trigger_require_admin( 'tfbz_news_trigger_save' );

	$settings = get_option( TFBZ_NEWS_TRIGGER_SETTINGS, array() );
	$raw_url = isset( $_POST['webhook_url'] ) && is_string( $_POST['webhook_url'] ) ? trim( wp_unslash( $_POST['webhook_url'] ) ) : '';
	$secret = isset( $_POST['webhook_secret'] ) && is_string( $_POST['webhook_secret'] ) ? wp_unslash( $_POST['webhook_secret'] ) : '';
	$url = esc_url_raw( $raw_url, array( 'https' ) );
	$parts = wp_parse_url( $url );
	$status = 'saved';
	if ( '' === $raw_url ) {
		$settings['url'] = '';
	} elseif ( ! $parts || 'https' !== ( $parts['scheme'] ?? '' ) || empty( $parts['host'] )
		|| isset( $parts['user'] ) || isset( $parts['pass'] ) || isset( $parts['fragment'] ) || ! wp_http_validate_url( $url ) ) {
		$status = 'invalid';
	} else {
		$settings['url'] = $url;
	}

	if ( '' !== $secret ) {
		if ( ! preg_match( '/\A[\x21-\x7E]{32,256}\z/D', $secret ) ) {
			$status = 'invalid';
		} else {
			$settings['secret'] = $secret;
		}
	}
	if ( 'saved' === $status ) {
		update_option( TFBZ_NEWS_TRIGGER_SETTINGS, $settings, false );
	}

	wp_safe_redirect( add_query_arg( 'tfbz_status', $status, admin_url( 'options-general.php?page=tfbz-news-trigger' ) ) );
	exit;
}

function tfbz_news_trigger_test() {
	tfbz_news_trigger_require_admin( 'tfbz_news_trigger_test' );
	tfbz_news_trigger_send( true );
	wp_safe_redirect( admin_url( 'options-general.php?page=tfbz-news-trigger' ) );
	exit;
}

function tfbz_news_trigger_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$settings = get_option( TFBZ_NEWS_TRIGGER_SETTINGS, array() );
	$result = get_option( TFBZ_NEWS_TRIGGER_RESULT, '' );
	$next = wp_next_scheduled( TFBZ_NEWS_TRIGGER_HOOK );
	$status = isset( $_GET['tfbz_status'] ) && is_string( $_GET['tfbz_status'] ) ? sanitize_key( wp_unslash( $_GET['tfbz_status'] ) ) : '';
	?>
	<div class="wrap">
		<h1>TFIBuzzZone News Trigger</h1>
		<p>WordPress starts the n8n workflow every hour from 7 AM through 10 PM IST.</p>
		<?php if ( 'saved' === $status ) : ?>
			<div class="notice notice-success"><p>Settings saved.</p></div>
		<?php elseif ( 'invalid' === $status ) : ?>
			<div class="notice notice-error"><p>Enter a public HTTPS webhook URL and a shared secret of 32–256 characters with no spaces.</p></div>
		<?php endif; ?>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="tfbz_news_trigger_save">
			<?php wp_nonce_field( 'tfbz_news_trigger_save' ); ?>
			<p><label for="tfbz-webhook-url">n8n production webhook URL</label><br>
			<input class="regular-text" type="url" id="tfbz-webhook-url" name="webhook_url" value="<?php echo esc_attr( $settings['url'] ?? '' ); ?>"></p>
			<p><label for="tfbz-webhook-secret">Shared secret</label><br>
			<input class="regular-text" type="password" id="tfbz-webhook-secret" name="webhook_secret" autocomplete="new-password">
			<?php if ( ! empty( $settings['secret'] ) ) : ?><br>Leave blank to keep the saved secret.<?php endif; ?></p>
			<?php submit_button(); ?>
		</form>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="tfbz_news_trigger_test">
			<?php wp_nonce_field( 'tfbz_news_trigger_test' ); ?>
			<?php submit_button( 'Send dry-run test', 'secondary' ); ?>
		</form>
		<p>Next WordPress cron check: <?php echo $next ? esc_html( wp_date( 'Y-m-d H:i', $next, new DateTimeZone( 'Asia/Kolkata' ) ) . ' IST' ) : 'Unscheduled'; ?></p>
		<?php if ( '' !== $result ) : ?><p><?php echo esc_html( $result ); ?></p><?php endif; ?>
	</div>
	<?php
}
