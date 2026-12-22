<?php
/**
 * Plugin Name: TBZ Booking
 * Description: An interactive cinema seat booking demo with fictional screenings and no payments.
 * Version: 0.1.0
 * Requires at least: 6.2
 * Requires PHP: 7.4
 */

defined( 'ABSPATH' ) || exit;

function tbz_shows() {
	return array(
		array( 'id' => 1, 'title' => 'The Last Matinee', 'theatre' => 'Matinee House (demo)', 'city' => 'Kadapa', 'state' => 'Andhra Pradesh', 'screen' => 'Screen 1', 'time' => '2027-01-16T18:30:00+05:30', 'price' => 180, 'currency' => 'INR' ),
		array( 'id' => 2, 'title' => 'City of Lanterns', 'theatre' => 'Lantern Cinema (demo)', 'city' => 'Hyderabad', 'state' => 'Telangana', 'screen' => 'Screen 2', 'time' => '2027-01-16T19:00:00+05:30', 'price' => 200, 'currency' => 'INR' ),
	);
}

function tbz_table() {
	global $wpdb;
	return $wpdb->prefix . 'tbz_demo_shows';
}

function tbz_activate() {
	global $wpdb;
	require_once ABSPATH . 'wp-admin/includes/upgrade.php';
	$table = tbz_table();
	$charset = $wpdb->get_charset_collate();
	dbDelta( "CREATE TABLE $table (
		show_id bigint(20) unsigned NOT NULL,
		revision bigint(20) unsigned NOT NULL DEFAULT 0,
		places longtext NOT NULL,
		PRIMARY KEY  (show_id)
	) $charset;" );

	foreach ( tbz_shows() as $show ) {
		$result = $wpdb->query( $wpdb->prepare( "INSERT INTO $table (show_id, places) VALUES (%d, %s) ON DUPLICATE KEY UPDATE show_id = show_id", $show['id'], '{}' ) );
		if ( false === $result ) {
			wp_die( 'TBZ Booking could not initialize its demo table. Check the WordPress database permissions.' );
		}
	}
}
register_activation_hook( __FILE__, 'tbz_activate' );

function tbz_enqueue_assets() {
	$version = '0.1.0';
	wp_enqueue_style( 'tbz-booking', plugins_url( 'assets/app.css', __FILE__ ), array(), $version );
	wp_enqueue_script( 'tbz-booking', plugins_url( 'assets/app.js', __FILE__ ), array(), $version, true );
	wp_localize_script( 'tbz-booking', 'TBZBooking', array( 'api' => esc_url_raw( rest_url( 'tbz/v1/' ) ), 'nonce' => wp_create_nonce( 'wp_rest' ) ) );
}

add_action( 'wp_enqueue_scripts', function () {
	$post = get_queried_object();
	if ( $post instanceof WP_Post && has_shortcode( $post->post_content, 'tbz_booking' ) ) {
		tbz_enqueue_assets();
	}
} );

add_shortcode( 'tbz_booking', function () {
	if ( ! wp_script_is( 'tbz-booking', 'enqueued' ) ) {
		tbz_enqueue_assets();
	}
	return '<div id="tbz-booking" class="tbz-app"><noscript>Enable JavaScript to select seats in the TBZ Booking demo.</noscript></div>';
} );

function tbz_error( $code, $message, $status ) {
	return new WP_Error( 'tbz_' . $code, $message, array( 'status' => $status ) );
}

function tbz_response( $data, $status = 200 ) {
	$response = new WP_REST_Response( $data, $status );
	$response->header( 'Cache-Control', 'private, no-store, max-age=0' );
	return $response;
}

function tbz_snapshot( $show_id ) {
	global $wpdb;
	$table = tbz_table();
	$row = $wpdb->get_row( $wpdb->prepare( "SELECT revision, places FROM $table WHERE show_id = %d", $show_id ), ARRAY_A );
	if ( ! $row ) {
		return $wpdb->last_error
			? tbz_error( 'database', 'The demo inventory is unavailable.', 503 )
			: tbz_error( 'show', 'This demo screening does not exist.', 404 );
	}
	$places = json_decode( $row['places'], true );
	if ( ! is_array( $places ) ) {
		return tbz_error( 'inventory', 'The demo inventory could not be read.', 503 );
	}
	$now = time();
	foreach ( $places as $id => $place ) {
		if ( 'held' === $place['status'] && $place['until'] <= $now ) {
			unset( $places[ $id ] );
		}
	}
	return array( 'revision' => (int) $row['revision'], 'places' => $places );
}

function tbz_seats( $request ) {
	$snapshot = tbz_snapshot( (int) $request['id'] );
	if ( is_wp_error( $snapshot ) ) {
		return $snapshot;
	}
	$seats = array();
	foreach ( range( 'A', 'E' ) as $row ) {
		foreach ( range( 1, 8 ) as $number ) {
			$id = $row . $number;
			$seats[] = array( 'id' => $id, 'row' => $row, 'number' => $number, 'status' => $snapshot['places'][ $id ]['status'] ?? 'available' );
		}
	}
	return tbz_response( array( 'seats' => $seats, 'aisleAfter' => 4 ) );
}

