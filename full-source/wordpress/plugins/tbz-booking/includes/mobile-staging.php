<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/** Short-lived native access to one existing fictional staging draft. */
final class TBZ_Mobile_Staging {
    private const PAGE = 'tbz-mobile-staging';
    private const TTL = 45 * MINUTE_IN_SECONDS;

    public static function register_menu() {
        if ( 'staging' === wp_get_environment_type() ) {
            $hook = add_management_page( 'TBZ Mobile Preview', 'TBZ Mobile Preview', 'manage_options', self::PAGE, array( self::class, 'render' ) );
            if ( $hook ) {
                add_action( 'load-' . $hook, 'nocache_headers' );
            }
        }
    }

    public static function register_route() {
        if ( 'staging' !== wp_get_environment_type() ) {
            return;
        }
        register_rest_route( 'tbz/v1', '/mobile/drafts/(?P<page_id>[1-9][0-9]*)/shows/(?P<show>[a-z0-9-]+)', array(
            'methods' => array( WP_REST_Server::READABLE, WP_REST_Server::CREATABLE ),
            'permission_callback' => array( self::class, 'permission' ),
            'callback' => array( self::class, 'request' ),
        ) );
    }

    private static function editor( WP_REST_Request $request ) {
        $page = (int) $request->get_url_params()['page_id'];
        $key = $request->get_header( 'X-TBZ-Mobile' ) ?? '';
        if ( 'staging' !== wp_get_environment_type() || ! preg_match( '/\A[a-f0-9]{64}\z/', $key ) ) {
            return 0;
        }
        $pairing = get_transient( self::PAGE . '-' . $page );
        if ( ! is_array( $pairing ) || ! hash_equals( $pairing['hash'], hash( 'sha256', $key ) )
            || ! TBZ_Demo_Inventory::allowed_page( get_post( $page ), $pairing['editor'] ) ) {
            return 0;
        }
        return (int) $pairing['editor'];
    }

    public static function permission( WP_REST_Request $request ) {
        return self::editor( $request ) > 0 ? true : self::invalid_pairing();
    }

    private static function invalid_pairing() {
        return new WP_Error( 'tbz_mobile_pairing', 'This mobile pairing is invalid, expired or revoked.', array( 'status' => 403 ) );
    }

    public static function request( WP_REST_Request $request ) {
        $editor = self::editor( $request );
        if ( ! $editor ) {
            return self::invalid_pairing();
        }

        $params = $request->get_url_params();
        $inventory = new WP_REST_Request( $request->get_method() );
        $inventory->set_param( 'page_id', (int) $params['page_id'] );
        $inventory->set_param( 'show', $params['show'] );
        $inventory->set_header( 'X-TBZ-Hold', $request->get_header( 'X-TBZ-Hold' ) ?? '' );
        if ( 'POST' === $request->get_method() ) {
            $action = $request->get_param( 'action' );
            if ( ! in_array( $action, array( 'hold', 'release', 'confirm' ), true ) ) {
                return new WP_Error( 'tbz_mobile_action', 'Use hold, release or confirm.', array( 'status' => 400 ) );
            }
            $inventory->set_param( 'action', $action );
            $inventory->set_param( 'seats', $request->get_param( 'seats' ) );
        }

        $response = TBZ_Demo_Inventory::request( $inventory, $editor );
        if ( ! is_wp_error( $response ) ) {
            $data = $response->get_data();
            $data['nextHoldKey'] = bin2hex( random_bytes( 32 ) );
            $response->set_data( $data );
        }
        return $response;
    }

    public static function render() {
        if ( 'staging' !== wp_get_environment_type() || ! current_user_can( 'manage_options' ) ) {
            wp_die( 'A staging administrator is required.', '', array( 'response' => 403 ) );
        }
        $code = '';
        $feedback = '';
        $page = '';
        if ( 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) ) {
            check_admin_referer( self::PAGE );
            $page = isset( $_POST['draft_id'] ) && is_string( $_POST['draft_id'] ) ? absint( $_POST['draft_id'] ) : 0;
            $action = $_POST['pairing_action'] ?? '';
            if ( ! $page ) {
                $feedback = 'Enter a WordPress draft page ID.';
            } elseif ( 'revoke' === $action ) {
                delete_transient( self::PAGE . '-' . $page );
                $feedback = 'Mobile access revoked for this page.';
            } elseif ( 'pair' === $action && TBZ_Demo_Inventory::allowed_page( get_post( $page ) ) ) {
                $key = bin2hex( random_bytes( 32 ) );
                if ( set_transient( self::PAGE . '-' . $page, array( 'hash' => hash( 'sha256', $key ), 'editor' => get_current_user_id() ), self::TTL ) ) {
                    $code = $page . '-' . $key;
                } else {
                    $feedback = 'The pairing key could not be saved. Try again.';
                }
            } else {
                $feedback = 'Select an editable TBZ draft or private page.';
            }
        }
        ?>
        <div class="wrap">
            <h1>TBZ Mobile Preview</h1>
            <p>Pair the app with the fictional seat inventory on a WordPress draft. Each draft has one active pairing key for up to 45 minutes.</p>
            <form method="post" action="<?php echo esc_url( admin_url( 'tools.php?page=' . self::PAGE ) ); ?>">
                <?php wp_nonce_field( self::PAGE ); ?>
                <label for="tbz-mobile-draft">Booking draft page ID</label>
                <input type="number" min="1" required name="draft_id" id="tbz-mobile-draft" value="<?php echo esc_attr( $page ); ?>">
                <button type="submit" class="button button-primary" name="pairing_action" value="pair">Create pairing key</button>
                <button type="submit" class="button" name="pairing_action" value="revoke">Revoke pairing key</button>
            </form>
            <?php if ( $feedback ) : ?>
                <p role="status"><?php echo esc_html( $feedback ); ?></p>
            <?php endif; ?>
            <?php if ( $code ) : ?>
                <p><label for="tbz-mobile-code">Pairing key</label></p>
                <input id="tbz-mobile-code" type="text" class="large-text code" readonly value="<?php echo esc_attr( $code ); ?>">
                <p>Copy this key into the app. Creating a new key revokes the previous key for this draft.</p>
            <?php endif; ?>
        </div>
        <?php
    }
}
