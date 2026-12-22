<?php
/**
 * Plugin Name: TBZ Cinema Booking Preview
 * Description: Displays a theatre directory and a fictional booking demo via [tbz_booking], and runs the new TBZ booking app (demo, no payment) at /tbz-app/ and via [tbz_booking_app].
 * Version: 0.7.19
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Author: TFI Buzz Zone
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

define( 'TBZ_BOOKING_VERSION', '0.7.19' );

require_once __DIR__ . '/includes/demo-inventory.php';
require_once __DIR__ . '/includes/layout-csv.php';
require_once __DIR__ . '/includes/auditorium-measurements.php';
require_once __DIR__ . '/includes/layout-library.php';
require_once __DIR__ . '/includes/razorpay-test.php';
require_once __DIR__ . '/includes/pilot-rehearsal.php';
require_once __DIR__ . '/includes/mobile-staging.php';
require_once __DIR__ . '/includes/box-office.php';
require_once __DIR__ . '/includes/pilot-checkout.php';
require_once __DIR__ . '/includes/mobile-pilot.php';
require_once __DIR__ . '/includes/platform-api.php';
require_once __DIR__ . '/includes/platform-app.php';

// New booking app (0.7.12): REST namespace tbz/v2, app at /tbz-app/, shortcode [tbz_booking_app].
TBZ_Platform_Api::boot();
TBZ_Platform_App::boot();
register_activation_hook( __FILE__, 'tbz_booking_activate' );
register_deactivation_hook( __FILE__, 'tbz_booking_deactivate' );

function tbz_booking_activate() {
    TBZ_Platform_Api::install();
    TBZ_Platform_App::activate();
}

// Deactivation keeps data (rollback relies on it) but removes cron events and the /tbz-app/ rewrite rule.
// Deleting the plugin runs uninstall.php, which removes tables, options, cron events and the uploads copies.
function tbz_booking_deactivate() {
    TBZ_Platform_Api::deactivate();
    TBZ_Platform_App::deactivate();
}

add_filter( 'template_include', 'tbz_booking_preview_template' );
add_action( 'wp_enqueue_scripts', 'tbz_booking_enqueue_assets' );
add_action( 'rest_api_init', array( TBZ_Demo_Inventory::class, 'register_routes' ) );
add_action( 'rest_api_init', array( TBZ_Pilot_Rehearsal::class, 'register_route' ) );
add_action( 'rest_api_init', array( TBZ_Mobile_Staging::class, 'register_route' ) );
add_action( 'rest_api_init', array( TBZ_Mobile_Pilot::class, 'register_route' ) );
add_action( 'admin_menu', array( TBZ_Mobile_Staging::class, 'register_menu' ) );
add_action( 'admin_menu', array( TBZ_Pilot_Checkout::class, 'register_menu' ) );
add_action( 'admin_menu', array( TBZ_Box_Office::class, 'register_menu' ) );
add_action( 'admin_menu', array( TBZ_Layout_Library::class, 'register' ) );
add_action( 'admin_enqueue_scripts', array( TBZ_Layout_Library::class, 'assets' ) );
add_action( 'admin_post_tbz_layout_write', array( TBZ_Layout_Library::class, 'handle' ) );
add_action( 'admin_post_tbz_layout_source', array( TBZ_Layout_Library::class, 'download' ) );
add_action( 'admin_post_tbz_pilot_allocation', array( TBZ_Pilot_Rehearsal::class, 'save_allocation' ) );
add_action( 'admin_post_tbz_recover_gateway', array( TBZ_Pilot_Rehearsal::class, 'recover_gateway' ) );
add_action( 'admin_post_tbz_checkout_access', array( TBZ_Pilot_Checkout::class, 'save_access' ) );
add_action( 'admin_post_tbz_box_office_access', array( TBZ_Box_Office::class, 'save_access' ) );
add_shortcode( 'tbz_booking', 'tbz_booking_render_preview' );

function tbz_booking_preview_template( $template ) {
    if ( is_singular( 'page' ) && is_preview() && TBZ_Demo_Inventory::allowed_page( get_queried_object() ) ) {
        return __DIR__ . '/templates/preview-page.php';
    }
    return $template;
}

function tbz_booking_enqueue_assets() {
    $post = get_post();

    if ( ! is_singular() || ! $post || ! has_shortcode( $post->post_content, 'tbz_booking' ) ) {
        return;
    }

    wp_enqueue_style( 'tbz-booking', plugins_url( 'assets/booking.css', __FILE__ ), array(), '0.7.1' );
    wp_enqueue_script( 'tbz-directory', plugins_url( 'assets/directory.js', __FILE__ ), array(), '0.3.1', true );
    wp_enqueue_script( 'tbz-seat-view', plugins_url( 'assets/seat-view.js', __FILE__ ), array(), '0.7.1', true );
    wp_enqueue_script( 'tbz-booking', plugins_url( 'assets/booking.js', __FILE__ ), array( 'tbz-directory', 'tbz-seat-view' ), '0.7.1', true );

    $config = TBZ_Demo_Inventory::configuration();
    $config['mode'] = 'locked';
    if ( TBZ_Demo_Inventory::allowed_page( $post ) ) {
        $config['mode'] = 'server';
        $config['canReset'] = TBZ_Demo_Inventory::can_reset();
        $config['restBase'] = rest_url( 'tbz/v1/drafts/' . $post->ID . '/shows/' );
        $config['nonce'] = wp_create_nonce( 'wp_rest' );
        // Draft reviews include an editor nonce and must bypass full-page caches.
        nocache_headers();
    }
    wp_add_inline_script( 'tbz-booking', 'window.tbzDemo = ' . wp_json_encode( $config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . ';', 'before' );
}

function tbz_booking_render_preview() {
    return file_get_contents( __DIR__ . '/templates/booking.html' );
}
