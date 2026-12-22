<?php
/**
 * Plugin Name: TBZ OTT
 * Description: Serves the standalone TBZ OTT application on the /ott routes.
 * Version: 1.0.1
 * Requires PHP: 7.4
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function tbz_ott_runtime() {
	return array(
		'mediaBase'  => plugins_url( 'media/', __FILE__ ),
		'apiBase'    => rest_url( 'tbz-ott/v1/' ),
		'restNonce'  => is_user_logged_in() ? wp_create_nonce( 'wp_rest' ) : '',
		'accountUi'  => false,
		'hls'        => is_file( __DIR__ . '/media/hls/master.m3u8' ),
	);
}

function tbz_ott_canvas() {
	$uri = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '';
	$path = wp_parse_url( $uri, PHP_URL_PATH );
	if ( ! is_string( $path ) || ! preg_match( '#^/ott(?:/|$)#', $path ) || is_admin() || wp_doing_ajax() ) {
		return;
	}

	$known = preg_match( '#^/ott(?:/?|/(?:movies|my-list|language(?:/(?:telugu|tamil|hindi|english|malayalam|kannada))?|watch/big-buck-bunny)/?)$#', $path );
	status_header( $known ? 200 : 404 );
	nocache_headers();
	header( 'Content-Type: text/html; charset=UTF-8' );
	header( 'X-Content-Type-Options: nosniff' );

	$version = filemtime( __DIR__ . '/assets/app.js' );
	$stylesheet = add_query_arg( 'v', $version, plugins_url( 'assets/app.css', __FILE__ ) );
	$javascript = add_query_arg( 'v', $version, plugins_url( 'assets/app.js', __FILE__ ) );
	$runtime = wp_json_encode( tbz_ott_runtime(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_QUOT | JSON_HEX_APOS );
	?>
<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="theme-color" content="#0A0C10">
	<meta name="description" content="Watch films and browse regional collections on TBZ OTT.">
	<title>TBZ OTT</title>
	<link rel="stylesheet" href="<?php echo esc_url( $stylesheet ); ?>">
	<script>window.TBZ_OTT_CONFIG = <?php echo $runtime; // Escaped for script context by wp_json_encode. ?>;</script>
	<script type="module" src="<?php echo esc_url( $javascript ); ?>"></script>
</head>
<body>
	<div id="root"></div>
	<noscript>Enable JavaScript to browse the TBZ OTT catalog.</noscript>
</body>
</html>
	<?php
	exit;
}
add_action( 'template_redirect', 'tbz_ott_canvas', -100 );

function tbz_ott_state( $user_id ) {
	$stored = get_user_meta( $user_id, 'tbz_ott_state', true );
	return is_array( $stored ) ? $stored : array( 'list' => array(), 'progress' => array() );
}

function tbz_ott_session() {
	$user = wp_get_current_user();
	$state = tbz_ott_state( $user->ID );
	$state['progress'] = (object) $state['progress'];
	$response = rest_ensure_response(
		array( 'user' => $user->exists() ? array( 'email' => $user->user_email ) : null, 'state' => $state )
	);
	$response->header( 'Cache-Control', 'private, no-store' );
	return $response;
}

function tbz_ott_update_state( WP_REST_Request $request ) {
	$id = get_current_user_id();
	$slug = $request->get_param( 'slug' );
	$kind = $request->get_param( 'kind' );
	if ( 'big-buck-bunny' !== $slug ) {
		return new WP_Error( 'tbz_title', 'Film not found.', array( 'status' => 404 ) );
	}

	for ( $attempt = 0; $attempt < 3; $attempt++ ) {
		$old = get_user_meta( $id, 'tbz_ott_state', true );
		$next = is_array( $old ) ? $old : array( 'list' => array(), 'progress' => array() );
		$saved = $request->get_param( 'saved' );
		$progress = $request->get_param( 'progress' );
		if ( 'list' === $kind && is_bool( $saved ) ) {
			$list = array_values( array_diff( $next['list'], array( $slug ) ) );
			$next['list'] = $saved ? array_merge( array( $slug ), $list ) : $list;
		} elseif ( 'progress' === $kind && is_array( $progress )
			&& isset( $progress['currentTime'], $progress['duration'], $progress['updatedAt'] )
			&& is_numeric( $progress['currentTime'] ) && is_numeric( $progress['duration'] )
			&& is_numeric( $progress['updatedAt'] ) && $progress['duration'] >= 1 && $progress['duration'] <= 86400 ) {
			$now = (int) round( microtime( true ) * 1000 );
			$updated = max( 0, min( $now, (int) $progress['updatedAt'] ) );
			if ( ! isset( $next['progress'][ $slug ] ) || $next['progress'][ $slug ]['updatedAt'] <= $updated ) {
				$next['progress'][ $slug ] = array(
					'currentTime' => max( 0, min( (float) $progress['duration'], (float) $progress['currentTime'] ) ),
					'duration'    => (float) $progress['duration'],
					'updatedAt'   => $updated,
				);
			}
		} else {
			return new WP_Error( 'tbz_state', 'Invalid viewing activity.', array( 'status' => 400 ) );
		}

		if ( $next === $old || ( is_array( $old ) ? update_user_meta( $id, 'tbz_ott_state', $next, $old )
			: add_user_meta( $id, 'tbz_ott_state', $next, true ) ) ) {
			return rest_ensure_response( array( 'saved' => true ) );
		}
	}
	return new WP_Error( 'tbz_sync', 'Please retry the save.', array( 'status' => 409 ) );
}

function tbz_ott_language_alert( WP_REST_Request $request ) {
	$language = $request->get_param( 'language' );
	$email = $request->get_param( 'email' );
	if ( ! in_array( $language, array( 'telugu', 'tamil', 'hindi', 'english', 'malayalam', 'kannada' ), true )
		|| ! is_string( $email ) || strlen( $email ) > 254 || ! is_email( $email ) ) {
		return new WP_Error( 'tbz_alert', 'Choose a language and enter a valid email address.', array( 'status' => 400 ) );
	}

	$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
	$limit_key = 'tbz_ott_alert_' . md5( $ip );
	$count = (int) get_transient( $limit_key );
	if ( $count >= 12 ) {
		return new WP_Error( 'tbz_rate', 'Try again in a few minutes.', array( 'status' => 429 ) );
	}
	set_transient( $limit_key, $count + 1, 10 * MINUTE_IN_SECONDS );

	$email = strtolower( sanitize_email( $email ) );
	$key = 'tbz_ott_optin_' . hash( 'sha256', $language . ':' . $email );
	if ( ! add_option( $key, array( 'language' => $language, 'email' => $email, 'date' => gmdate( 'c' ) ), '', false )
		&& false === get_option( $key, false ) ) {
		return new WP_Error( 'tbz_save', 'The preference could not be saved.', array( 'status' => 503 ) );
	}
	return rest_ensure_response( array( 'saved' => true ) );
}

function tbz_ott_rest_routes() {
	register_rest_route( 'tbz-ott/v1', '/session', array(
		'methods' => 'GET', 'callback' => 'tbz_ott_session', 'permission_callback' => '__return_true',
	) );
	register_rest_route( 'tbz-ott/v1', '/state', array(
		'methods' => 'PUT', 'callback' => 'tbz_ott_update_state', 'permission_callback' => 'is_user_logged_in',
	) );
	register_rest_route( 'tbz-ott/v1', '/language-alerts', array(
		'methods' => 'POST', 'callback' => 'tbz_ott_language_alert', 'permission_callback' => '__return_true',
	) );
}
add_action( 'rest_api_init', 'tbz_ott_rest_routes' );
