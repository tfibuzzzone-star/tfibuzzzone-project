<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

final class TBZ_Pilot_Rehearsal {
    public static function selected_id() {
        return isset( $_GET['pilot_show'] ) && is_scalar( $_GET['pilot_show'] ) ? absint( $_GET['pilot_show'] ) : 0;
    }

    public static function url( $id ) {
        return add_query_arg(
            array( 'page' => TBZ_Layout_Library::PAGE, 'pilot_show' => $id ),
            admin_url( 'tools.php' )
        );
    }

    public static function register_route() {
        register_rest_route( 'tbz/v1', '/pilot-shows/(?P<id>[1-9][0-9]*)/rehearsal', array(
            'methods' => array( 'GET', 'POST' ),
            'permission_callback' => array( self::class, 'checkout_permission' ),
            'callback' => array( self::class, 'request' ),
        ) );
        register_rest_route( 'tbz/v1', '/pilot-shows/(?P<id>[1-9][0-9]*)/verify-ticket', array(
            'methods' => 'POST',
            'permission_callback' => array( self::class, 'permission' ),
            'callback' => array( self::class, 'verify_ticket' ),
        ) );
    }

    public static function checkout_permission( WP_REST_Request $request ) {
        $assigned = TBZ_Pilot_Checkout::current_show();
        if ( $assigned && $assigned === (int) $request->get_url_params()['id'] ) {
            return true;
        }
        return self::permission();
    }

    public static function permission() {
        if ( current_user_can( TBZ_Layout_Library::CAPABILITY ) ) {
            return true;
        }
        return new WP_Error( 'tbz_pilot_access', 'Sign in as a TBZ administrator.', array( 'status' => rest_authorization_required_code() ) );
    }

    public static function request( WP_REST_Request $request ) {
        return self::checkout( $request, get_current_user_id(), current_user_can( TBZ_Layout_Library::CAPABILITY ) );
    }

    public static function checkout( WP_REST_Request $request, $owner, $manage, $mobile = false ) {
        try {
            $id = (int) $request->get_url_params()['id'];
            $pilot = self::load( $id );
            if ( ! $pilot ) {
                return new WP_Error( 'tbz_pilot_missing', 'Pilot show draft not found.', array( 'status' => 404 ) );
            }
            if ( ! $pilot['allocation'] ) {
                return new WP_Error( 'tbz_pilot_no_allocation', 'Save the operator test allocation first.', array( 'status' => 409 ) );
            }
            // Page zero reserves a separate namespace from every public-site draft preview.
            $show = array( 'id' => 'pilot-' . $id, 'price' => (int) $pilot['price_paise'] / 100, 'blocked' => array() );
            $uses_gateway = TBZ_Razorpay_Test::configured();
            $write_action = 'POST' === $request->get_method() ? $request->get_param( 'action' ) : null;
            if ( in_array( $write_action, array( 'start_gateway', 'check_gateway' ), true ) ) {
                if ( ! $uses_gateway ) {
                    return new WP_Error( 'tbz_gateway_disabled', 'Razorpay Test Mode is not configured on staging.', array( 'status' => 409 ) );
                }
                $response = self::gateway( $request, $write_action, $pilot, $show, $owner, $manage );
                return $mobile ? self::mobile_snapshot( $response, $pilot, $uses_gateway ) : $response;
            }
            if ( $uses_gateway && 'confirm' === $write_action ) {
                return new WP_Error( 'tbz_gateway_required', 'Verify the hosted Razorpay test payment first.', array( 'status' => 409 ) );
            }

            $outcome = null;
            $inventory_request = $request;
            if ( 'POST' === $request->get_method() && 'confirm' === $request->get_param( 'action' ) ) {
                $outcome = $request->get_param( 'payment_outcome' ) ?? 'approved';
                if ( ! in_array( $outcome, array( 'approved', 'declined', 'pending' ), true ) ) {
                    return new WP_Error( 'tbz_pilot_payment_outcome', 'Choose a supported test payment outcome.', array( 'status' => 400 ) );
                }
                if ( 'approved' !== $outcome ) {
                    $inventory_request = new WP_REST_Request( 'GET' );
                    $inventory_request->set_header( 'X-TBZ-Hold', $request->get_header( 'X-TBZ-Hold' ) ?? '' );
                }
            }

            $response = TBZ_Demo_Inventory::rehearse( $inventory_request, 0, $show, $pilot['allocation'], null, $owner );
            if ( is_wp_error( $response ) ) {
                return $response;
            }
            $data = $response->get_data();
            $attempt = $data['attempt'];
            if ( $outcome && 'approved' !== $outcome && 'held' !== ( $attempt['state'] ?? null ) ) {
                return new WP_Error( 'tbz_pilot_payment_hold', 'An active test hold is required.', array( 'status' => 409 ) );
            }
            if ( in_array( $attempt['state'] ?? null, array( 'held', 'confirmed' ), true ) ) {
                $data['payment'] = array(
                    'mode' => $uses_gateway ? 'razorpay_test' : 'simulation',
                    'amountMinor' => (int) $pilot['price_paise'] * count( $attempt['seats'] ),
                    'currency' => 'INR',
                    'status' => 'confirmed' === $attempt['state'] && ! $uses_gateway ? 'approved' : ( $outcome ?? 'awaiting' ),
                );
                $response->set_data( $data );
            }
            return $mobile ? self::mobile_snapshot( $response, $pilot, $uses_gateway ) : $response;
        } catch ( RuntimeException $error ) {
            return new WP_Error( 'tbz_pilot_unavailable', 'The pilot rehearsal is temporarily unavailable.', array( 'status' => 503 ) );
        }
    }

