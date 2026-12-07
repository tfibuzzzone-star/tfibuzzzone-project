<?php
/**
 * Plugin Name: TFIBuzzZone News Publisher
 * Description: Publishes the approved Telugu news queue from WordPress cron.
 * Version: 1.0.0
 * Requires PHP: 7.4
 */

defined( 'ABSPATH' ) || exit;

const TFBZ_NEWS_PUBLISH_HOOK = 'tfbz_news_publish_hourly';
const TFBZ_NEWS_PUBLISH_SETTINGS = 'tfbz_news_publish_settings';
const TFBZ_NEWS_PUBLISH_RESULT = 'tfbz_news_publish_result';

register_activation_hook( __FILE__, 'tfbz_news_publish_schedule' );
register_deactivation_hook( __FILE__, 'tfbz_news_publish_unschedule' );
add_action( TFBZ_NEWS_PUBLISH_HOOK, 'tfbz_news_publish_scheduled' );
add_action( 'admin_menu', 'tfbz_news_publish_menu' );
add_action( 'admin_init', 'tfbz_news_publish_register_settings' );
add_action( 'admin_post_tfbz_news_publish_preview', 'tfbz_news_publish_preview' );

function tfbz_news_publish_zone() {
	return new DateTimeZone( 'Asia/Kolkata' );
}

function tfbz_news_publish_schedule() {
	if ( false === wp_next_scheduled( TFBZ_NEWS_PUBLISH_HOOK ) ) {
		$now = new DateTimeImmutable( 'now', tfbz_news_publish_zone() );
		$next = $now->setTime( (int) $now->format( 'G' ), 0 )->modify( '+1 hour' );
		$scheduled = wp_schedule_event( $next->getTimestamp(), 'hourly', TFBZ_NEWS_PUBLISH_HOOK, array(), true );
		if ( is_wp_error( $scheduled ) || ! $scheduled ) {
			tfbz_news_publish_record( array( 'status' => 'schedule_failed' ) );
		}
	}
}

function tfbz_news_publish_unschedule() {
	wp_clear_scheduled_hook( TFBZ_NEWS_PUBLISH_HOOK );
}

function tfbz_news_publish_scheduled() {
	$now = new DateTimeImmutable( 'now', tfbz_news_publish_zone() );
	$hour = (int) $now->format( 'G' );
	if ( $hour < 7 || $hour > 22 ) {
		return;
	}

	$settings = get_option( TFBZ_NEWS_PUBLISH_SETTINGS, array() );
	if ( empty( $settings['enabled'] ) ) {
		return;
	}

	// Claim this slot in the database so concurrent callbacks cannot both publish a batch.
	global $wpdb;
	$slot = intdiv( $now->getTimestamp(), HOUR_IN_SECONDS );
	$claim = $wpdb->query(
		$wpdb->prepare(
			"INSERT INTO {$wpdb->options} (option_name, option_value, autoload)
			 VALUES ('tfbz_news_publish_last_slot', %d, 'no')
			 ON DUPLICATE KEY UPDATE option_value = GREATEST(CAST(option_value AS UNSIGNED), %d)",
			$slot,
			$slot
		)
	);
	if ( false === $claim ) {
		tfbz_news_publish_record( array( 'status' => 'claim_failed' ) );
	} elseif ( $claim > 0 ) {
		tfbz_news_publish_record( array( 'status' => 'running' ) );
		tfbz_news_publish_record( tfbz_news_publish_batch( $settings, false ) );
	}
}

function tfbz_news_publish_eligible( $post, $author_id, $tag_id ) {
	return $post instanceof WP_Post && 'post' === $post->post_type
		&& 'pending' === $post->post_status && (int) $post->post_author === $author_id
		&& has_term( $tag_id, 'post_tag', $post );
}

function tfbz_news_publish_batch( $settings, $preview ) {
	$author_id = (int) ( $settings['author_id'] ?? 0 );
	$tag_id = (int) ( $settings['tag_id'] ?? 0 );
	$limit = 2 === (int) ( $settings['limit'] ?? 3 ) ? 2 : 3;
	$author = get_user_by( 'id', $author_id );
	$tag = $tag_id > 0 ? get_term( $tag_id, 'post_tag' ) : null;
	if ( ! $author || ! user_can( $author, 'publish_posts' ) || ! ( $tag instanceof WP_Term ) ) {
		return array( 'status' => 'invalid_queue_settings' );
	}

	$posts = get_posts(
		array(
			'post_type'        => 'post',
			'post_status'      => 'pending',
			'author'           => $author_id,
			'tag__in'          => array( $tag_id ),
			'posts_per_page'   => $limit,
			'orderby'         => array( 'modified' => 'ASC', 'ID' => 'ASC' ),
			'suppress_filters' => false,
		)
	);

	$selected = array();
	foreach ( $posts as $post ) {
		if ( tfbz_news_publish_eligible( $post, $author_id, $tag_id ) ) {
			$selected[ $post->ID ] = $post->post_modified_gmt;
		}
	}

	$result = array( 'status' => 'insufficient_approved_posts', 'eligible' => count( $selected ) );
	if ( count( $selected ) < 2 ) {
		return $result;
	}
	$result['selected'] = array_keys( $selected );
	if ( $preview ) {
		$result['status'] = 'would_publish';
		return $result;
	}

	foreach ( $selected as $id => $modified ) {
		if ( ! tfbz_news_publish_recheck( $id, $modified, $author_id, $tag_id ) ) {
			unset( $selected[ $id ] );
		}
	}
	$result['eligible'] = count( $selected );
	if ( count( $selected ) < 2 ) {
		$result['status'] = 'insufficient_posts_after_recheck';
		return $result;
	}

	$result['published'] = array();
	$result['skipped'] = array();
	$result['failed'] = array();
	foreach ( $selected as $id => $modified ) {
		if ( ! tfbz_news_publish_recheck( $id, $modified, $author_id, $tag_id ) ) {
			$result['skipped'][] = $id;
			continue;
		}

		$published_at = current_datetime();
		$updated = wp_update_post(
			array(
				'ID'            => $id,
				'post_status'   => 'publish',
				'post_date'     => $published_at->format( 'Y-m-d H:i:s' ),
				'post_date_gmt' => gmdate( 'Y-m-d H:i:s', $published_at->getTimestamp() ),
			),
			true
		);
		if ( is_wp_error( $updated ) || $id !== $updated || 'publish' !== get_post_status( $id ) ) {
			$result['failed'][] = $id;
			continue;
		}
		$result['published'][] = $id;
	}
	$result['status'] = count( $result['published'] ) === count( $selected ) ? 'published' : 'incomplete';
	return $result;
}

