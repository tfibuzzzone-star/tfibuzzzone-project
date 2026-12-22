<?php
/**
 * Plugin Name: TBZ Booking Demo Hall
 * Description: Synthetic 2DGS hall assets for the TBZ Booking staging preview.
 * Version: 0.7.19
 */
if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
add_filter( 'tbz_v2_halls_url', static function ( $url ) {
    return '' !== $url ? $url : plugins_url( 'halls', __FILE__ );
}, 20 );
