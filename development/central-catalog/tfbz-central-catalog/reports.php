<?php
defined( 'ABSPATH' ) || exit;

function tfbz_catalog_box_fields(): array {
	return array( 'bo_india_net_cr', 'bo_overseas_usd_m', 'bo_worldwide_cr' );
}

function tfbz_catalog_instant( $value ): int {
	if ( ! is_string( $value ) || ! preg_match( '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/D', $value ) ) {
		return 0;
	}
	$date = date_parse( $value );
	return $date['warning_count'] || $date['error_count'] ? 0 : (int) strtotime( $value );
}

function tfbz_catalog_box_observation( array $row, ?array $approved = null ): array {
	$approved = $approved ?? ( tfbz_catalog_config()['approved_box_office_sources'] ?? array() );
	$time = tfbz_catalog_instant( $row['cutoff'] ?? null );
	$verified = tfbz_catalog_instant( $row['verified_at'] ?? null );
	$source = $row['source_url'] ?? '';
	$priorities = array( 'producer' => 3, 'distributor' => 2, 'licensed_provider' => 1 );
	$priority = is_string( $row['source_type'] ?? null ) ? ( $priorities[ $row['source_type'] ] ?? 0 ) : 0;
	if ( ! $priority || ! $time || ! $verified || $time > $verified || $verified > time() ||
		'all_languages' !== ( $row['language_scope'] ?? '' ) || 'cumulative' !== ( $row['kind'] ?? '' ) ||
		! is_string( $source ) || ! tfbz_catalog_approved_url( $source, $approved ) ) {
		return array();
	}
	$result = array();
	foreach ( tfbz_catalog_box_fields() as $field ) {
		$amount = $row[ $field ] ?? null;
		if ( ( is_float( $amount ) || is_int( $amount ) || is_string( $amount ) ) &&
			preg_match( '/^\d+(?:\.\d{1,3})?$/D', (string) $amount ) && is_finite( (float) $amount ) ) {
			$result[ $field ] = (float) $amount;
		}
	}
	return $result ? $result + array( 'cutoff' => $time, 'verified_at' => $verified, 'source_url' => $source, 'priority' => $priority ) : array();
}

function tfbz_catalog_report_title( int $id ): int {
	$key = array( 'tfbz_bo_report' => 'tfbz_record_movie_id', 'tfbz_critic_review' => 'tfbz_review_movie_id' )[ get_post_type( $id ) ] ?? '';
	return $key ? (int) get_post_meta( $id, $key, true ) : (int) get_post_meta( $id, 'related_title_id', true );
}

function tfbz_catalog_report_snapshot( int $id ): array {
	if ( 'post' === get_post_type( $id ) ) {
		$observation = get_post_meta( $id, '_tfbz_catalog_box_office', true );
		return is_array( $observation ) ? tfbz_catalog_box_observation( $observation ) : array();
	}
	$fields = get_post_meta( $id );
	if ( 'verified' !== ( $fields['tfbz_record_status'][0] ?? '' ) ||
		! in_array( $fields['tfbz_record_source_type'][0] ?? '', array( 'producer', 'distributor', 'licensed_provider' ), true ) ||
		'worldwide' !== ( $fields['tfbz_record_market'][0] ?? '' ) ) {
		return array();
	}
	$row = array(
		'cutoff' => $fields['tfbz_record_reporting_cutoff'][0] ?? null,
		'verified_at' => $fields['tfbz_record_last_verified_at'][0] ?? null,
		'source_url' => $fields['tfbz_record_source_url'][0] ?? '',
		'source_type' => $fields['tfbz_record_source_type'][0] ?? '',
		'language_scope' => $fields['tfbz_record_language_scope'][0] ?? '',
		'kind' => $fields['tfbz_record_kind'][0] ?? '',
	);
	// Explicit unit-named fields distinguish a reported zero from legacy zero-filled placeholders.
	foreach ( tfbz_catalog_box_fields() as $field ) {
		if ( isset( $fields[ $field ][0] ) ) {
			$row[ $field ] = $fields[ $field ][0];
		}
	}
	// The existing worldwide metric is reusable when its currency, unit and scope are explicit.
	$legacy = $fields['tfbz_record_worldwide_gross'][0] ?? '';
	if ( ! isset( $row['bo_worldwide_cr'] ) && is_numeric( $legacy ) && (float) $legacy > 0 &&
		'INR' === ( $fields['tfbz_record_currency'][0] ?? '' ) && 'crore' === ( $fields['tfbz_record_unit'][0] ?? '' ) ) {
		$row['bo_worldwide_cr'] = $legacy;
	}
	$legacy_india = $fields['tfbz_record_india_net'][0] ?? '';
	if ( ! isset( $row['bo_india_net_cr'] ) && is_numeric( $legacy_india ) && (float) $legacy_india > 0 &&
		'INR' === ( $fields['tfbz_record_currency'][0] ?? '' ) && 'crore' === ( $fields['tfbz_record_unit'][0] ?? '' ) ) {
		$row['bo_india_net_cr'] = $legacy_india;
	}
	return tfbz_catalog_box_observation( $row );
}

