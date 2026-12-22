<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

final class TBZ_Razorpay_Test {
    private const BASE_URL = 'https://api.razorpay.com/v1/';

    public static function configured() {
        $key = getenv( 'TBZ_RAZORPAY_TEST_KEY_ID' );
        $secret = getenv( 'TBZ_RAZORPAY_TEST_KEY_SECRET' );
        return 'staging' === wp_get_environment_type()
            && is_string( $key ) && 1 === preg_match( '/\Arzp_test_[A-Za-z0-9]+\z/', $key )
            && is_string( $secret ) && '' !== trim( $secret );
    }

    public static function reference( $show, $hold ) {
        return 'tbz-' . substr( hash_hmac( 'sha256', $show . ':' . $hold, wp_salt( 'auth' ) ), 0, 32 );
    }

    /** Look up the stable reference first, including after an interrupted create request. */
    public static function find( $reference ) {
        $result = self::request( 'GET', 'payment_links?reference_id=' . rawurlencode( $reference ) );
        if ( ! isset( $result['payment_links'] ) || ! is_array( $result['payment_links'] ) ) {
            throw new RuntimeException( 'Razorpay did not return a test payment link list.' );
        }
        $links = array_filter( $result['payment_links'], static function ( $link ) use ( $reference ) {
            return ( $link['reference_id'] ?? null ) === $reference;
        } );
        if ( count( $links ) > 1 ) {
            throw new RuntimeException( 'Razorpay returned more than one link for this test hold.' );
        }
        return $links ? reset( $links ) : null;
    }

    public static function create( $reference, $amount, $expires ) {
        try {
            return self::request( 'POST', 'payment_links', array(
                'amount' => $amount,
                'currency' => 'INR',
                'accept_partial' => false,
                'reference_id' => $reference,
                'description' => 'TBZ cinema rehearsal · Test Mode',
                // Provider links need at least 15 minutes. The inventory hold still expires independently.
                'expire_by' => max( $expires, time() + 16 * MINUTE_IN_SECONDS ),
                'notify' => array( 'sms' => false, 'email' => false ),
                'reminder_enable' => false,
            ) );
        } catch ( RuntimeException $error ) {
            $recovered = self::find( $reference );
            if ( $recovered ) {
                return $recovered;
            }
            throw $error;
        }
    }

    public static function validate_link( array $link, $reference, $amount ) {
        if ( ( $link['reference_id'] ?? null ) !== $reference || ( $link['currency'] ?? null ) !== 'INR'
            || ( $link['amount'] ?? null ) !== $amount
            || ! is_string( $link['id'] ?? null ) || ! preg_match( '/\Aplink_[A-Za-z0-9]+\z/', $link['id'] ) ) {
            throw new RuntimeException( 'The Razorpay test link does not match the held seats and amount.' );
        }
    }

    public static function url( array $link ) {
        $url = $link['short_url'] ?? '';
        $parts = is_string( $url ) ? wp_parse_url( $url ) : null;
        if ( ( $parts['scheme'] ?? null ) !== 'https'
            || ! in_array( $parts['host'] ?? null, array( 'rzp.io', 'razorpay.com' ), true )
            || isset( $parts['user'] ) || isset( $parts['pass'] ) || isset( $parts['port'] ) ) {
            throw new RuntimeException( 'Razorpay did not return a trusted hosted payment link.' );
        }
        return $url;
    }

    public static function verified_payment( array $link, $amount ) {
        $payment = self::payment_for_link( $link, $amount );
        if ( $payment && 'captured' !== $payment['status'] ) {
            throw new RuntimeException( 'Review the capture or refund status in Razorpay Test Mode.' );
        }
        return $payment['id'] ?? null;
    }

    public static function payment_for_link( array $link, $amount ) {
        if ( ( $link['status'] ?? null ) !== 'paid' ) {
            return null;
        }
        $payments = $link['payments'] ?? null;
        if ( ( $link['amount_paid'] ?? null ) !== $amount || ! is_array( $payments ) || count( $payments ) !== 1 ) {
            throw new RuntimeException( 'Review the captured test amount in Razorpay.' );
        }
        $captured = reset( $payments );
        $id = $captured['payment_id'] ?? null;
        if ( ( $captured['plink_id'] ?? null ) !== $link['id'] || ( $captured['status'] ?? null ) !== 'captured'
            || ( $captured['amount'] ?? null ) !== $amount ) {
            throw new RuntimeException( 'The captured test payment does not match this link.' );
        }
        return array( 'id' => $id, 'status' => self::capture_status( $id, $amount ) );
    }

