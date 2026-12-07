<?php
defined( 'ABSPATH' ) || exit;

function tfbz_editorial_setting( string $name, string $default = '' ): string {
	$value = get_option( $name, '' );
	if ( is_string( $value ) && '' !== $value ) {
		return $value;
	}
	$value = defined( $name ) ? constant( $name ) : '';
	return is_string( $value ) && '' !== $value ? $value : $default;
}

function tfbz_editorial_token_digest(): string {
	$stored = get_option( 'tfbz_news_cron_token_digest', '' );
	if ( is_string( $stored ) && preg_match( '/^[a-f0-9]{64}$/D', $stored ) ) {
		return $stored;
	}
	$token = defined( 'TFBZ_NEWS_CRON_TOKEN' ) ? TFBZ_NEWS_CRON_TOKEN : '';
	return is_string( $token ) && strlen( $token ) >= 32 ? hash( 'sha256', $token ) : '';
}

function tfbz_editorial_schedule_authorized( string $token ): bool {
	$digest = tfbz_editorial_token_digest();
	return '' !== $digest && strlen( $token ) >= 32 && strlen( $token ) <= 256 &&
		hash_equals( $digest, hash( 'sha256', $token ) );
}

function tfbz_editorial_setting_errors( array $submitted ): array {
	$errors = array();
	foreach ( array( 'TFBZ_EDITORIAL_OPENAI_KEY', 'TFBZ_TMDB_API_KEY', 'TFBZ_NEWS_CRON_TOKEN' ) as $key ) {
		$value = $submitted[ $key ] ?? '';
		if ( ! is_string( $value ) || ( '' !== $value && ! preg_match( '/^[A-Za-z0-9._~-]{20,512}$/D', $value ) ) ||
			( 'TFBZ_NEWS_CRON_TOKEN' === $key && '' !== $value && ( strlen( $value ) < 32 || strlen( $value ) > 256 ) ) ) {
			$errors[] = 'Review the ' . $key . ' field.';
		}
	}
	$model = $submitted['TFBZ_EDITORIAL_OPENAI_MODEL'] ?? '';
	if ( ! is_string( $model ) || ( '' !== $model && ! preg_match( '/^[A-Za-z0-9][A-Za-z0-9._:-]{1,127}$/D', $model ) ) ) {
		$errors[] = 'Enter a valid OpenAI model ID.';
	}
	$url = $submitted['TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED'] ?? '';
	if ( ! is_string( $url ) || ( '' !== $url && ( strlen( $url ) > 2048 || ! tfbz_editorial_url( $url ) || ! wp_http_validate_url( $url ) ) ) ) {
		$errors[] = 'Enter a public HTTPS verified briefs feed URL.';
	}
	return $errors;
}

add_action( 'admin_post_tfbz_newsroom_save', static function () {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'Administrator access required.', '', array( 'response' => 403 ) );
	}
	check_admin_referer( 'tfbz_newsroom_save' );
	$submitted = wp_unslash( $_POST );
	$errors = tfbz_editorial_setting_errors( $submitted );
	$sources = tfbz_official_news_parse_sources( is_string( $submitted['official_sources'] ?? null ) ? $submitted['official_sources'] : '' );
	if ( is_wp_error( $sources ) ) {
		$errors[] = $sources->get_error_message();
	}
	if ( $errors ) {
		wp_die( esc_html( implode( ' ', $errors ) ), 'Newsroom settings were not saved', array( 'back_link' => true, 'response' => 400 ) );
	}

	foreach ( array( 'TFBZ_EDITORIAL_OPENAI_KEY', 'TFBZ_TMDB_API_KEY', 'TFBZ_NEWS_CRON_TOKEN' ) as $key ) {
		$option = 'TFBZ_NEWS_CRON_TOKEN' === $key ? 'tfbz_news_cron_token_digest' : $key;
		if ( '' !== ( $submitted[ $key ] ?? '' ) ) {
			$value = 'TFBZ_NEWS_CRON_TOKEN' === $key ? hash( 'sha256', $submitted[ $key ] ) : $submitted[ $key ];
			update_option( $option, $value, false );
		} elseif ( ! empty( $submitted['clear'][ $key ] ) ) {
			delete_option( $option );
		}
	}
	foreach ( array( 'TFBZ_EDITORIAL_OPENAI_MODEL', 'TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED' ) as $key ) {
		if ( '' === ( $submitted[ $key ] ?? '' ) ) {
			delete_option( $key );
		} else {
			update_option( $key, $submitted[ $key ], false );
		}
	}
	update_option( TFBZ_OFFICIAL_NEWS_SOURCES, tfbz_official_news_sanitize_sources( $submitted['official_sources'] ?? '' ), false );
	update_option( TFBZ_OFFICIAL_NEWS_ENABLED, ! empty( $submitted['enabled'] ), false );
	update_option( 'tfbz_editorial_generation_mode', 'template' === ( $submitted['generation_mode'] ?? '' ) ? 'template' : 'hybrid', false );
	tfbz_official_news_schedule();
	tfbz_editorial_settings_redirect();
} );

