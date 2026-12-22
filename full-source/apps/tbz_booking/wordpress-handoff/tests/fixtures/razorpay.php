<?php
/** Disposable WordPress test fixture. Never install on a customer-facing site. */
if ( 'test-fixture-only' !== getenv( 'TBZ_RAZORPAY_TEST_KEY_SECRET' ) ) {
    return;
}

add_action( 'rest_api_init', static function () {
    register_rest_route( 'tbz-fixture/v1', '/razorpay', array(
        'methods' => 'POST',
        'permission_callback' => static function () { return current_user_can( 'manage_options' ); },
        'callback' => static function ( $request ) {
            update_option( 'tbz_fixture_payment_status', $request->get_param( 'status' ), false );
            return array(
                'created' => (int) get_option( 'tbz_fixture_created', 0 ),
                'refunds' => (int) get_option( 'tbz_fixture_refunds', 0 ),
                'refund_requests' => (int) get_option( 'tbz_fixture_refund_requests', 0 ),
            );
        },
    ) );
} );

add_filter( 'pre_http_request', static function ( $pre, $args, $url ) {
    $base = 'https://api.razorpay.com/v1/';
    if ( 0 !== strpos( $url, $base ) ) {
        return $pre;
    }
    $response = static function ( $body, $status = 200 ) {
        return array( 'headers' => array(), 'response' => array( 'code' => $status ), 'body' => wp_json_encode( $body ) );
    };
    if ( ( $args['headers']['Authorization'] ?? '' ) !== 'Basic ' . base64_encode( 'rzp_test_Fixture:test-fixture-only' ) ) {
        return $response( array(), 403 );
    }
    $path = substr( $url, strlen( $base ) );
    if ( 'POST' === $args['method'] && 'payment_links' === $path ) {
        $request = json_decode( $args['body'], true );
        if ( ! is_int( $request['amount'] ) || 36100 !== $request['amount'] || 'INR' !== $request['currency']
            || false !== $request['accept_partial'] || $request['expire_by'] < time() + 15 * MINUTE_IN_SECONDS || $request['notify'] !== array( 'sms' => false, 'email' => false ) ) {
            return $response( array(), 400 );
        }
        $reference = $request['reference_id'];
        if ( get_option( 'tbz_fixture_link_' . $reference ) ) {
            return $response( array(), 400 );
        }
        $count = (int) get_option( 'tbz_fixture_created', 0 ) + 1;
        update_option( 'tbz_fixture_created', $count, false );
        $link = array(
            'id' => 'plink_fixture' . $count, 'reference_id' => $reference, 'status' => 'created',
            'amount' => $request['amount'], 'currency' => 'INR', 'short_url' => 'https://rzp.io/test-fixture',
        );
        add_option( 'tbz_fixture_link_' . $reference, $link, '', false );
        if ( 'create_interrupted' === get_option( 'tbz_fixture_payment_status' ) ) {
            return $response( array(), 503 );
        }
        return $response( $link );
    }
    $status = get_option( 'tbz_fixture_payment_status', 'created' );
    if ( 'GET' === $args['method'] && 0 === strpos( $path, 'payment_links?reference_id=' ) ) {
        $reference = substr( $path, strlen( 'payment_links?reference_id=' ) );
        $link = get_option( 'tbz_fixture_link_' . $reference );
        if ( ! $link ) {
            return $response( array( 'payment_links' => array() ) );
        }
        if ( 'create_interrupted' === $status ) {
            return $response( array(), 503 );
        }
        if ( in_array( $status, array( 'paid', 'refunded', 'refund_interrupted', 'refund_processed' ), true ) ) {
            $link['status'] = 'paid';
            $link['amount_paid'] = $link['amount'];
            $link['payments'] = array( array(
                'payment_id' => 'pay_' . substr( $link['id'], strlen( 'plink_' ) ),
                'plink_id' => $link['id'], 'status' => 'captured', 'amount' => $link['amount'],
            ) );
        }
        return $response( array( 'payment_links' => array( $link ) ) );
    }
    if ( 'GET' === $args['method'] && preg_match( '/\Apayments\/(pay_fixture[0-9]+)\z/', $path, $match ) ) {
        if ( 'unavailable' === $status ) {
            return $response( array(), 503 );
        }
        $refunded = 'refunded' === $status || ( 'refund_processed' === $status && get_option( 'tbz_fixture_refund_' . $match[1] ) );
        return $response( array(
            'id' => $match[1], 'status' => $refunded ? 'refunded' : 'captured', 'currency' => 'INR',
            'amount' => 36100,
            'amount_refunded' => $refunded ? 36100 : ( 'partial_refund' === $status ? 1000 : 0 ),
        ) );
    }
    if ( 'POST' === $args['method'] && preg_match( '/\Apayments\/(pay_fixture[0-9]+)\/refund\z/', $path, $match ) ) {
        $id = $match[1];
        $receipt = 'tbz-ref-' . substr( hash( 'sha256', 'tbz-full-test-refund:' . $id ), 0, 32 );
        $expected = array( 'amount' => 36100, 'speed' => 'normal', 'receipt' => $receipt );
        if ( ( $args['headers']['X-Refund-Idempotency'] ?? '' ) !== $receipt || json_decode( $args['body'], true ) !== $expected ) {
            return $response( array(), 400 );
        }
        update_option( 'tbz_fixture_refund_requests', (int) get_option( 'tbz_fixture_refund_requests', 0 ) + 1, false );
        $option = 'tbz_fixture_refund_' . $id;
        $existing = get_option( $option );
        if ( $existing ) {
            return $response( $existing );
        }
        $refund = array(
            'id' => 'rfnd_' . substr( $id, strlen( 'pay_' ) ), 'entity' => 'refund', 'payment_id' => $id,
            'amount' => 36100, 'currency' => 'INR', 'receipt' => $receipt, 'status' => 'pending',
        );
        add_option( $option, $refund, '', false );
        update_option( 'tbz_fixture_refunds', (int) get_option( 'tbz_fixture_refunds', 0 ) + 1, false );
        return 'refund_interrupted' === $status ? $response( array(), 503 ) : $response( $refund );
    }
    return $response( array(), 400 );
}, 10, 3 );