function tfbz_catalog_refresh_metrics( int $title ): void {
	if ( 'tfbz_movie' !== get_post_type( $title ) ) {
		return;
	}
	$result = tfbz_catalog_lock( 'report-rollup:' . $title, static function () use ( $title ) {
		if ( tfbz_catalog_module( 'box_office_tracker' ) ) {
			$latest = array();
			foreach ( array( 'tfbz_bo_report' => 'tfbz_record_movie_id', 'post' => 'related_title_id' ) as $type => $field ) {
				$reports = get_posts( array( 'post_type' => $type, 'post_status' => 'publish', 'numberposts' => -1,
					'fields' => 'ids', 'meta_key' => $field, 'meta_value' => $title ) );
				foreach ( $reports as $id ) {
					$row = tfbz_catalog_report_snapshot( $id );
					foreach ( tfbz_catalog_box_fields() as $metric ) {
						if ( ! isset( $row[ $metric ] ) ) {
							continue;
						}
						$order = array( $row['priority'], $row['cutoff'], $row['verified_at'], $id );
						if ( ! isset( $latest[ $metric ] ) || $order > $latest[ $metric ]['order'] ) {
							$latest[ $metric ] = array( 'order' => $order, 'value' => $row[ $metric ], 'report_id' => $id, 'source_url' => $row['source_url'] );
						}
					}
				}
			}
			foreach ( tfbz_catalog_box_fields() as $metric ) {
				if ( isset( $latest[ $metric ] ) ) {
					update_post_meta( $title, $metric, $latest[ $metric ]['value'] );
				} else {
					delete_post_meta( $title, $metric );
				}
			}
			update_post_meta( $title, '_tfbz_catalog_box_office_provenance', $latest );
		}
		if ( tfbz_catalog_module( 'critic_ratings' ) ) {
			$reviews = get_posts( array( 'post_type' => 'tfbz_critic_review', 'post_status' => 'publish', 'numberposts' => -1,
				'fields' => 'ids', 'meta_key' => 'tfbz_review_movie_id', 'meta_value' => $title, 'orderby' => 'ID', 'order' => 'ASC' ) );
			$scores = array();
			foreach ( $reviews as $id ) {
				$url = (string) get_post_meta( $id, 'tfbz_review_source_url', true );
				$score = get_post_meta( $id, 'tfbz_review_score_5', true );
				if ( 'verified' === get_post_meta( $id, 'tfbz_review_status', true ) &&
					is_numeric( $score ) && $score >= 0 && $score <= 5 &&
					tfbz_catalog_approved_url( $url, tfbz_catalog_config()['approved_critic_score_sources'] ?? array() ) ) {
					$scores[ preg_replace( '/[?#].*$/', '', $url ) ] = 2 * (float) $score;
				}
			}
			if ( $scores ) {
				update_post_meta( $title, 'tfi_critic_rating', round( array_sum( $scores ) / count( $scores ), 2 ) );
			} else {
				delete_post_meta( $title, 'tfi_critic_rating' );
			}
		}
		return true;
	} );
	if ( is_wp_error( $result ) && ! wp_next_scheduled( 'tfbz_catalog_retry_rollup', array( $title ) ) ) {
		wp_schedule_single_event( time() + 60, 'tfbz_catalog_retry_rollup', array( $title ) );
	}
}
add_action( 'tfbz_catalog_retry_rollup', 'tfbz_catalog_refresh_metrics' );

add_action( 'wp_after_insert_post', static function ( $id, $post, $update, $previous ) {
	if ( ! in_array( $post->post_type, array( 'tfbz_bo_report', 'tfbz_critic_review', 'post' ), true ) ||
		( 'publish' !== $post->post_status && ( ! $previous || 'publish' !== $previous->post_status ) ) ) {
		return;
	}
	$title = tfbz_catalog_report_title( $id );
	$old_title = (int) get_post_meta( $id, '_tfbz_catalog_rollup_title', true );
	if ( $title && ( 'post' !== $post->post_type || get_post_meta( $id, '_tfbz_catalog_box_office', true ) ) ) {
		update_post_meta( $id, '_tfbz_catalog_rollup_title', $title );
		if ( 'post' !== $post->post_type && 'tfbz_movie' === get_post_type( $title ) ) {
			update_post_meta( $id, 'related_title_id', $title );
			if ( 'tfbz_bo_report' === $post->post_type && 'publish' === $post->post_status &&
				tfbz_catalog_module( 'box_office_tracker' ) && tfbz_catalog_report_snapshot( $id ) ) {
				$attachment = tfbz_catalog_featured_image( $title );
				if ( $attachment ) {
					set_post_thumbnail( $id, $attachment );
				}
			}
		}
		tfbz_catalog_refresh_metrics( $title );
	}
	if ( $old_title && $old_title !== $title ) {
		tfbz_catalog_refresh_metrics( $old_title );
	}
}, 20, 4 );

add_action( 'deleted_post', static function ( $id, $post ) {
	if ( in_array( $post->post_type, array( 'tfbz_bo_report', 'tfbz_critic_review', 'post' ), true ) &&
		isset( $GLOBALS['tfbz_catalog_deleting'][ $id ] ) ) {
		$title = $GLOBALS['tfbz_catalog_deleting'][ $id ];
		unset( $GLOBALS['tfbz_catalog_deleting'][ $id ] );
		tfbz_catalog_refresh_metrics( $title );
	}
}, 20, 2 );

add_action( 'before_delete_post', static function ( $id, $post ) {
	if ( in_array( $post->post_type, array( 'tfbz_bo_report', 'tfbz_critic_review', 'post' ), true ) ) {
		$title = tfbz_catalog_report_title( $id );
		if ( $title ) {
			$GLOBALS['tfbz_catalog_deleting'][ $id ] = $title;
		}
	}
}, 10, 2 );