function tfbz_editorial_settings_redirect(): void {
	wp_safe_redirect( admin_url( 'options-general.php?page=tfbz-official-news&updated=1' ) );
	exit;
}

function tfbz_editorial_secret_field( string $field, string $label, bool $configured ): void {
	printf( '<tr><th scope="row"><label for="%1$s">%2$s</label></th><td><input type="password" id="%1$s" name="%1$s" class="regular-text" autocomplete="new-password" placeholder="%3$s"><p class="description">Leave blank to keep the saved value.</p><label><input type="checkbox" name="clear[%1$s]" value="1"> Clear the saved value</label></td></tr>',
		esc_attr( $field ), esc_html( $label ), esc_attr( $configured ? 'Configured' : 'Enter a value' ) );
}

function tfbz_editorial_display_time( $timestamp ): string {
	$unix = is_int( $timestamp ) ? $timestamp : strtotime( (string) $timestamp );
	return $unix ? wp_date( 'j M Y, H:i T', $unix ) : 'No run recorded';
}

function tfbz_official_news_admin() {
	$last = (array) get_option( 'tfbz_newsroom_last_scheduled', get_option( TFBZ_OFFICIAL_NEWS_LOG, array() ) );
	$outcome = (array) get_option( 'tfbz_newsroom_last_outcome', array() );
	$manual = (array) get_option( 'tfbz_newsroom_last_manual', array() );
	$preview = (array) get_option( 'tfbz_official_news_preview', array() );
	$enabled = (bool) get_option( TFBZ_OFFICIAL_NEWS_ENABLED );
	$model = (string) get_option( 'TFBZ_EDITORIAL_OPENAI_MODEL', '' );
	$mode = (string) get_option( 'tfbz_editorial_generation_mode', 'hybrid' );
	$feed = (string) get_option( 'TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED', '' );
	$config_feeds = function_exists( 'tfbz_catalog_config' ) ? (array) ( tfbz_catalog_config()['second_hand']['feeds'] ?? array() ) : array();
	?>
	<div class="wrap">
		<h1>TFIBuzzZone Newsroom</h1>
		<h2>Automation status</h2>
		<dl>
			<dt><strong>Last scheduled run</strong></dt>
			<dd><?php echo esc_html( tfbz_editorial_display_time( $last['checked_at'] ?? '' ) ); ?> · <?php echo esc_html( $last['status'] ?? 'Waiting' ); ?></dd>
			<dt><strong>Latest publication or abort</strong></dt>
			<dd><?php echo esc_html( $outcome['status'] ?? 'Waiting' ); ?> · <?php echo esc_html( tfbz_editorial_display_time( $outcome['checked_at'] ?? '' ) ); ?></dd>
			<dt><strong>Next WordPress backup run</strong></dt>
			<dd><?php echo esc_html( tfbz_editorial_display_time( wp_next_scheduled( TFBZ_OFFICIAL_NEWS_HOOK ) ?: '' ) ); ?></dd>
		</dl>
		<p>Active generation: <strong><?php echo esc_html( 'template' === tfbz_editorial_generation_mode() ? 'Template Mode' : 'Hybrid Mode' ); ?></strong>.</p>
		<p>OpenAI model: <code><?php echo esc_html( tfbz_editorial_setting( 'TFBZ_EDITORIAL_OPENAI_MODEL', 'gpt-4o-mini' ) ); ?></code>. Configured briefs feeds: <?php echo esc_html( (string) count( tfbz_editorial_feed_sources() ) ); ?>.</p>
		<?php if ( isset( $_GET['updated'] ) ) : ?><div class="notice notice-success is-dismissible"><p>Newsroom updated.</p></div><?php endif; ?>
		<h2>Connections and publishing</h2>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="tfbz_newsroom_save">
			<?php wp_nonce_field( 'tfbz_newsroom_save' ); ?>
			<table class="form-table" role="presentation">
				<?php
				tfbz_editorial_secret_field( 'TFBZ_EDITORIAL_OPENAI_KEY', 'OpenAI API key', '' !== tfbz_editorial_setting( 'TFBZ_EDITORIAL_OPENAI_KEY' ) );
				tfbz_editorial_secret_field( 'TFBZ_TMDB_API_KEY', 'TMDB API key or read token', '' !== tfbz_editorial_setting( 'TFBZ_TMDB_API_KEY' ) ||
					( defined( 'TFBZ_TMDB_CONNECTION_OPTION' ) && (bool) get_option( TFBZ_TMDB_CONNECTION_OPTION ) ) );
				tfbz_editorial_secret_field( 'TFBZ_NEWS_CRON_TOKEN', 'GitHub Actions scheduler token', '' !== tfbz_editorial_token_digest() );
				?>
				<tr><th scope="row"><label for="tfbz-generation-mode">Generation Mode</label></th><td><select id="tfbz-generation-mode" name="generation_mode"><option value="hybrid" <?php selected( $mode, 'hybrid' ); ?>>Hybrid (Zero-LLM Templates + AI Breaking News when key is set)</option><option value="template" <?php selected( $mode, 'template' ); ?>>Template Mode (No AI Key Required — 100% Free)</option></select><p class="description">TMDB catalog stories always use templates. Verified news also uses templates if OpenAI is unavailable. An editorial rejection still stops publication.</p></td></tr>
				<tr><th scope="row"><label for="TFBZ_EDITORIAL_OPENAI_MODEL">OpenAI model</label></th><td><input class="regular-text" id="TFBZ_EDITORIAL_OPENAI_MODEL" name="TFBZ_EDITORIAL_OPENAI_MODEL" type="text" placeholder="<?php echo esc_attr( tfbz_editorial_setting( 'TFBZ_EDITORIAL_OPENAI_MODEL', 'gpt-4o-mini' ) ); ?>" value="<?php echo esc_attr( $model ); ?>"></td></tr>
				<tr><th scope="row"><label for="TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED">Verified briefs feed</label></th><td><input class="regular-text" id="TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED" name="TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED" type="url" value="<?php echo esc_attr( $feed ); ?>"><p class="description"><?php echo esc_html( (string) count( $config_feeds ) ); ?> additional RSS or JSON feed entries in central source configuration. This field also accepts a verified RSS feed.</p></td></tr>
				<tr><th scope="row"><label for="tfbz-official-news-sources">Official studio channels</label></th><td><textarea id="tfbz-official-news-sources" name="official_sources" rows="4" class="large-text code"><?php echo esc_textarea( (string) get_option( TFBZ_OFFICIAL_NEWS_SOURCES, tfbz_official_news_default_sources() ) ); ?></textarea><p class="description">Use channels from the central source list. Format each line as <code>channel ID | @handle | studio name</code>.</p></td></tr>
				<tr><th scope="row">Publishing</th><td><label><input type="checkbox" name="enabled" value="1" <?php checked( $enabled ); ?>> Automatically publish verified news</label></td></tr>
			</table>
			<?php submit_button( 'Save Newsroom Settings' ); ?>
		</form>
		<h2>Manual check</h2>
		<p>A dry run checks eligible sources and previews results without creating posts or uploading media.</p>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="tfbz_newsroom_run">
			<?php wp_nonce_field( 'tfbz_newsroom_run' ); ?>
			<label><input type="checkbox" name="publish" value="1" <?php disabled( ! $enabled ); ?>> Publish approved stories on this run</label>
			<?php submit_button( 'Run Editorial Sync Now', 'secondary' ); ?>
		</form>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="tfbz_newsroom_catalog_sample">
			<?php wp_nonce_field( 'tfbz_newsroom_catalog_sample' ); ?>
			<p>Publish one eligible TMDB story in Template Mode, independently of the scheduled publishing switch.</p>
			<?php submit_button( 'Publish One Verified TMDB Story', 'secondary' ); ?>
		</form>
		<?php if ( $manual ) : ?>
			<h3>Latest manual run</h3>
			<p><?php echo esc_html( $manual['status'] ?? 'Complete' ); ?> · <?php echo esc_html( tfbz_editorial_display_time( $manual['checked_at'] ?? '' ) ); ?></p>
			<?php foreach ( $manual['catalog']['results'] ?? array() as $result ) : ?>
				<p><?php echo esc_html( ( $result['candidate'] ?? '' ) . ' · ' . ( $result['status'] ?? '' ) ); ?>
				<?php if ( 'published' === ( $result['status'] ?? '' ) && ! empty( $result['url'] ) ) : ?>
					<a href="<?php echo esc_url( $result['url'] ); ?>">View published article</a>
				<?php endif; ?></p>
			<?php endforeach; ?>
		<?php endif; ?>
		<?php if ( $preview ) : ?>
			<details><summary>Latest dry-run report</summary><pre><?php echo esc_html( wp_json_encode( $preview, JSON_PRETTY_PRINT ) ); ?></pre></details>
		<?php endif; ?>
	</div>
	<?php
}
