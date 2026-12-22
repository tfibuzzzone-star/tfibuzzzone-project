<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/** A show-specific staging check by a separate WordPress account. */
final class TBZ_Box_Office {
    private const PAGE = 'tbz-box-office';
    private const SCHEMA = 'tbz_box_office_schema';
    private static $posted_show = 0;

    private static function staging() {
        return 'staging' === wp_get_environment_type();
    }

    private static function operator_show() {
        if ( ! self::staging() || ! current_user_can( 'read' ) || current_user_can( 'manage_options' ) ) {
            return 0;
        }
        $operator = get_current_user_id();
        return TBZ_Pilot_Checkout::has_assignment( $operator ) ? 0 : self::assigned_show( $operator );
    }

    public static function assigned_show( $operator ) {
        if ( '1' !== get_option( self::SCHEMA ) ) {
            return 0;
        }
        global $wpdb;
        $grants = self::grants();
        return absint( $wpdb->get_var( $wpdb->prepare( "SELECT show_id FROM `{$grants}` WHERE operator_id = %d", $operator ) ) );
    }

    public static function register_menu() {
        if ( self::operator_show() ) {
            $hook = add_menu_page( 'TBZ Box Office', 'TBZ Box Office', 'read', self::PAGE, array( self::class, 'render' ), 'dashicons-tickets-alt' );
            if ( $hook ) {
                add_action( 'load-' . $hook, array( self::class, 'load' ) );
            }
        }
    }

