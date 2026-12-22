<?php
/**
 * Plugin Name: TFIBuzzZone Browser Audit
 * Description: Dispatches a browser audit every six hours and emails its completed report.
 * Version: 1.0.0
 * Requires PHP: 8.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const TFBZ_AUDIT_REPO = 'tfibuzzzone-star/tfibuzzzone-site-audit';
const TFBZ_AUDIT_WORKFLOW = 'audit.yml';
const TFBZ_AUDIT_RECIPIENT = 'tfibuzzzone@gmail.com';

add_action( 'admin_menu', function () {
	add_management_page( 'TFIBuzzZone Audit', 'TFIBuzzZone Audit', 'manage_options', 'tfbz-audit', 'tfbz_audit_settings' );
} );

function tfbz_audit_settings(): void {
	$state = get_option( 'tfbz_audit_state', array() );
	?>
	<div class="wrap">
		<h1>TFIBuzzZone Audit</h1>
		<p>Repository <code><?php echo esc_html( TFBZ_AUDIT_REPO ); ?></code></p>
		<p>Report recipient <code><?php echo esc_html( TFBZ_AUDIT_RECIPIENT ); ?></code></p>
		<p>GitHub credential: <?php echo get_option( 'tfbz_audit_github_token' ) ? 'Configured' : 'Required'; ?></p>
		<p>Last result: <?php echo esc_html( $state['message'] ?? 'Waiting for the hosting cron job.' ); ?></p>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
			<input type="hidden" name="action" value="tfbz_audit_save_token">
			<?php wp_nonce_field( 'tfbz_audit_save_token' ); ?>
			<p><label for="tfbz-audit-token">Fine-grained GitHub token for this repository, with Actions read and write</label></p>
			<input type="password" id="tfbz-audit-token" name="token" autocomplete="new-password" class="regular-text" required>
			<?php submit_button( 'Save GitHub token' ); ?>
		</form>
		<p>Hosting cron command <code>wp tfbz-audit tick</code>. The command starts the first run when configured, collects finished reports, and dispatches subsequent audits at six-hour intervals.</p>
	</div>
	<?php
}

add_action( 'admin_post_tfbz_audit_save_token', function () {
	if ( ! current_user_can( 'manage_options' ) ) {
		wp_die( 'Access denied.', '', array( 'response' => 403 ) );
	}
	check_admin_referer( 'tfbz_audit_save_token' );
	$token = isset( $_POST['token'] ) && is_string( $_POST['token'] ) ? trim( wp_unslash( $_POST['token'] ) ) : '';
	if ( ! preg_match( '/^github_pat_[A-Za-z0-9_]+$/D', $token ) ) {
		wp_die( 'Enter a fine-grained GitHub personal access token.', '', array( 'response' => 400 ) );
	}
	$check = tfbz_audit_request( $token, 'GET', '/actions/workflows/' . TFBZ_AUDIT_WORKFLOW );
	if ( 200 !== wp_remote_retrieve_response_code( $check ) ) {
		wp_die( 'GitHub could not read the workflow with this credential. Check the repository and the token permissions.', '', array( 'response' => 400 ) );
	}
	update_option( 'tfbz_audit_github_token', $token, false );
	wp_safe_redirect( admin_url( 'tools.php?page=tfbz-audit' ) );
	exit;
} );

function tfbz_audit_request( string $token, string $method, string $path, ?array $body = null ) {
	$args = array(
		'method' => $method,
		'timeout' => 20,
		'redirection' => 0,
		'headers' => array(
			'Authorization' => 'Bearer ' . $token,
			'Accept' => 'application/vnd.github+json',
			'Content-Type' => 'application/json',
			'User-Agent' => 'TFIBuzzZone Browser Audit',
			'X-GitHub-Api-Version' => '2022-11-28',
		),
	);
	if ( null !== $body ) {
		$args['body'] = wp_json_encode( $body );
	}
	return wp_safe_remote_request( 'https://api.github.com/repos/' . TFBZ_AUDIT_REPO . $path, $args );
}

function tfbz_audit_report( string $token, int $run_id ): ?string {
	$response = tfbz_audit_request( $token, 'GET', '/actions/runs/' . $run_id . '/artifacts?name=email-report' );
	$payload = json_decode( wp_remote_retrieve_body( $response ), true );
	$artifact_id = (int) ( $payload['artifacts'][0]['id'] ?? 0 );
	if ( ! $artifact_id || ! class_exists( 'ZipArchive' ) ) {
		return null;
	}
	$archive = tfbz_audit_request( $token, 'GET', '/actions/artifacts/' . $artifact_id . '/zip' );
	$location = wp_remote_retrieve_header( $archive, 'location' );
	if ( 302 !== wp_remote_retrieve_response_code( $archive ) || ! is_string( $location ) || 'https' !== wp_parse_url( $location, PHP_URL_SCHEME ) ) {
		return null;
	}
	if ( ! function_exists( 'wp_tempnam' ) ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
	}
	$file = wp_tempnam( 'tfbz-audit-report.zip' );
	if ( ! $file ) {
		return null;
	}
	try {
		$download = wp_safe_remote_get(
			$location,
			array( 'timeout' => 20, 'stream' => true, 'filename' => $file, 'limit_response_size' => 262144 )
		);
		if ( 200 !== wp_remote_retrieve_response_code( $download ) ) {
			return null;
		}
		$zip = new ZipArchive();
		if ( true !== $zip->open( $file ) ) {
			return null;
		}
		$report = $zip->getFromName( 'report.md', 131072 );
		$zip->close();
		return is_string( $report ) && str_starts_with( $report, '# TFIBuzzZone browser and benchmark audit' ) ? $report : null;
	} finally {
		wp_delete_file( $file );
	}
}

function tfbz_audit_tick(): void {
	$token = get_option( 'tfbz_audit_github_token', '' );
	if ( ! $token ) {
		WP_CLI::error( 'Save a GitHub credential in Tools → TFIBuzzZone Audit first.' );
	}
	if ( time() - (int) get_option( 'tfbz_audit_lock', time() ) > 600 ) {
		delete_option( 'tfbz_audit_lock' );
	}
	if ( ! add_option( 'tfbz_audit_lock', time(), '', false ) ) {
		WP_CLI::log( 'Audit tick already in progress.' );
		return;
	}

	$state = get_option( 'tfbz_audit_state', array() );
	$now = time();
	try {
		if ( ! empty( $state['id'] ) ) {
			$response = tfbz_audit_request( $token, 'GET', '/actions/workflows/' . TFBZ_AUDIT_WORKFLOW . '/runs?event=workflow_dispatch&per_page=35' );
			if ( 200 !== wp_remote_retrieve_response_code( $response ) ) {
				$state['message'] = 'Could not check workflow status. GitHub HTTP ' . (int) wp_remote_retrieve_response_code( $response ) . '.';
				return;
			}
			$payload = json_decode( wp_remote_retrieve_body( $response ), true );
			foreach ( $payload['workflow_runs'] ?? array() as $run ) {
				if ( 'TFIBuzzZone audit · ' . $state['id'] === $run['display_title'] ) {
					$state['run_id'] = (int) $run['id'];
					if ( 'completed' === $run['status'] ) {
						$report = tfbz_audit_report( $token, $state['run_id'] );
						if ( null === $report && $now - $state['attempted'] < HOUR_IN_SECONDS ) {
							$state['message'] = 'Workflow complete. Waiting for its report artifact.';
							return;
						}
						$run_url = 'https://github.com/' . TFBZ_AUDIT_REPO . '/actions/runs/' . $state['run_id'];
						$report = $report ?? 'This browser audit did not produce a report. The run concluded with ' . ( $run['conclusion'] ?? 'an unknown result' ) . '.';
						if ( ! wp_mail( TFBZ_AUDIT_RECIPIENT, 'TFIBuzzZone six-hour audit · ' . $state['id'], $report . "\n\nRun evidence: " . $run_url ) ) {
							$state['message'] = 'WordPress reported a mail failure. Delivery will retry on the next tick.';
							return;
						}
						$state['message'] = 'WordPress accepted the email for sending at ' . wp_date( 'Y-m-d H:i T' ) . '.';
						unset( $state['id'], $state['attempted'], $state['run_id'] );
						break;
					}
					$state['message'] = 'Browser audit ' . $run['status'] . ' in GitHub Actions.';
					return;
				}
			}
		}

		if ( empty( $state['id'] ) ) {
			if ( $now - (int) ( $state['last_dispatch'] ?? 0 ) < 6 * HOUR_IN_SECONDS ) {
				return;
			}
			$state['id'] = gmdate( 'Ymd\THis\Z', $now );
		}
		if ( $now - (int) ( $state['attempted'] ?? 0 ) < 20 * MINUTE_IN_SECONDS ) {
			return;
		}

		$state['attempted'] = $now;
		update_option( 'tfbz_audit_state', $state, false );
		$dispatch = tfbz_audit_request(
			$token,
			'POST',
			'/actions/workflows/' . TFBZ_AUDIT_WORKFLOW . '/dispatches',
			array( 'ref' => 'main', 'inputs' => array( 'audit_id' => $state['id'] ) )
		);
		$status = wp_remote_retrieve_response_code( $dispatch );
		if ( in_array( $status, array( 200, 204 ), true ) ) {
			$state['last_dispatch'] = $now;
			$state['message'] = 'WordPress dispatched the browser audit at ' . wp_date( 'Y-m-d H:i T' ) . '.';
		} else {
			$state['message'] = 'GitHub did not accept workflow dispatch. HTTP ' . (int) $status . '.';
		}
	} finally {
		update_option( 'tfbz_audit_state', $state, false );
		delete_option( 'tfbz_audit_lock' );
		WP_CLI::log( $state['message'] ?? 'No audit due.' );
	}
}

if ( defined( 'WP_CLI' ) && WP_CLI ) {
	WP_CLI::add_command( 'tfbz-audit tick', 'tfbz_audit_tick' );
}
