<?php
/**
 * Runs when an administrator deletes the plugin (Plugins → Delete). Deactivation keeps everything for rollback;
 * deleting removes everything the plugin created (review T-031 L-2):
 * - tables wp_tbz_v2_* (booking app) and the earlier 0.7.x tables (demo inventory, pilot, box office, layouts),
 * - options and transients starting with tbz_ / tbz-, user meta of the pilot checkout grants,
 * - WP-Cron events tbz_v2_sweep and tbz_v2_daily,
 * - the app copies in wp-content/uploads/tbz-app/.
 * On multisite this runs for every site.
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
    exit;
}

function tbz_booking_uninstall_site() {
    global $wpdb;
    $tables = array(
        'tbz_v2_theatres', 'tbz_v2_screens', 'tbz_v2_shows', 'tbz_v2_show_seats', 'tbz_v2_holds', 'tbz_v2_bookings', 'tbz_v2_events', 'tbz_v2_rate',
        'tbz_demo_seats', 'tbz_demo_holds', 'tbz_pilot_test_payments', 'tbz_pilot_test_links', 'tbz_box_office_checks', 'tbz_box_office_grants',
        'tbz_pilot_shows', 'tbz_layout_versions', 'tbz_pilot_allocations',
    );
    foreach ( $tables as $name ) {
        $wpdb->query( 'DROP TABLE IF EXISTS `' . esc_sql( $wpdb->prefix . $name ) . '`' ); // phpcs:ignore
    }
    foreach ( array( 'tbz\\_%', 'tbz-%', '\\_transient\\_tbz%', '\\_transient\\_timeout\\_tbz%' ) as $like ) {
        $wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s", $like ) );
    }
    foreach ( array( 'tbz_v2_sweep', 'tbz_v2_daily' ) as $hook ) {
        wp_clear_scheduled_hook( $hook );
    }
    wp_cache_delete( 'alloptions', 'options' );

    $uploads = wp_upload_dir( null, false );
    $dir = $uploads['basedir'] . '/tbz-app';
    if ( is_dir( $dir ) && ! is_link( $dir ) ) {
        $items = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $dir, FilesystemIterator::SKIP_DOTS ), RecursiveIteratorIterator::CHILD_FIRST );
        foreach ( $items as $item ) {
            if ( $item->isDir() && ! $item->isLink() ) {
                @rmdir( $item->getPathname() ); // phpcs:ignore
            } else {
                @unlink( $item->getPathname() ); // phpcs:ignore
            }
        }
        @rmdir( $dir ); // phpcs:ignore
    }
}

if ( is_multisite() ) {
    foreach ( get_sites( array( 'fields' => 'ids', 'number' => 0 ) ) as $site_id ) {
        switch_to_blog( $site_id );
        tbz_booking_uninstall_site();
        restore_current_blog();
    }
} else {
    tbz_booking_uninstall_site();
}
// User meta is network-wide: the pilot checkout grants.
global $wpdb;
$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->usermeta} WHERE meta_key = %s", '_tbz_pilot_checkout_show' ) );