    public static function load() {
        nocache_headers();
        if ( 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) ) {
            $show = self::operator_show();
            if ( ! $show ) {
                wp_die( 'A rehearsal show assignment is required.', '', array( 'response' => 403 ) );
            }
            check_admin_referer( 'tbz_box_office_check_' . $show );
            self::$posted_show = $show;
        }
    }

    private static function text( $name ) {
        return isset( $_POST[ $name ] ) && is_string( $_POST[ $name ] ) ? trim( wp_unslash( $_POST[ $name ] ) ) : '';
    }

    public static function save_access() {
        if ( ! self::staging() || ! current_user_can( TBZ_Layout_Library::CAPABILITY ) ) {
            wp_die( 'A staging administrator is required.', '', array( 'response' => 403 ) );
        }
        $show = absint( self::text( 'show_id' ) );
        check_admin_referer( 'tbz_box_office_access_' . $show );
        $account = get_user_by( 'login', self::text( 'operator_login' ) );
        $action = self::text( 'access_action' );
        $notice = 'Select a show with saved test seats and an eligible WordPress operator account.';
        global $wpdb;
        $grants = self::grants();
        try {
            if ( $account && $show && 'revoke' === $action ) {
                self::ensure_tables();
                $removed = $wpdb->delete( $grants, array( 'operator_id' => $account->ID, 'show_id' => $show ), array( '%d', '%d' ) );
                $notice = false === $removed ? 'Box-office access could not be revoked. Try again.' : 'Box-office access is removed for this account and show.';
            } elseif ( $account && 'assign' === $action && user_can( $account, 'read' ) && ! user_can( $account, 'manage_options' )
                && ! TBZ_Pilot_Checkout::has_assignment( $account->ID ) && TBZ_Pilot_Rehearsal::allocated_show( $show ) ) {
                self::ensure_tables();
                $saved = $wpdb->query( $wpdb->prepare(
                    "INSERT INTO `{$grants}` (operator_id, show_id) VALUES (%d, %d)
                     ON DUPLICATE KEY UPDATE operator_id = operator_id",
                    $account->ID, $show
                ) );
                $current = self::assigned_show( $account->ID );
                $notice = false === $saved || ! $current ? 'Box-office access could not be saved. Try again.'
                    : ( $current === $show ? 'Box-office access assigned for this rehearsal show.'
                        : 'This account is assigned to another rehearsal show. Revoke that assignment first.' );
            }
        } catch ( RuntimeException | mysqli_sql_exception $error ) {
            $notice = 'Box-office access could not be updated. Try again.';
        }
        set_transient( 'tbz_rehearsal_notice_' . get_current_user_id(), $notice, MINUTE_IN_SECONDS );
        wp_safe_redirect( TBZ_Pilot_Rehearsal::url( $show ) );
        exit;
    }

    private static function table() {
        global $wpdb;
        return $wpdb->prefix . 'tbz_box_office_checks';
    }

    private static function grants() {
        global $wpdb;
        return $wpdb->prefix . 'tbz_box_office_grants';
    }

    private static function ensure_tables() {
        if ( '1' === get_option( self::SCHEMA ) ) {
            return;
        }
        global $wpdb;
        $table = self::table();
        $grants = self::grants();
        $collation = $wpdb->get_charset_collate();
        $created = $wpdb->query(
            "CREATE TABLE IF NOT EXISTS `{$grants}` (
                operator_id BIGINT UNSIGNED NOT NULL,
                show_id BIGINT UNSIGNED NOT NULL,
                PRIMARY KEY (operator_id),
                KEY show_id (show_id)
            ) ENGINE=InnoDB {$collation}"
        );
        $record_created = $wpdb->query(
            "CREATE TABLE IF NOT EXISTS `{$table}` (
                show_id BIGINT UNSIGNED NOT NULL,
                booking_ref VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                operator_id BIGINT UNSIGNED NOT NULL,
                payment_status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                checked_at DATETIME NOT NULL,
                PRIMARY KEY (show_id, booking_ref),
                KEY show_checked (show_id, checked_at)
            ) ENGINE=InnoDB {$collation}"
        );
        if ( false === $created || false === $record_created ) {
            throw new RuntimeException( 'Could not create the box-office tables.' );
        }
        update_option( self::SCHEMA, '1', false );
    }

    private static function record( $show, array $ticket ) {
        global $wpdb;
        $table = self::table();
        $grants = self::grants();
        $operator = get_current_user_id();
        $saved = $wpdb->query( $wpdb->prepare(
            "INSERT INTO `{$table}` (show_id, booking_ref, operator_id, payment_status, checked_at)
             SELECT show_id, %s, operator_id, %s, UTC_TIMESTAMP() FROM `{$grants}`
             WHERE operator_id = %d AND show_id = %d
             ON DUPLICATE KEY UPDATE booking_ref = booking_ref",
            $ticket['reference'], $ticket['paymentStatus'], $operator, $show
        ) );
        if ( false === $saved ) {
            throw new RuntimeException( 'Could not save the box-office check record.' );
        }
        $checked = $wpdb->get_var( $wpdb->prepare(
            "SELECT entry.checked_at FROM `{$table}` AS entry JOIN `{$grants}` AS grant_record ON grant_record.show_id = entry.show_id
             WHERE entry.show_id = %d AND entry.booking_ref = %s AND grant_record.operator_id = %d",
            $show, $ticket['reference'], $operator
        ) );
        if ( ! is_string( $checked ) || ! $checked ) {
            throw new RuntimeException( 'Could not load the box-office check record.' );
        }
        return $checked;
    }

    private static function payment_label( $status ) {
        return 'captured' === $status ? 'Razorpay test capture verified' : 'No linked Razorpay test payment';
    }

    public static function render() {
        $show = self::operator_show();
        if ( ! $show ) {
            wp_die( 'A rehearsal show assignment is required.', '', array( 'response' => 403 ) );
        }
        $checked = '';
        $reference = '';
        $ticket = null;
        $error = '';
        try {
            $pilot = TBZ_Pilot_Rehearsal::allocated_show( $show );
            if ( ! $pilot ) {
                wp_die( 'The assigned rehearsal show is unavailable.', '', array( 'response' => 404 ) );
            }
            if ( 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) ) {
                if ( self::$posted_show !== $show ) {
                    wp_die( 'The show assignment changed. Open TBZ Box Office again.', '', array( 'response' => 403 ) );
                }
                $reference = strtoupper( self::text( 'ticket_reference' ) );
                $result = TBZ_Pilot_Rehearsal::lookup_ticket( $show, $reference );
                if ( is_wp_error( $result ) ) {
                    $error = $result->get_error_message();
                } else {
                    $ticket = $result->get_data();
                    $checked = self::record( $show, $ticket );
                }
            }
        } catch ( RuntimeException | mysqli_sql_exception $failure ) {
            $error = 'The box-office check is temporarily unavailable. Try again.';
        }
        ?>
        <div class="wrap">
            <h1>TBZ Box Office</h1>
            <p>Rehearsal tickets have no admission value.</p>
            <?php if ( ! empty( $pilot ) ) : ?>
                <p><?php echo esc_html( $pilot['venue_name'] . ' · ' . $pilot['screen_name'] . ' · ' . $pilot['film_title'] . ' · Show ' . $pilot['operator_show'] ); ?></p>
                <form method="post" action="<?php echo esc_url( admin_url( 'admin.php?page=' . self::PAGE ) ); ?>">
                    <?php wp_nonce_field( 'tbz_box_office_check_' . $show ); ?>
                    <label for="tbz-box-office-ref">Test booking reference</label>
                    <input id="tbz-box-office-ref" name="ticket_reference" class="regular-text" type="text" required maxlength="29" value="<?php echo esc_attr( $reference ); ?>">
                    <?php submit_button( 'Verify and record test ticket' ); ?>
                </form>
            <?php endif; ?>
            <?php if ( $error ) : ?>
                <div class="notice notice-error" role="alert"><p><?php echo esc_html( $error ); ?></p></div>
            <?php elseif ( $checked ) : ?>
                <div class="notice notice-success" role="status">
                    <p><?php echo esc_html( 'Test ticket verified · ' . $ticket['reference'] . ' · ' . implode( ' · ', $ticket['seats'] ) ); ?></p>
                    <p><?php echo esc_html( self::payment_label( $ticket['paymentStatus'] ) . '. Box-office check first recorded at ' . $checked . ' UTC.' ); ?></p>
                </div>
            <?php endif; ?>
        </div>
        <?php
    }

    public static function render_controls( $show ) {
        if ( ! self::staging() || ! current_user_can( TBZ_Layout_Library::CAPABILITY ) ) {
            return;
        }
        global $wpdb;
        $account_names = array();
        $history = array();
        if ( '1' === get_option( self::SCHEMA ) ) {
            $table = self::table();
            $grants = self::grants();
            $account_names = $wpdb->get_col( $wpdb->prepare(
                "SELECT account.user_login FROM `{$grants}` AS grant_record INNER JOIN `{$wpdb->users}` AS account ON account.ID = grant_record.operator_id
                 WHERE grant_record.show_id = %d ORDER BY account.user_login LIMIT 50",
                $show
            ) );
            $history = $wpdb->get_results( $wpdb->prepare(
                "SELECT booking_ref, operator_id, payment_status, checked_at FROM `{$table}`
                 WHERE show_id = %d ORDER BY checked_at DESC, booking_ref ASC LIMIT 10",
                $show
            ), ARRAY_A );
        }
        ?>
        <section>
            <h3>Box-office access</h3>
            <p><?php echo esc_html( 'Assigned operators · ' . ( $account_names ? implode( ', ', $account_names ) : 'None' ) ); ?></p>
            <p>Assign a separate WordPress account. Assigned operators open <strong>TBZ Box Office</strong> in their staging dashboard.</p>
            <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
                <input type="hidden" name="action" value="tbz_box_office_access">
                <input type="hidden" name="show_id" value="<?php echo (int) $show; ?>">
                <?php wp_nonce_field( 'tbz_box_office_access_' . $show ); ?>
                <label>Operator WordPress username <input name="operator_login" required></label>
                <button class="button" type="submit" name="access_action" value="assign">Assign operator</button>
                <button class="button" type="submit" name="access_action" value="revoke">Revoke operator</button>
            </form>
            <?php if ( $history ) : ?>
                <h3>Recent box-office checks</h3>
                <ul>
                    <?php foreach ( $history as $check ) : ?>
                        <?php $operator = get_userdata( (int) $check['operator_id'] ); ?>
                        <li><?php echo esc_html( $check['booking_ref'] . ' · ' . ( $operator ? $operator->user_login : 'Former operator' )
                            . ' · ' . $check['checked_at'] . ' UTC · ' . self::payment_label( $check['payment_status'] ) ); ?></li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>
        </section>
        <?php
    }
}