    public static function capture_status( $id, $amount ) {
        if ( ! is_string( $id ) || ! preg_match( '/\Apay_[A-Za-z0-9]{1,60}\z/', $id ) ) {
            throw new RuntimeException( 'The test payment reference is invalid.' );
        }
        $payment = self::request( 'GET', 'payments/' . $id );
        $status = $payment['status'] ?? null;
        $refunded = $payment['amount_refunded'] ?? null;
        if ( ( $payment['id'] ?? null ) !== $id || ( $payment['currency'] ?? null ) !== 'INR'
            || ( $payment['amount'] ?? null ) !== $amount || ! is_int( $refunded ) || $refunded < 0 || $refunded > $amount
            || ! in_array( $status, array( 'captured', 'refunded' ), true ) || ( 'refunded' === $status && $refunded !== $amount ) ) {
            throw new RuntimeException( 'Review the capture or refund status in Razorpay Test Mode.' );
        }
        if ( 0 === $refunded ) {
            return 'captured';
        }
        return $amount === $refunded ? 'refunded' : 'partially_refunded';
    }

    public static function refund_full( $id, $amount ) {
        if ( ! is_string( $id ) || ! preg_match( '/\Apay_[A-Za-z0-9]{1,60}\z/', $id ) || ! is_int( $amount ) || $amount < 100 ) {
            throw new RuntimeException( 'The test payment is ineligible for this refund.' );
        }
        $receipt = 'tbz-ref-' . substr( hash( 'sha256', 'tbz-full-test-refund:' . $id ), 0, 32 );
        $refund = self::request( 'POST', 'payments/' . $id . '/refund', array(
            'amount' => $amount,
            'speed' => 'normal',
            'receipt' => $receipt,
        ), $receipt );
        if ( ! is_string( $refund['id'] ?? null ) || ! preg_match( '/\Arfnd_[A-Za-z0-9]{1,60}\z/', $refund['id'] )
            || ( $refund['entity'] ?? null ) !== 'refund' || ( $refund['payment_id'] ?? null ) !== $id
            || ( $refund['receipt'] ?? null ) !== $receipt || ( $refund['amount'] ?? null ) !== $amount || ( $refund['currency'] ?? null ) !== 'INR'
            || ! in_array( $refund['status'] ?? null, array( 'pending', 'processed', 'failed' ), true ) ) {
            throw new RuntimeException( 'Razorpay did not return a matching test refund.' );
        }
        return array( 'id' => $refund['id'], 'status' => $refund['status'] );
    }

    private static function request( $method, $path, $body = null, $idempotency_key = null ) {
        if ( ! self::configured() ) {
            throw new RuntimeException( 'Razorpay Test Mode is unavailable.' );
        }
        $args = array(
            'method' => $method,
            'timeout' => 10,
            'redirection' => 0,
            'headers' => array(
                'Authorization' => 'Basic ' . base64_encode( getenv( 'TBZ_RAZORPAY_TEST_KEY_ID' ) . ':' . getenv( 'TBZ_RAZORPAY_TEST_KEY_SECRET' ) ),
                'Accept' => 'application/json',
            ),
        );
        if ( null !== $body ) {
            $args['headers']['Content-Type'] = 'application/json';
            $args['body'] = wp_json_encode( $body );
        }
        if ( null !== $idempotency_key ) {
            $args['headers']['X-Refund-Idempotency'] = $idempotency_key;
        }
        $response = wp_safe_remote_request( self::BASE_URL . $path, $args );
        $status = (int) wp_remote_retrieve_response_code( $response );
        if ( is_wp_error( $response ) || $status < 200 || $status >= 300 ) {
            throw new RuntimeException( 'Razorpay could not complete the test request. Check Test Mode and retry.' );
        }
        $data = json_decode( wp_remote_retrieve_body( $response ), true );
        if ( ! is_array( $data ) ) {
            throw new RuntimeException( 'Razorpay returned an unreadable test response.' );
        }
        return $data;
    }
}