// A versioned, single-row UPDATE gives an all-or-nothing change across every selected seat.
// Concurrent requests must re-read inventory before attempting another write.
function tbz_change( $show_id, $change ) {
	global $wpdb;
	$table = tbz_table();
	for ( $attempt = 0; $attempt < 4; $attempt++ ) {
		$snapshot = tbz_snapshot( $show_id );
		if ( is_wp_error( $snapshot ) ) {
			return $snapshot;
		}
		$places = $snapshot['places'];
		$response = $change( $places );
		if ( is_wp_error( $response ) || $places === $snapshot['places'] ) {
			return $response;
		}
		$updated = $wpdb->query( $wpdb->prepare( "UPDATE $table SET places = %s, revision = revision + 1 WHERE show_id = %d AND revision = %d", wp_json_encode( (object) $places ), $show_id, $snapshot['revision'] ) );
		if ( 1 === $updated ) {
			return $response;
		}
		if ( false === $updated ) {
			return tbz_error( 'database', 'The booking could not be saved. Please retry.', 503 );
		}
	}
	return tbz_error( 'busy', 'The seating plan just changed. Refresh and try again.', 409 );
}

function tbz_hold( $request ) {
	$body = $request->get_json_params();
	$show_id = $body['showId'] ?? null;
	$seats = $body['seats'] ?? null;
	if ( ! is_int( $show_id ) || ! in_array( $show_id, array_column( tbz_shows(), 'id' ), true ) || ! is_array( $seats ) || count( $seats ) < 1 || count( $seats ) > 6 ) {
		return tbz_error( 'selection', 'Select a screening and between one and six seats.', 400 );
	}
	foreach ( $seats as $id ) {
		if ( ! is_string( $id ) || ! preg_match( '/^[A-E][1-8]$/D', $id ) ) {
			return tbz_error( 'seat', 'The selection contains an invalid seat.', 400 );
		}
	}
	if ( count( $seats ) !== count( array_unique( $seats ) ) ) {
		return tbz_error( 'selection', 'Each selected seat must be unique.', 400 );
	}
	// The show prefix routes confirmations. The 256-bit random suffix is the bearer secret.
	$token = $show_id . '.' . bin2hex( random_bytes( 32 ) );
	$digest = hash( 'sha256', $token );
	return tbz_change( $show_id, function ( &$places ) use ( $seats, $digest, $token ) {
		foreach ( $seats as $id ) {
			if ( isset( $places[ $id ] ) ) {
				return tbz_error( 'unavailable', 'Someone else selected one of those seats. Refresh the plan and choose again.', 409 );
			}
		}
		$until = time() + 300;
		foreach ( $seats as $id ) {
			$places[ $id ] = array( 'status' => 'held', 'digest' => $digest, 'until' => $until );
		}
		return tbz_response( array( 'token' => $token, 'expiresAt' => gmdate( 'c', $until ) ), 201 );
	} );
}

function tbz_confirm( $request ) {
	$body = $request->get_json_params();
	$token = $body['token'] ?? null;
	if ( ! is_string( $token ) || ! preg_match( '/^([12])\.[a-f0-9]{64}$/D', $token, $parts ) ) {
		return tbz_error( 'token', 'A valid demo hold is required.', 400 );
	}
	$show_id = (int) $parts[1];
	$digest = hash( 'sha256', $token );
	return tbz_change( $show_id, function ( &$places ) use ( $digest, $show_id ) {
		$seats = array();
		foreach ( $places as $id => $place ) {
			if ( hash_equals( $place['digest'], $digest ) ) {
				$seats[] = $id;
			}
		}
		if ( ! $seats ) {
			return tbz_error( 'expired', 'The hold has expired or is unknown. Please select seats again.', 410 );
		}
		$reference = 'DEMO-' . strtoupper( substr( $digest, 0, 12 ) );
		foreach ( $seats as $id ) {
			$places[ $id ] = array( 'status' => 'booked', 'digest' => $digest );
		}
		return tbz_response( array( 'reference' => $reference, 'seats' => $seats, 'showId' => $show_id ) );
	} );
}

add_action( 'rest_api_init', function () {
	$routes = array(
		array( '/shows', 'GET', function () { return tbz_response( array( 'shows' => tbz_shows() ) ); } ),
		array( '/shows/(?P<id>[0-9]+)/seats', 'GET', 'tbz_seats' ),
		array( '/holds', 'POST', 'tbz_hold' ),
		array( '/confirm', 'POST', 'tbz_confirm' ),
	);
	foreach ( $routes as list( $route, $method, $callback ) ) {
		register_rest_route( 'tbz/v1', $route, array( 'methods' => $method, 'callback' => $callback, 'permission_callback' => '__return_true' ) );
	}
} );
