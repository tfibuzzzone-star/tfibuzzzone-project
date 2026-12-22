<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/** Private customer checkout for a WordPress account assigned to one staging show. */
final class TBZ_Pilot_Checkout {
    private const PAGE = 'tbz-pilot-checkout';
    private const GRANT = '_tbz_pilot_checkout_show';

    public static function assigned_show( $account ) {
        $grants = get_user_meta( $account, self::GRANT );
        return 1 === count( $grants ) ? absint( $grants[0] ) : 0;
    }

    public static function has_assignment( $account ) {
        return metadata_exists( 'user', $account, self::GRANT );
    }

    private static function eligible( $account ) {
        return $account && user_can( $account, 'read' ) && ! user_can( $account, 'edit_posts' )
            && ! user_can( $account, 'manage_options' ) && ! TBZ_Box_Office::assigned_show( $account->ID );
    }

    public static function staging_show( $account ) {
        return 'staging' === wp_get_environment_type() && self::eligible( $account )
            ? self::assigned_show( $account->ID ) : 0;
    }

    public static function current_show() {
        return self::staging_show( get_user_by( 'id', get_current_user_id() ) );
    }

    public static function register_menu() {
        if ( self::current_show() ) {
            $hook = add_menu_page( 'TBZ Test Checkout', 'TBZ Test Checkout', 'read', self::PAGE, array( self::class, 'render' ), 'dashicons-tickets' );
            if ( $hook ) {
                add_action( 'load-' . $hook, 'nocache_headers' );
                add_action( 'load-' . $hook, array( TBZ_Mobile_Pilot::class, 'handle_pairing' ) );
                add_action( 'admin_enqueue_scripts', static function ( $screen ) use ( $hook ) {
                    if ( $hook === $screen ) {
                        TBZ_Layout_Library::checkout_assets();
                    }
                } );
            }
        }
    }

    public static function url() {
        return admin_url( 'admin.php?page=' . self::PAGE );
    }

    public static function render() {
        $show = self::current_show();
        $pilot = $show ? TBZ_Pilot_Rehearsal::allocated_show( $show, true ) : null;
        if ( ! $pilot ) {
            wp_die( 'An assigned staging checkout with test seats is required.', '', array( 'response' => 403 ) );
        }
        echo '<div class="wrap tbz-layout-admin"><h1>TBZ Test Checkout</h1>';
        TBZ_Pilot_Rehearsal::render_checkout( $show, $pilot, false );
        TBZ_Mobile_Pilot::render_pairing( $show );
        echo '</div>';
    }

    public static function save_access() {
        if ( 'staging' !== wp_get_environment_type() || ! current_user_can( TBZ_Layout_Library::CAPABILITY ) ) {
            wp_die( 'A staging administrator is required.', '', array( 'response' => 403 ) );
        }
        $show = absint( self::input( 'show_id' ) );
        check_admin_referer( 'tbz_checkout_access_' . $show );
        $account = get_user_by( 'login', self::input( 'tester_login' ) );
        $action = self::input( 'access_action' );
        $notice = 'Choose a separate customer tester account and a show with saved test seats.';
        if ( $account && $show ) {
            $current = self::assigned_show( $account->ID );
            if ( 'revoke' === $action ) {
                TBZ_Mobile_Pilot::revoke( $account->ID, $show );
                delete_user_meta( $account->ID, self::GRANT, $show );
                $notice = in_array( (string) $show, get_user_meta( $account->ID, self::GRANT ), true )
                    ? 'Checkout access could not be revoked. Try again.' : 'Checkout access removed for this account and show.';
            } elseif ( 'assign' === $action && self::eligible( $account ) && TBZ_Pilot_Rehearsal::allocated_show( $show ) ) {
                if ( self::has_assignment( $account->ID ) && $current !== $show ) {
                    $notice = 'This tester has another or conflicting show assignment. Revoke it first.';
                } else {
                    if ( ! $current ) {
                        add_user_meta( $account->ID, self::GRANT, $show, true );
                    }
                    $notice = self::assigned_show( $account->ID ) === $show
                        ? 'Checkout access assigned for this show.' : 'Checkout access could not be saved. Try again.';
                }
            }
        }
        set_transient( 'tbz_rehearsal_notice_' . get_current_user_id(), $notice, MINUTE_IN_SECONDS );
        wp_safe_redirect( TBZ_Pilot_Rehearsal::url( $show ) );
        exit;
    }

    private static function input( $name ) {
        return isset( $_POST[ $name ] ) && is_string( $_POST[ $name ] ) ? trim( wp_unslash( $_POST[ $name ] ) ) : '';
    }

    public static function render_controls( $show ) {
        if ( 'staging' !== wp_get_environment_type() || ! current_user_can( TBZ_Layout_Library::CAPABILITY ) ) {
            return;
        }
        ?>
        <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
            <h3>Customer checkout access</h3>
            <p>Assign a separate subscriber account to this show.</p>
            <p><a href="<?php echo esc_url( self::url() ); ?>">Open the customer checkout address</a></p>
            <input type="hidden" name="action" value="tbz_checkout_access">
            <input type="hidden" name="show_id" value="<?php echo (int) $show; ?>">
            <?php wp_nonce_field( 'tbz_checkout_access_' . $show ); ?>
            <label>Customer tester WordPress username <input name="tester_login" required></label>
            <button class="button" type="submit" name="access_action" value="assign">Assign checkout tester</button>
            <button class="button" type="submit" name="access_action" value="revoke">Revoke checkout tester</button>
        </form>
        <?php
    }
}