    private static function gateway( WP_REST_Request $request, $action, array $pilot, array $show, $owner, $manage ) {
        $hold = $request->get_header( 'X-TBZ-Hold' ) ?? '';
        if ( ! preg_match( '/\A[a-f0-9]{64}\z/', $hold ) ) {
            return new WP_Error( 'tbz_gateway_hold', 'Use a valid test seat hold.', array( 'status' => 400 ) );
        }
        $read = new WP_REST_Request( 'GET' );
        $read->set_header( 'X-TBZ-Hold', $hold );
        $snapshot = TBZ_Demo_Inventory::rehearse( $read, 0, $show, $pilot['allocation'], null, $owner );
        if ( is_wp_error( $snapshot ) ) {
            return $snapshot;
        }
        $data = $snapshot->get_data();
        $attempt = $data['attempt'];
        if ( ! $attempt || ( 'start_gateway' === $action && 'held' !== $attempt['state'] ) ) {
            return new WP_Error( 'tbz_gateway_hold', 'Start a new test seat hold before opening a payment link.', array( 'status' => 409 ) );
        }
        $amount = (int) $pilot['price_paise'] * count( $attempt['seats'] );
        try {
            $reference = TBZ_Demo_Inventory::gateway_reference(
                $hold, TBZ_Razorpay_Test::reference( $show['id'], $hold ), 'start_gateway' === $action
            );
            $link = TBZ_Razorpay_Test::find( $reference );
            if ( ! $link && 'start_gateway' === $action ) {
                $link = TBZ_Razorpay_Test::create( $reference, $amount, $attempt['expiresAt'] );
            }
            if ( ! $link ) {
                return new WP_Error( 'tbz_gateway_missing', 'No Razorpay test link matches this seat hold.', array( 'status' => 404 ) );
            }
            TBZ_Razorpay_Test::validate_link( $link, $reference, $amount );
            $status = $link['status'] ?? '';
            if ( ! in_array( $status, array( 'created', 'paid', 'partially_paid', 'expired', 'cancelled' ), true ) ) {
                throw new RuntimeException( 'Razorpay returned an unknown test payment status.' );
            }
            $payment = array(
                'mode' => 'razorpay_test', 'amountMinor' => $amount, 'currency' => 'INR',
                'status' => $status, 'reference' => $reference,
            );
            if ( 'start_gateway' === $action && 'created' === $status ) {
                $payment['url'] = TBZ_Razorpay_Test::url( $link );
            }
            if ( 'check_gateway' === $action && 'paid' === $status ) {
                $payment['id'] = TBZ_Razorpay_Test::verified_payment( $link, $amount );
                if ( ! in_array( $attempt['state'], array( 'held', 'confirmed' ), true ) ) {
                    return self::late_test_payment( $reference );
                }
                $confirm = new WP_REST_Request( 'POST' );
                $confirm->set_header( 'X-TBZ-Hold', $hold );
                $confirm->set_param( 'action', 'confirm' );
                $snapshot = TBZ_Demo_Inventory::rehearse( $confirm, 0, $show, $pilot['allocation'], $payment['id'], $owner );
                if ( is_wp_error( $snapshot ) ) {
                    $error_status = (int) ( $snapshot->get_error_data()['status'] ?? 0 );
                    return in_array( $error_status, array( 404, 409 ), true ) ? self::late_test_payment( $reference ) : $snapshot;
                }
                $data = $snapshot->get_data();
                $payment['status'] = 'approved';
            }
            if ( ! $manage ) {
                unset( $payment['id'] );
            }
            $data['payment'] = $payment;
            $snapshot->set_data( $data );
            return $snapshot;
        } catch ( RuntimeException | mysqli_sql_exception $error ) {
            if ( $error instanceof mysqli_sql_exception ) {
                return new WP_Error( 'tbz_gateway_error', 'The test payment recovery record is temporarily unavailable.', array( 'status' => 503 ) );
            }
            return new WP_Error( 'tbz_gateway_error', $error->getMessage(), array( 'status' => 502 ) );
        }
    }