function tfbz_news_publish_recheck( $id, $modified, $author_id, $tag_id ) {
	clean_post_cache( $id );
	$post = get_post( $id );
	return tfbz_news_publish_eligible( $post, $author_id, $tag_id ) && $post->post_modified_gmt === $modified;
}

function tfbz_news_publish_record( $result ) {
	$result['time_utc'] = gmdate( DATE_ATOM );
	update_option( TFBZ_NEWS_PUBLISH_RESULT, $result, false );
}

function tfbz_news_publish_register_settings() {
	register_setting(
		'tfbz_news_publisher',
		TFBZ_NEWS_PUBLISH_SETTINGS,
		array( 'sanitize_callback' => 'tfbz_news_publish_sanitize_settings' )
	);
}

function tfbz_news_publish_sanitize_settings( $values ) {
	return array(
		'enabled'   => isset( $values['enabled'] ) && '1' === (string) $values['enabled'],
		'author_id' => max( 0, (int) ( $values['author_id'] ?? 0 ) ),
		'tag_id'    => max( 0, (int) ( $values['tag_id'] ?? 0 ) ),
		'limit'     => 2 === (int) ( $values['limit'] ?? 3 ) ? 2 : 3,
	);
}

function tfbz_news_publish_menu() {
	add_options_page( 'TFIBuzzZone News Publisher', 'TFIBuzzZone News Publisher', 'manage_options', 'tfbz-news-publisher', 'tfbz_news_publish_page' );
}

function tfbz_news_publish_preview() {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'You do not have permission to inspect the news queue.', '', array( 'response' => 403 ) );
	}
	check_admin_referer( 'tfbz_news_publish_preview' );
	$result = tfbz_news_publish_batch( get_option( TFBZ_NEWS_PUBLISH_SETTINGS, array() ), true );
	set_transient( 'tfbz_news_preview_' . get_current_user_id(), $result, MINUTE_IN_SECONDS );
	wp_safe_redirect( admin_url( 'options-general.php?page=tfbz-news-publisher' ) );
	exit;
}

function tfbz_news_publish_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$settings = get_option( TFBZ_NEWS_PUBLISH_SETTINGS, array() );
	$last = get_option( TFBZ_NEWS_PUBLISH_RESULT, array() );
	$preview = get_transient( 'tfbz_news_preview_' . get_current_user_id() );
	$next = wp_next_scheduled( TFBZ_NEWS_PUBLISH_HOOK );
	?>
	<div class="wrap">
		<h1>TFIBuzzZone News Publisher</h1>
		<p>WordPress checks the approved news queue hourly from 7 AM through 10 PM IST.</p>
		<form method="post" action="options.php">
			<?php settings_fields( 'tfbz_news_publisher' ); ?>
			<p><label>Release author ID
			<input type="number" min="1" name="tfbz_news_publish_settings[author_id]" value="<?php echo esc_attr( $settings['author_id'] ?? '' ); ?>"></label></p>
			<p><label>Approval tag ID
			<input type="number" min="1" name="tfbz_news_publish_settings[tag_id]" value="<?php echo esc_attr( $settings['tag_id'] ?? '' ); ?>"></label></p>
			<p><label>Maximum articles per run
			<select name="tfbz_news_publish_settings[limit]">
				<option value="2" <?php selected( $settings['limit'] ?? 3, 2 ); ?>>2</option>
				<option value="3" <?php selected( $settings['limit'] ?? 3, 3 ); ?>>3</option>
			</select></label></p>
			<p><label><input type="checkbox" name="tfbz_news_publish_settings[enabled]" value="1" <?php checked( ! empty( $settings['enabled'] ) ); ?>> Enable automatic publication of approved posts</label></p>
			<?php submit_button(); ?>
		</form>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="tfbz_news_publish_preview">
			<?php wp_nonce_field( 'tfbz_news_publish_preview' ); ?>
			<?php submit_button( 'Preview approval queue', 'secondary' ); ?>
		</form>
		<p>Next WordPress cron check: <?php echo $next ? esc_html( wp_date( 'Y-m-d H:i T', $next, tfbz_news_publish_zone() ) ) : 'Unscheduled'; ?></p>
		<?php if ( $preview ) : ?>
			<h2>Queue preview</h2>
			<pre><?php echo esc_html( wp_json_encode( $preview, JSON_PRETTY_PRINT ) ); ?></pre>
		<?php endif; ?>
		<?php if ( $last ) : ?>
			<h2>Last scheduled run</h2>
			<pre><?php echo esc_html( wp_json_encode( $last, JSON_PRETTY_PRINT ) ); ?></pre>
		<?php endif; ?>
	</div>
	<?php
}
