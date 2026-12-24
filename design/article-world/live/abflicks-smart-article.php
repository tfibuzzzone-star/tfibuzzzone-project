<?php
/**
 * Plugin Name: ABFlicks Smart Article
 * Description: Adds the smart circles to articles whose content contains the "abw" block. Every other page is left alone. Turn it off to return those articles to plain text.
 * Version: 1.0.1
 * Author: ABFlicks
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}
add_action( 'wp_enqueue_scripts', function () {
	$post = is_singular( 'post' ) ? get_queried_object() : null;
	if ( ! $post instanceof WP_Post || false === strpos( $post->post_content, 'class="abw"' ) || post_password_required( $post ) ) {
		return;
	}
	$url = plugin_dir_url( __FILE__ );
	wp_enqueue_style( 'abflicks-smart-article', $url . 'smart.css', array(), '1.0.1' );
	wp_enqueue_script( 'abflicks-smart-article', $url . 'smart.js', array(), '1.0.1', true );
} );