    private static function mobile_snapshot( $response, array $pilot, $uses_gateway ) {
        if ( is_wp_error( $response ) ) {
            return $response;
        }
        $allocation = array_fill_keys( $pilot['allocation'], true );
        $rows = array();
        foreach ( self::rows( $pilot['geometry'] ) as $row ) {
            $seats = array();
            foreach ( $row['positions'] as $seat ) {
                if ( isset( $allocation[ $seat['key'] ] ) ) {
                    $seats[] = array(
                        'key' => $seat['key'], 'label' => $seat['label'], 'kind' => $seat['kind'],
                        'column' => (int) $seat['number'], 'group' => (int) $seat['group'],
                    );
                }
            }
            if ( $seats ) {
                $rows[] = array(
                    'section' => $row['section'], 'label' => $row['label'],
                    'aisleBefore' => (bool) $row['aisle_before'], 'seats' => $seats,
                );
            }
        }
        $data = $response->get_data();
        $data['show'] = array(
            'venue' => $pilot['venue_name'],
            'screen' => $pilot['screen_name'],
            'film' => $pilot['film_title'],
            'startsAt' => str_replace( ' ', 'T', $pilot['starts_utc'] ) . 'Z',
            'priceMinor' => (int) $pilot['price_paise'],
            'currency' => 'INR',
            'paymentMode' => $uses_gateway ? 'razorpay_test' : 'simulation',
            'rows' => $rows,
        );
        $data['nextHoldKey'] = bin2hex( random_bytes( 32 ) );
        $response->set_data( $data );
        return $response;
    }

    public static function recover_gateway() {
        if ( ! TBZ_Razorpay_Test::configured() || ! current_user_can( TBZ_Layout_Library::CAPABILITY ) ) {
            wp_die( 'An administrator on staging with Razorpay Test Mode is required.', '', array( 'response' => 403 ) );
        }
        $id = isset( $_POST['show_id'] ) && is_string( $_POST['show_id'] ) ? absint( $_POST['show_id'] ) : 0;
        check_admin_referer( 'tbz_recover_gateway_' . $id );
        $reference = isset( $_POST['provider_reference'] ) && is_string( $_POST['provider_reference'] ) ? trim( wp_unslash( $_POST['provider_reference'] ) ) : '';
        $refund = 'refund' === ( $_POST['gateway_intent'] ?? '' );
        $notice = 'Choose a saved Razorpay test payment reference for this show.';
        if ( $refund && '1' !== ( $_POST['confirm_test_refund'] ?? '' ) ) {
            $notice = 'Confirm that you want a full Test Mode refund before submitting.';
        } elseif ( $id && preg_match( '/\Atbz-[a-f0-9]{32}\z/', $reference ) ) {
            try {
                $notice = self::reconcile_reference( $id, $reference, $refund );
            } catch ( RuntimeException | mysqli_sql_exception $error ) {
                $notice = $refund
                    ? 'The test refund status could not be confirmed. Retry this same reference or check Razorpay Test Mode.'
                    : 'The test payment could not be verified. Check Razorpay Test Mode and retry.';
            }
        }
        set_transient( 'tbz_rehearsal_notice_' . get_current_user_id(), $notice, MINUTE_IN_SECONDS );
        wp_safe_redirect( self::url( $id ) );
        exit;
    }

