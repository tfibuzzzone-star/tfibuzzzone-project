<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/** An assigned customer's short-lived access to the same checkout from a native client. */
final class TBZ_Mobile_Pilot {
    private const PREFIX = 'tbz-mobile-pilot-';
    private const TTL = 45 * MINUTE_IN_SECONDS;
    private static $code = '';
    private static $feedback = '';

    public static function register_route() {
        if ( 'staging' !== wp_get_environment_type() ) {
            return;
        }
        register_rest_route( 'tbz/v1', '/mobile/pilot-shows/(?P<id>[1-9][0-9]{0,17})/checkout', array(
            'methods' => array( WP_REST_Server::READABLE, WP_REST_Server::CREATABLE ),
            'permission_callback' => array( self::class, 'permission' ),
            'callback' => array( self::class, 'request' ),
        ) );
    }

    private static function pairing_owner( WP_REST_Request $request ) {
        $code = $request->get_header( 'X-TBZ-Mobile' ) ?? '';
        if ( 'staging' !== wp_get_environment_type() || ! preg_match( '/\A([1-9][0-9]{0,17})-([a-f0-9]{64})\z/', $code, $parts ) ) {
            return 0;
        }
        $owner = (int) $parts[1];
        $show = (int) $request->get_url_params()['id'];
        $pairing = get_transient( self::PREFIX . $owner );
        if ( ! is_array( $pairing ) || $show !== $pairing['show'] || time() >= $pairing['expires']
            || ! hash_equals( $pairing['hash'], hash( 'sha256', $parts[2] ) ) ) {
            return 0;
        }
        return $show === TBZ_Pilot_Checkout::staging_show( get_user_by( 'id', $owner ) ) ? $owner : 0;
    }

    private static function denied() {
        return new WP_Error( 'tbz_mobile_pilot_pairing', 'This pilot pairing is invalid, expired or revoked.', array( 'status' => 403 ) );
    }

    public static function permission( WP_REST_Request $request ) {
        return self::pairing_owner( $request ) ? true : self::denied();
    }

    public static function request( WP_REST_Request $request ) {
        $owner = self::pairing_owner( $request );
        if ( ! $owner ) {
            return self::denied();
        }
        return TBZ_Pilot_Rehearsal::checkout( $request, $owner, false, true );
    }

    public static function revoke( $owner, $show ) {
        $pairing = get_transient( self::PREFIX . $owner );
        if ( is_array( $pairing ) && $show === $pairing['show'] ) {
            delete_transient( self::PREFIX . $owner );
        }
    }

    public static function handle_pairing() {
        $action = $_POST['pilot_pairing_action'] ?? '';
        if ( 'POST' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) || ! in_array( $action, array( 'pair', 'revoke' ), true ) ) {
            return;
        }
        $show = TBZ_Pilot_Checkout::current_show();
        $owner = get_current_user_id();
        if ( ! $show || ! TBZ_Pilot_Rehearsal::allocated_show( $show ) ) {
            wp_die( 'An assigned staging checkout with test seats is required.', '', array( 'response' => 403 ) );
        }
        check_admin_referer( self::PREFIX . $show );
        if ( 'revoke' === $action ) {
            self::revoke( $owner, $show );
            self::$feedback = 'Native checkout pairing revoked.';
            return;
        }
        $key = bin2hex( random_bytes( 32 ) );
        $pairing = array( 'show' => $show, 'hash' => hash( 'sha256', $key ), 'expires' => time() + self::TTL );
        if ( set_transient( self::PREFIX . $owner, $pairing, self::TTL ) ) {
            self::$code = $show . '-' . $owner . '-' . $key;
        } else {
            self::$feedback = 'The pairing could not be saved. Try again.';
        }
    }

    public static function render_pairing( $show ) {
        ?>
        <section aria-label="Native checkout pairing">
            <h2>Native checkout pairing</h2>
            <p>The pairing gives a test device access to this show's checkout for up to 45 minutes. Keep the code private.</p>
            <form method="post" action="<?php echo esc_url( TBZ_Pilot_Checkout::url() ); ?>">
                <?php wp_nonce_field( self::PREFIX . $show ); ?>
                <button type="submit" class="button" name="pilot_pairing_action" value="pair">Create pilot pairing</button>
                <button type="submit" class="button" name="pilot_pairing_action" value="revoke">Revoke pilot pairing</button>
            </form>
            <?php if ( self::$feedback ) : ?>
                <p role="status"><?php echo esc_html( self::$feedback ); ?></p>
            <?php endif; ?>
            <?php if ( self::$code ) : ?>
                <p><label for="tbz-pilot-code">Pilot pairing code</label></p>
                <input id="tbz-pilot-code" type="text" class="large-text code" readonly value="<?php echo esc_attr( self::$code ); ?>">
                <p>Creating a new code deactivates the previous code.</p>
            <?php endif; ?>
        </section>
        <?php
    }
}
