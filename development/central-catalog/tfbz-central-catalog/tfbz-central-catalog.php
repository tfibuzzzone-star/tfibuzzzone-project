<?php
/**
 * Plugin Name: TFIBuzzZone Central Catalog
 * Description: Shares the existing WordPress title, person and media records across TFIBuzzZone modules.
 * Version: 1.0.0
 * Requires PHP: 7.4
 */
defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/catalog.php';
require_once __DIR__ . '/sync.php';
require_once __DIR__ . '/reports.php';

function tfbz_catalog_config(): array {
	static $config;
	if ( null === $config ) {
		$file = __DIR__ . '/central_sources.json';
		if ( ! is_readable( $file ) ) {
			$file = dirname( __DIR__, 3 ) . '/config/central_sources.json';
		}
		$config = is_readable( $file ) ? json_decode( file_get_contents( $file ), true ) : null;
		$config = is_array( $config ) ? $config : array();
	}
	return $config;
}

function tfbz_catalog_module( string $name ): bool {
	$defaults = tfbz_catalog_config()['modules'] ?? array();
	$options = (array) get_option( 'tfbz_catalog_modules', array() );
	return isset( $defaults[ $name ] ) && (bool) ( $options[ $name ] ?? $defaults[ $name ] );
}

function tfbz_catalog_host( string $url ): string {
	return 'https' === wp_parse_url( $url, PHP_URL_SCHEME )
		? (string) preg_replace( '/^www\./i', '', strtolower( (string) wp_parse_url( $url, PHP_URL_HOST ) ) )
		: '';
}

function tfbz_catalog_approved_url( string $url, array $sources ): bool {
	$host = tfbz_catalog_host( $url );
	foreach ( $sources as $source ) {
		$prefix = $source['url_path_prefix'] ?? '';
		$path = (string) wp_parse_url( $url, PHP_URL_PATH );
		if ( $host && $host === ( $source['host'] ?? '' ) && true === ( $source['auto_publish'] ?? false ) &&
			( '' === $prefix || ( is_string( $prefix ) && '/' === substr( $prefix, 0, 1 ) &&
				0 === strpos( $path, rtrim( $prefix, '/' ) . '/' ) ) ) ) {
			return true;
		}
	}
	return false;
}

add_action( 'admin_init', static function () {
	register_setting( 'tfbz_central_catalog', 'tfbz_catalog_modules', array(
		'type' => 'object',
		'sanitize_callback' => static function ( $value ): array {
			$result = array();
			foreach ( tfbz_catalog_config()['modules'] ?? array() as $name => $default ) {
				$result[ $name ] = ! empty( $value[ $name ] );
			}
			return $result;
		},
	) );
} );

add_action( 'admin_menu', static function () {
	add_options_page( 'TFIBuzzZone Central Catalog', 'TFIBuzzZone Central Catalog', 'manage_options', 'tfbz-central-catalog', static function () {
		echo '<div class="wrap"><h1>TFIBuzzZone Central Catalog</h1><form method="post" action="options.php">';
		settings_fields( 'tfbz_central_catalog' );
		foreach ( array_keys( tfbz_catalog_config()['modules'] ?? array() ) as $name ) {
			printf( '<p><label><input type="checkbox" name="tfbz_catalog_modules[%s]" value="1" %s> %s</label></p>',
				esc_attr( $name ), checked( tfbz_catalog_module( $name ), true, false ), esc_html( ucwords( str_replace( '_', ' ', $name ) ) ) );
		}
		submit_button();
		echo '</form></div>';
	} );
} );