    private static function reconcile_reference( $id, $reference, $refund ) {
        $pilot = self::load( $id );
        $show = 'pilot-' . $id;
        $attempt = ! empty( $pilot['allocation'] ) ? TBZ_Demo_Inventory::gateway_attempt( $show, $reference ) : null;
        $seats = $attempt ? json_decode( $attempt['seats_json'], true ) : null;
        if ( ! is_array( $seats ) || ! $seats || array_diff( $seats, $pilot['allocation'] ) ) {
            return 'No saved test payment matches this rehearsal show.';
        }
        $link = TBZ_Razorpay_Test::find( $reference );
        if ( ! $link ) {
            return 'Razorpay has no test link for this reference. Check the provider before preparing another payment.';
        }
        $amount = (int) $pilot['price_paise'] * count( $seats );
        TBZ_Razorpay_Test::validate_link( $link, $reference, $amount );
        $payment = TBZ_Razorpay_Test::payment_for_link( $link, $amount );
        if ( ! $payment ) {
            return 'No full test capture is available for this reference. No ticket was issued.';
        }
        if ( 'captured' !== $payment['status'] ) {
            return 'refunded' === $payment['status']
                ? 'Razorpay reports a full test refund. No new ticket was issued.'
                : 'Razorpay reports a partial test refund. No new ticket was issued.';
        }
        if ( $refund ) {
            if ( ! TBZ_Demo_Inventory::allow_gateway_refund( $show, $reference, $payment['id'] ) ) {
                return 'This workflow refunds captured payments only after an unconfirmed hold ends.';
            }
            $result = TBZ_Razorpay_Test::refund_full( $payment['id'], $amount );
            return 'Razorpay test refund ' . $result['status'] . ' · ' . $result['id'] . '. No ticket was issued.';
        }
        $booking = TBZ_Demo_Inventory::recover_gateway_booking( $show, $reference, $payment['id'] );
        if ( is_wp_error( $booking ) ) {
            $status = (int) ( $booking->get_error_data()['status'] ?? 0 );
            return in_array( $status, array( 404, 409 ), true )
                ? self::late_test_payment( $reference )->get_error_message()
                : $booking->get_error_message();
        }
        return 'Test payment reconciled · ' . $booking;
    }

    private static function render_recovery( $id ) {
        if ( ! TBZ_Razorpay_Test::configured() ) {
            return;
        }
        try {
            $references = TBZ_Demo_Inventory::recent_gateway_references( 'pilot-' . $id );
        } catch ( RuntimeException | mysqli_sql_exception $error ) {
            echo '<p>Saved test payment references are temporarily unavailable.</p>';
            return;
        }
        if ( ! $references ) {
            return;
        }
        ?>
        <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
            <h3>Recover a test payment</h3>
            <p>Check a recent reference if the original checkout browser is unavailable.</p>
            <input type="hidden" name="action" value="tbz_recover_gateway">
            <input type="hidden" name="show_id" value="<?php echo (int) $id; ?>">
            <?php wp_nonce_field( 'tbz_recover_gateway_' . $id ); ?>
            <label for="tbz-provider-reference">Saved test payment reference</label>
            <select name="provider_reference" id="tbz-provider-reference">
                <?php foreach ( $references as $entry ) : ?>
                    <option value="<?php echo esc_attr( $entry['provider_ref'] ); ?>"><?php echo esc_html( $entry['provider_ref'] . ' · ' . substr( $entry['created_at'], 0, 19 ) . ' UTC' ); ?></option>
                <?php endforeach; ?>
            </select>
            <button class="button" type="submit" name="gateway_intent" value="reconcile">Reconcile test payment</button>
            <p><label><input type="checkbox" name="confirm_test_refund" value="1"> Confirm full Test Mode refund for an ended hold</label></p>
            <button class="button" type="submit" name="gateway_intent" value="refund">Request full test refund</button>
        </form>
        <?php
    }

    private static function late_test_payment( $reference ) {
        return new WP_Error( 'tbz_gateway_late',
            'Razorpay reports a captured test payment. The hold has ended and no ticket was issued. Review reference ' . $reference . ' in Test Mode.',
            array( 'status' => 409 )
        );
    }

    public static function verify_ticket( WP_REST_Request $request ) {
        return self::lookup_ticket( (int) $request->get_url_params()['id'], $request->get_param( 'reference' ) );
    }

    /** The caller must first authorize access to this pilot show. */
    public static function lookup_ticket( $id, $reference ) {
        if ( ! is_string( $reference ) || ! preg_match( '/\ATBZ-DEMO-[A-F0-9]{20}\z/', $reference ) ) {
            return new WP_Error( 'tbz_pilot_reference', 'Enter a complete TBZ rehearsal reference.', array( 'status' => 400 ) );
        }
        try {
            $pilot = self::load( $id );
            $ticket = ! empty( $pilot['allocation'] ) ? TBZ_Demo_Inventory::rehearsal_ticket( 'pilot-' . $id, $reference ) : null;
            $seats = $ticket['seats'] ?? null;
            if ( ! is_array( $seats ) || ! $seats || array_diff( $seats, $pilot['allocation'] ) ) {
                return new WP_Error( 'tbz_pilot_ticket_missing', 'No confirmed test ticket matches this rehearsal show.', array( 'status' => 404 ) );
            }
            $payment_status = 'unlinked';
            if ( null !== $ticket['payment_id'] ) {
                try {
                    $payment_status = TBZ_Razorpay_Test::capture_status( $ticket['payment_id'], (int) $pilot['price_paise'] * count( $seats ) );
                } catch ( RuntimeException $error ) {
                    return new WP_Error( 'tbz_pilot_payment_unavailable', 'The Razorpay test payment could not be verified. Try again when Test Mode is available.', array( 'status' => 503 ) );
                }
                if ( 'captured' !== $payment_status ) {
                    $message = 'refunded' === $payment_status
                        ? 'Razorpay reports a full test refund. Ticket verification failed.'
                        : 'Razorpay reports a partial test refund. Ticket verification failed.';
                    return new WP_Error( 'tbz_pilot_ticket_refunded', $message, array( 'status' => 409 ) );
                }
            }
            $labels = array();
            foreach ( self::rows( $pilot['geometry'] ) as $row ) {
                foreach ( $row['positions'] as $seat ) {
                    if ( in_array( $seat['key'], $seats, true ) ) {
                        $labels[] = $row['section'] . ' row ' . $row['label'] . ' seat ' . $seat['label'];
                    }
                }
            }
            $response = new WP_REST_Response( array(
                'reference' => $reference,
                'seats' => $labels,
                'operatorShow' => $pilot['operator_show'],
                'admission' => false,
                'paymentStatus' => $payment_status,
            ) );
            $response->header( 'Cache-Control', 'private, no-store' );
            return $response;
        } catch ( RuntimeException | mysqli_sql_exception $error ) {
            return new WP_Error( 'tbz_pilot_unavailable', 'The pilot rehearsal is temporarily unavailable.', array( 'status' => 503 ) );
        }
    }

    public static function allocated_show( $id, $full = false ) {
        $show = self::load( $id );
        if ( empty( $show['allocation'] ) ) {
            return null;
        }
        return $full ? $show : array_intersect_key( $show, array_flip( array( 'operator_show', 'venue_name', 'screen_name', 'film_title' ) ) );
    }

    public static function save_allocation() {
        if ( ! current_user_can( TBZ_Layout_Library::CAPABILITY ) ) {
            wp_die( 'An administrator account is required to set a test allocation.', '', array( 'response' => 403 ) );
        }
        $id = isset( $_POST['show_id'] ) && is_string( $_POST['show_id'] ) ? absint( $_POST['show_id'] ) : 0;
        check_admin_referer( 'tbz_pilot_allocate_' . $id );
        $message = 'Test allocation saved.';
        try {
            $pilot = self::load( $id );
            if ( ! $pilot ) {
                throw new InvalidArgumentException( 'Pilot show draft not found.' );
            }
            $seats = isset( $_POST['seats'] ) && is_array( $_POST['seats'] ) ? wp_unslash( $_POST['seats'] ) : array();
            $reference = isset( $_POST['operator_reference'] ) && is_string( $_POST['operator_reference'] )
                ? sanitize_text_field( wp_unslash( $_POST['operator_reference'] ) )
                : '';
            if ( '' === $reference || strlen( $reference ) > 240 || ! $seats ) {
                throw new InvalidArgumentException( 'Add the operator’s test allocation reference and select at least one test seat.' );
            }

            $known = array();
            foreach ( self::rows( $pilot['geometry'] ) as $row ) {
                foreach ( $row['positions'] as $seat ) {
                    if ( 'gap' !== $seat['kind'] ) {
                        $known[ $seat['key'] ] = true;
                    }
                }
            }
            foreach ( $seats as $seat ) {
                if ( ! is_string( $seat ) || ! isset( $known[ $seat ] ) ) {
                    throw new InvalidArgumentException( 'Only seats on the pinned chart can be added to this test allocation.' );
                }
            }
            $seats = array_values( array_unique( $seats ) );
            sort( $seats, SORT_STRING );
            self::insert_allocation( $id, $seats, $reference );
        } catch ( InvalidArgumentException $error ) {
            $message = $error->getMessage();
        } catch ( RuntimeException $error ) {
            $message = 'The allocation could not be saved. Try again.';
        }
        set_transient( 'tbz_rehearsal_notice_' . get_current_user_id(), $message, MINUTE_IN_SECONDS );
        wp_safe_redirect( self::url( $id ) );
        exit;
    }

    private static function insert_allocation( $id, array $seats, $reference ) {
        global $wpdb;
        $table = self::allocation_table();
        $json = wp_json_encode( $seats );
        $previous_errors = $wpdb->suppress_errors( true );
        try {
            $result = $wpdb->insert( $table, array(
                'show_id' => $id,
                'seats_json' => $json,
                'operator_reference' => $reference,
                'created_by' => get_current_user_id(),
                'created_at' => current_time( 'mysql', true ),
            ) );
        } finally {
            $wpdb->suppress_errors( $previous_errors );
        }

        if ( false === $result ) {
            $existing = self::allocation( $id, $table );
            if ( ! $existing ) {
                throw new RuntimeException( 'Allocation write failed.' );
            }
            if ( $existing['seats_json'] !== $json || $existing['operator_reference'] !== $reference ) {
                throw new InvalidArgumentException( 'This rehearsal already has an allocation. Use a new pilot show reference to rehearse a different allocation.' );
            }
        }
    }

    private static function allocation_table() {
        global $wpdb;
        $table = $wpdb->prefix . 'tbz_pilot_allocations';
        if ( '1' === get_option( 'tbz_pilot_allocation_schema' ) ) {
            return $table;
        }

        $created = $wpdb->query(
            "CREATE TABLE IF NOT EXISTS `{$table}` (
                show_id BIGINT UNSIGNED NOT NULL,
                seats_json LONGTEXT NOT NULL,
                operator_reference VARCHAR(240) NOT NULL,
                created_by BIGINT UNSIGNED NOT NULL,
                created_at DATETIME NOT NULL,
                PRIMARY KEY (show_id)
            ) ENGINE=InnoDB " . $wpdb->get_charset_collate()
        );
        if ( false === $created ) {
            throw new RuntimeException( 'Allocation storage could not be initialized.' );
        }
        update_option( 'tbz_pilot_allocation_schema', '1', false );
        return $table;
    }

    private static function allocation( $id, $table ) {
        global $wpdb;
        return $wpdb->get_row( $wpdb->prepare(
            "SELECT seats_json, operator_reference FROM `{$table}` WHERE show_id = %d",
            $id
        ), ARRAY_A );
    }

    private static function load( $id ) {
        global $wpdb;
        if ( '1' !== get_option( 'tbz_pilot_show_schema' ) ) {
            return null;
        }
        $shows = $wpdb->prefix . 'tbz_pilot_shows';
        $layouts = $wpdb->prefix . 'tbz_layout_versions';
        $pilot = $wpdb->get_row( $wpdb->prepare(
            "SELECT s.id, s.layout_id, s.film_title, s.starts_utc, s.price_paise, s.operator_show,
                    l.venue_name, l.screen_name, l.effective_on, l.orientation, l.geometry_json
             FROM `{$shows}` s JOIN `{$layouts}` l ON l.id = s.layout_id
             WHERE s.id = %d AND l.lane = 'operator' AND l.approved_at IS NOT NULL",
            $id
        ), ARRAY_A );
        if ( ! $pilot ) {
            return null;
        }

        $pilot['geometry'] = json_decode( $pilot['geometry_json'], true );
        if ( ! is_array( $pilot['geometry']['sections'] ?? null ) ) {
            throw new RuntimeException( 'The pinned seating chart could not be read.' );
        }
        $allocation = self::allocation( $id, self::allocation_table() );
        $pilot['allocation'] = $allocation ? json_decode( $allocation['seats_json'], true ) : array();
        $pilot['operator_reference'] = $allocation['operator_reference'] ?? '';
        return $pilot;
    }

    private static function rows( array $geometry ) {
        foreach ( $geometry['sections'] as $section ) {
            foreach ( $section['rows'] as $row ) {
                $row['section'] = $section['name'];
                foreach ( $row['positions'] as &$seat ) {
                    $seat['key'] = TBZ_Auditorium_Measurements::key( $section['order'], $row['order'], $seat['number'] );
                }
                unset( $seat );
                yield $row;
            }
        }
    }

    public static function render( $id ) {
        echo '<p><a href="' . esc_url( add_query_arg( 'page', TBZ_Layout_Library::PAGE, admin_url( 'tools.php' ) ) ) . '">All seating charts</a></p>';
        $pilot = self::load( $id );
        if ( ! $pilot ) {
            echo '<p>Pilot show draft not found.</p>';
            return;
        }
        $notice_key = 'tbz_rehearsal_notice_' . get_current_user_id();
        $notice = get_transient( $notice_key );
        if ( is_string( $notice ) ) {
            delete_transient( $notice_key );
            echo '<div class="notice notice-info"><p>' . esc_html( $notice ) . '</p></div>';
        }
        self::render_checkout( $id, $pilot, true );
        if ( $pilot['allocation'] ) {
            self::render_recovery( $id );
            TBZ_Pilot_Checkout::render_controls( $id );
            TBZ_Box_Office::render_controls( $id );
        }
    }

    public static function render_checkout( $id, array $pilot, $manage ) {
        $measurement = $pilot['geometry']['measurements'] ?? null;
        if ( $measurement ) {
            $measurement['seats'] = array_intersect_key( $measurement['seats'], array_fill_keys( $pilot['allocation'], true ) );
        }
        $start = ( new DateTimeImmutable( $pilot['starts_utc'], new DateTimeZone( 'UTC' ) ) )
            ->setTimezone( new DateTimeZone( 'Asia/Kolkata' ) );
        ?>
        <h2><?php echo $manage ? 'Checkout rehearsal' : 'Choose your seats'; ?></h2>
        <p><strong><?php echo esc_html( $pilot['venue_name'] . ' · ' . $pilot['screen_name'] . ' · ' . $pilot['film_title'] ); ?></strong></p>
        <p><?php echo esc_html( $start->format( 'Y-m-d H:i' ) . ' IST · Show ' . $pilot['operator_show'] . ' · ₹' . number_format( $pilot['price_paise'] / 100, 2 ) ); ?></p>
        <p><?php echo esc_html( 'Pinned layout effective ' . $pilot['effective_on'] . ' · ' . $pilot['orientation'] ); ?></p>
        <p>Private test checkout. Payments use Test Mode when configured. Tickets have no admission value.</p>
        <?php if ( ! $pilot['allocation'] ) : ?>
            <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="tbz-layout-form">
                <input type="hidden" name="action" value="tbz_pilot_allocation">
                <input type="hidden" name="show_id" value="<?php echo (int) $id; ?>">
                <?php wp_nonce_field( 'tbz_pilot_allocate_' . $id ); ?>
                <label>Operator test allocation reference <input name="operator_reference" required maxlength="240"><span>Choose seats cleared for this test by the operator. The allocation is fixed for this rehearsal.</span></label>
                <?php self::render_map( $pilot ); ?>
                <?php submit_button( 'Save test allocation' ); ?>
            </form>
        <?php else : ?>
            <section data-tbz-pilot data-availability="<?php echo esc_url( rest_url( 'tbz/v1/pilot-shows/' . $id . '/rehearsal' ) ); ?>"
                     data-payment-mode="<?php echo TBZ_Razorpay_Test::configured() ? 'razorpay_test' : 'simulation'; ?>"
                     <?php if ( $manage ) : ?>
                         data-verify-ticket="<?php echo esc_url( rest_url( 'tbz/v1/pilot-shows/' . $id . '/verify-ticket' ) ); ?>"
                     <?php else : ?>
                         data-checkout-account="<?php echo (int) get_current_user_id(); ?>"
                     <?php endif; ?>
                     data-nonce="<?php echo esc_attr( wp_create_nonce( 'wp_rest' ) ); ?>">
                <?php if ( $manage ) : ?>
                    <p><?php echo esc_html( 'Operator test allocation reference · ' . $pilot['operator_reference'] ); ?></p>
                <?php endif; ?>
                <?php self::render_map( $pilot, $manage ); ?>
                <p data-selection>Choose up to four allocated seats.</p>
                <?php if ( ! empty( $measurement['seats'] ) ) : ?>
                    <section data-measured-view data-measurement="<?php echo esc_attr( wp_json_encode( array_intersect_key( $measurement, array( 'screen' => true, 'seats' => true ) ) ) ); ?>" aria-label="Estimated screen view">
                        <h3>Estimated screen view</h3>
                        <p>Estimated from operator measurements.</p>
                        <canvas width="640" height="340" data-screen-view aria-hidden="true" hidden style="max-width:100%;height:auto"></canvas>
                        <p data-view-description role="status">Select an allocated seat to check its measured screen view.</p>
                    </section>
                <?php else : ?>
                    <p>Estimated screen views are available when the pinned layout includes measurements for allocated seats.</p>
                <?php endif; ?>
                <p data-feedback role="status"></p>
                <fieldset data-payment-controls hidden>
                    <legend>Simulated payment</legend>
                    <p data-test-amount></p>
                    <label>Test outcome
                        <select data-payment-outcome>
                            <option value="approved">Approved</option>
                            <option value="declined">Declined</option>
                            <option value="pending">Pending</option>
                        </select>
                    </label>
                </fieldset>
                <?php if ( TBZ_Razorpay_Test::configured() ) : ?>
                    <fieldset data-gateway-controls>
                        <legend>Razorpay Test Mode</legend>
                        <p data-gateway-amount></p>
                        <p><button class="button button-primary" type="button" data-start-gateway disabled>Prepare Razorpay test payment</button>
                        <a class="button" data-hosted-payment target="_blank" rel="noopener noreferrer" hidden>Open hosted Test Mode checkout</a>
                        <button class="button" type="button" data-check-gateway disabled>Verify Razorpay test payment</button></p>
                        <p data-gateway-feedback role="status"></p>
                    </fieldset>
                <?php endif; ?>
                <p><button class="button" type="button" data-refresh>Refresh availability</button>
                <button class="button button-primary" type="button" data-hold disabled>Hold test seats</button>
                <button class="button button-primary" type="button" data-confirm hidden>Confirm test booking</button>
                <button class="button" type="button" data-release hidden>Release hold</button></p>
                <?php if ( $manage ) : ?>
                    <form data-ticket-form>
                        <h3>Verify a rehearsal ticket</h3>
                        <p>Check a TBZ test reference against this rehearsal's confirmed seats.</p>
                        <label>Test booking reference <input data-ticket-reference required maxlength="29"></label>
                        <button class="button" type="submit">Verify test ticket</button>
                        <p data-ticket-status role="status"></p>
                    </form>
                <?php else : ?>
                    <section data-booking-receipt hidden aria-label="Test booking receipt">
                        <h3>Test booking receipt</h3>
                        <p>Booking reference <strong data-receipt-reference></strong></p>
                        <p data-receipt-seats></p>
                        <p>Give the reference to your box-office tester. This receipt has no admission value.</p>
                        <button class="button" type="button" data-new-booking>Start another test booking</button>
                    </section>
                <?php endif; ?>
            </section>
        <?php endif;
    }

    private static function render_map( array $pilot, $manage = true ) {
        $configuring = ! $pilot['allocation'];
        $allocated = array_fill_keys( $pilot['allocation'], true );
        $current_section = null;
        echo '<div class="tbz-layout-scroll" role="region" aria-label="Pilot seating chart" tabindex="0"><p class="tbz-layout-screen">SCREEN</p>';
        foreach ( self::rows( $pilot['geometry'] ) as $row ) {
            if ( $row['section'] !== $current_section ) {
                $current_section = $row['section'];
                echo '<h3>' . esc_html( $current_section ) . '</h3>';
            }
            $last = end( $row['positions'] );
            printf(
                '<div class="tbz-chart-row%s" style="--tbz-column-count:%d"><strong class="tbz-chart-row-label">%s</strong>',
                $row['aisle_before'] ? ' tbz-chart-row-aisle' : '',
                (int) $last['number'],
                esc_html( $row['label'] )
            );
            $previous_group = null;
            foreach ( $row['positions'] as $seat ) {
                $new_group = $previous_group && $previous_group !== $seat['group'];
                $previous_group = $seat['group'];
                $name = $row['section'] . ' row ' . $row['label'] . ' seat ' . $seat['label'];
                printf(
                    '<div class="tbz-chart-position tbz-chart-%s%s" style="grid-column:%d">',
                    esc_attr( $seat['kind'] ),
                    $new_group ? ' tbz-chart-group-start' : '',
                    (int) $seat['number'] + 1
                );
                if ( 'gap' !== $seat['kind'] ) {
                    if ( $configuring ) {
                        printf( '<label><input name="seats[]" type="checkbox" value="%s" aria-label="%s">%s</label>',
                            esc_attr( $seat['key'] ), esc_attr( $name ), esc_html( $seat['label'] ) );
                    } elseif ( isset( $allocated[ $seat['key'] ] ) ) {
                        printf( '<button type="button" class="button tbz-pilot-seat" data-seat="%s" aria-label="%s" aria-pressed="false" disabled>%s</button>',
                            esc_attr( $seat['key'] ), esc_attr( $name ), esc_html( $seat['label'] ) );
                    } else {
                        printf( '<span class="tbz-pilot-unallocated" aria-label="Outside the test allocation">%s</span>', $manage ? esc_html( $seat['label'] ) : '·' );
                    }
                }
                echo '</div>';
            }
            echo '</div>';
        }
        echo '</div>';
    }
}
