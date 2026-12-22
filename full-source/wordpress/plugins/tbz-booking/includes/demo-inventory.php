<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

/** Test inventory for authenticated WordPress draft reviewers. */
final class TBZ_Demo_Inventory {
    private const SCHEMA = '3';

    private $db;
    private $seats_table;
    private $holds_table;
    private $payments_table;
    private $gateway_table;
    private $transaction;

    public function __construct( $wpdb ) {
        $this->db = $wpdb;
        $this->seats_table = $wpdb->prefix . 'tbz_demo_seats';
        $this->holds_table = $wpdb->prefix . 'tbz_demo_holds';
        $this->payments_table = $wpdb->prefix . 'tbz_pilot_test_payments';
        $this->gateway_table = $wpdb->prefix . 'tbz_pilot_test_links';
    }

    public static function configuration() {
        static $config = null;
        if ( null === $config ) {
            $config = json_decode( file_get_contents( __DIR__ . '/../assets/demo-shows.json' ), true, 512, JSON_THROW_ON_ERROR );
        }
        return $config;
    }

    public static function register_routes() {
        register_rest_route(
            'tbz/v1',
            '/drafts/(?P<page_id>[1-9][0-9]*)/shows/(?P<show>[a-z0-9-]+)',
            array(
                array(
                    'methods' => WP_REST_Server::READABLE,
                    'callback' => array( self::class, 'request' ),
                    'permission_callback' => array( self::class, 'permission' ),
                ),
                array(
                    'methods' => WP_REST_Server::CREATABLE,
                    'callback' => array( self::class, 'request' ),
                    'permission_callback' => array( self::class, 'permission' ),
                ),
            )
        );
    }

    public static function allowed_page( $post, $editor = null ) {
        return $post instanceof WP_Post
            && 'page' === $post->post_type
            && in_array( $post->post_status, array( 'draft', 'private' ), true )
            && has_shortcode( $post->post_content, 'tbz_booking' )
            && ( null === $editor ? current_user_can( 'edit_post', $post->ID ) : user_can( $editor, 'edit_post', $post->ID ) );
    }

    public static function permission( WP_REST_Request $request ) {
        if ( self::allowed_page( get_post( (int) $request['page_id'] ) ) ) {
            return true;
        }
        return new WP_Error(
            'tbz_draft_access',
            'Sign in as an editor of this TBZ draft.',
            array( 'status' => rest_authorization_required_code() )
        );
    }

    public static function can_reset() {
        return 'staging' === wp_get_environment_type() && current_user_can( 'manage_options' );
    }

    public static function request( WP_REST_Request $request, $owner = null ) {
        $config = self::configuration();
        $show = null;
        foreach ( $config['shows'] as $configured_show ) {
            if ( $configured_show['id'] === $request['show'] ) {
                $show = $configured_show;
                break;
            }
        }

        if ( null === $show ) {
            return self::error( 'unknown_show', 'Demo show unavailable.', 404 );
        }

        if ( 'POST' === $request->get_method() && 'reset' === $request->get_param( 'action' ) ) {
            if ( ! self::can_reset() ) {
                return self::error( 'reset_forbidden', 'Only staging administrators can reset demo seats.', 403 );
            }

            global $wpdb;
            try {
                $service = new self( $wpdb );
                $service->ensure_tables();
                $page = (int) $request['page_id'];
                $service->mutate( $page, $show, null, null, 'reset', array(), 0 );
                $response = new WP_REST_Response( $service->snapshot( $page, $show, get_current_user_id(), null ) );
                $response->header( 'Cache-Control', 'private, no-store' );
                return $response;
            } catch ( RuntimeException | mysqli_sql_exception $error ) {
                return self::error( 'inventory_error', 'Demo seats could not be reset. Try again.', 503 );
            }
        }

        $layout = $config['layouts'][ $show['layout'] ];
        $positions = array();
        foreach ( $layout['rows'] as $row ) {
            foreach ( $layout['groups'] as $group ) {
                foreach ( $group as $position ) {
                    $positions[] = $row . $position;
                }
            }
        }

        return self::rehearse( $request, (int) $request['page_id'], $show, $positions, null, $owner );
    }

    /** Called only by an authorized, test-only REST route. */
    public static function rehearse( WP_REST_Request $request, $page, array $show, array $positions, $payment_id = null, $owner = null ) {
        global $wpdb;

        $owner = $owner ?? get_current_user_id();
        $token = $request->get_header( 'x-tbz-hold' ) ?? '';
        $write = 'POST' === $request->get_method();
        if ( ( $write || '' !== $token ) && ! preg_match( '/\A[a-f0-9]{64}\z/', $token ) ) {
            return self::error( 'invalid_token', 'The hold key is invalid.', 400 );
        }

        $hold_hash = '' === $token ? null : hash( 'sha256', $token );
        $action = $write ? $request->get_param( 'action' ) : 'status';
        if ( ! in_array( $action, array( 'status', 'hold', 'confirm', 'release' ), true ) || ( $write && 'status' === $action ) ) {
            return self::error( 'invalid_action', 'Choose hold, confirm or release.', 400 );
        }
        if ( null !== $payment_id && ( 0 !== $page || 'confirm' !== $action || ! preg_match( '/\Apay_[A-Za-z0-9]{1,60}\z/', $payment_id ) ) ) {
            return self::error( 'invalid_payment', 'The verified test payment could not be recorded.', 409 );
        }

        $selected = array();
        if ( 'hold' === $action ) {
            $selected = $request->get_param( 'seats' );
            if ( ! is_array( $selected ) || count( $selected ) < 1 || count( $selected ) > 4 ) {
                return self::error( 'bad_seats', 'Choose one to four seats in this show.', 400 );
            }
            foreach ( $selected as $seat ) {
                if ( ! is_string( $seat ) || ! in_array( $seat, $positions, true ) || in_array( $seat, $show['blocked'], true ) ) {
                    return self::error( 'bad_seats', 'One or more seats are unavailable for this show.', 400 );
                }
            }
            if ( count( array_unique( $selected ) ) !== count( $selected ) ) {
                return self::error( 'duplicate_seats', 'Each seat can be selected once.', 400 );
            }
            sort( $selected, SORT_STRING );
        }

        try {
            $service = new self( $wpdb );
            $service->ensure_tables();
            if ( $write ) {
                $service->seed( $page, $show, $positions );
                $operation = $service->mutate( $page, $show, $owner, $hold_hash, $action, $selected, self::configuration()['holdSeconds'], $payment_id );
                if ( is_wp_error( $operation ) ) {
                    return $operation;
                }
            }

            $response = new WP_REST_Response( $service->snapshot( $page, $show, $owner, $hold_hash ) );
            $response->header( 'Cache-Control', 'private, no-store' );
            return $response;
        } catch ( RuntimeException | mysqli_sql_exception $error ) {
            return self::error( 'inventory_error', 'The demo inventory is temporarily unavailable. Try again.', 503 );
        }
    }

    /** Look up a confirmed reference within an authorized pilot rehearsal. */
    public static function rehearsal_ticket( $show, $reference ) {
        global $wpdb;
        $service = new self( $wpdb );
        $service->ensure_tables();
        $rows = $service->rows( $wpdb->prepare(
            "SELECT attempt.seats_json, payment.payment_id FROM `{$service->holds_table}` AS attempt
             LEFT JOIN `{$service->payments_table}` AS payment ON payment.token_hash = attempt.token_hash
             WHERE attempt.page_id = 0 AND attempt.show_id = %s AND attempt.state = 'confirmed' AND attempt.booking_ref = %s LIMIT 1",
            $show, $reference
        ) );
        return $rows ? array( 'seats' => json_decode( $rows[0]['seats_json'], true ), 'payment_id' => $rows[0]['payment_id'] ) : null;
    }

    /** Resolve the provider reference for an already authorized pilot hold. */
    public static function gateway_reference( $token, $reference, $prepare ) {
        global $wpdb;
        $service = new self( $wpdb );
        $service->ensure_tables();
        $hash = hash( 'sha256', $token );
        if ( $prepare ) {
            $service->write( $wpdb->prepare(
                "INSERT INTO `{$service->gateway_table}` (token_hash, provider_ref, created_at)
                 VALUES (%s, %s, UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE token_hash = token_hash",
                $hash, $reference
            ) );
        }
        $rows = $service->rows( $wpdb->prepare(
            "SELECT provider_ref FROM `{$service->gateway_table}` WHERE token_hash = %s", $hash
        ) );
        if ( $prepare && ! $rows ) {
            throw new RuntimeException( 'The payment reference could not be saved.' );
        }
        return $rows[0]['provider_ref'] ?? $reference;
    }

    public static function recent_gateway_references( $show ) {
        global $wpdb;
        if ( self::SCHEMA !== get_option( 'tbz_demo_schema' ) ) {
            return array();
        }
        $service = new self( $wpdb );
        return $service->rows( $wpdb->prepare(
            "SELECT intent.provider_ref, intent.created_at FROM `{$service->gateway_table}` AS intent
             JOIN `{$service->holds_table}` AS attempt ON attempt.token_hash = intent.token_hash
             WHERE attempt.page_id = 0 AND attempt.show_id = %s
             ORDER BY intent.created_at DESC, intent.provider_ref LIMIT 10",
            $show
        ) );
    }

    /** Only call from a staging administrator's payment recovery. */
    public static function gateway_attempt( $show, $reference ) {
        global $wpdb;
        $service = new self( $wpdb );
        $service->ensure_tables();
        $matches = $service->rows( $wpdb->prepare(
            "SELECT attempt.token_hash, attempt.owner_id, attempt.seats_json FROM `{$service->gateway_table}` AS intent
             JOIN `{$service->holds_table}` AS attempt ON attempt.token_hash = intent.token_hash
             WHERE attempt.page_id = 0 AND attempt.show_id = %s AND intent.provider_ref = %s LIMIT 1",
            $show, $reference
        ) );
        return $matches[0] ?? null;
    }

    public static function recover_gateway_booking( $show, $reference, $payment_id ) {
        if ( ! TBZ_Razorpay_Test::configured() || ! current_user_can( 'manage_options' )
            || ! is_string( $payment_id ) || ! preg_match( '/\Apay_[A-Za-z0-9]{1,60}\z/', $payment_id ) ) {
            return self::error( 'invalid_payment', 'The test payment recovery is unavailable.', 403 );
        }
        $attempt = self::gateway_attempt( $show, $reference );
        if ( ! $attempt ) {
            return self::error( 'hold_missing', 'This test payment is unavailable for the show.', 404 );
        }
        global $wpdb;
        $service = new self( $wpdb );
        $hash = $attempt['token_hash'];
        $result = $service->mutate( 0, array( 'id' => $show ), (int) $attempt['owner_id'], $hash, 'confirm', array(), 0, $payment_id );
        if ( is_wp_error( $result ) ) {
            return $result;
        }
        $booking = $service->attempt( $hash, false )['booking_ref'] ?? null;
        if ( ! $booking ) {
            throw new RuntimeException( 'The test booking reference could not be read.' );
        }
        return $booking;
    }

    public static function allow_gateway_refund( $show, $reference, $payment_id ) {
        if ( ! TBZ_Razorpay_Test::configured() || ! current_user_can( 'manage_options' ) ) {
            return false;
        }
        global $wpdb;
        $service = new self( $wpdb );
        $service->ensure_tables();
        // Lock the same attempt row as confirmation. A completed booking cannot become refundable.
        $service->write( $wpdb->prepare(
            "UPDATE `{$service->holds_table}` AS attempt
             JOIN `{$service->gateway_table}` AS intent ON intent.token_hash = attempt.token_hash
             SET attempt.state = 'released'
             WHERE attempt.page_id = 0 AND attempt.show_id = %s AND intent.provider_ref = %s
             AND attempt.state = 'held' AND attempt.expires_at <= UNIX_TIMESTAMP()",
            $show, $reference
        ) );
        $rows = $service->rows( $wpdb->prepare(
            "SELECT attempt.token_hash FROM `{$service->holds_table}` AS attempt
             JOIN `{$service->gateway_table}` AS intent ON intent.token_hash = attempt.token_hash
             WHERE attempt.page_id = 0 AND attempt.show_id = %s AND intent.provider_ref = %s
             AND attempt.state = 'released' AND attempt.booking_ref IS NULL
             AND NOT EXISTS (SELECT 1 FROM `{$service->payments_table}` WHERE payment_id = %s)",
            $show, $reference, $payment_id
        ) );
        return ! empty( $rows );
    }

    private function ensure_tables() {
        if ( self::SCHEMA === get_option( 'tbz_demo_schema' ) ) {
            return;
        }

        $collation = $this->db->get_charset_collate();
        $this->write(
            "CREATE TABLE IF NOT EXISTS `{$this->seats_table}` (
                page_id BIGINT UNSIGNED NOT NULL,
                show_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                seat VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                blocked TINYINT UNSIGNED NOT NULL DEFAULT 0,
                hold_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
                hold_until BIGINT UNSIGNED NOT NULL DEFAULT 0,
                booking_ref VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
                PRIMARY KEY (page_id, show_id, seat)
            ) ENGINE=InnoDB {$collation}"
        );
        $this->write(
            "CREATE TABLE IF NOT EXISTS `{$this->holds_table}` (
                token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                page_id BIGINT UNSIGNED NOT NULL,
                show_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                owner_id BIGINT UNSIGNED NOT NULL,
                seats_json TEXT NOT NULL,
                expires_at BIGINT UNSIGNED NOT NULL,
                state VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                booking_ref VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
                PRIMARY KEY (token_hash),
                KEY state_expiry (state, expires_at)
            ) ENGINE=InnoDB {$collation}"
        );

        $this->write(
            "CREATE TABLE IF NOT EXISTS `{$this->payments_table}` (
                token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                payment_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                PRIMARY KEY (token_hash),
                UNIQUE KEY payment_id (payment_id)
            ) ENGINE=InnoDB {$collation}"
        );

        $this->write(
            "CREATE TABLE IF NOT EXISTS `{$this->gateway_table}` (
                token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                provider_ref CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                created_at DATETIME(6) NOT NULL,
                PRIMARY KEY (token_hash),
                UNIQUE KEY provider_ref (provider_ref)
            ) ENGINE=InnoDB {$collation}"
        );

        foreach ( array( $this->seats_table, $this->holds_table, $this->payments_table, $this->gateway_table ) as $table ) {
            $engine = $this->db->get_var( $this->db->prepare(
                'SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = %s',
                $table
            ) );
            if ( 'InnoDB' !== $engine ) {
                throw new RuntimeException( 'Demo requires InnoDB.' );
            }
        }

        update_option( 'tbz_demo_schema', self::SCHEMA, false );
    }

    private function seed( $page, array $show, array $positions ) {
        $count = $this->db->get_var( $this->db->prepare(
            "SELECT COUNT(*) FROM `{$this->seats_table}` WHERE page_id = %d AND show_id = %s",
            $page,
            $show['id']
        ) );
        if ( count( $positions ) === (int) $count ) {
            return;
        }

        sort( $positions, SORT_STRING );
        $values = array();
        $args = array();
        foreach ( $positions as $seat ) {
            $values[] = '(%d, %s, %s, %d)';
            array_push( $args, $page, $show['id'], $seat, in_array( $seat, $show['blocked'], true ) ? 1 : 0 );
        }

        $placeholders = implode( ', ', $values );
        $this->write( $this->db->prepare(
            "INSERT IGNORE INTO `{$this->seats_table}` (page_id, show_id, seat, blocked) VALUES {$placeholders}",
            $args
        ) );
    }

    private function mutate( $page, array $show, $owner, $hash, $action, array $selected, $duration, $payment_id = null ) {
        $this->write( 'START TRANSACTION' );
        $connection = $this->db->dbh;
        if ( ! $connection instanceof mysqli ) {
            $this->db->query( 'ROLLBACK' );
            throw new RuntimeException( 'A MySQL transaction connection is required.' );
        }
        // Keep every transaction statement on the same connection, including on a connection failure.
        $this->transaction = $connection;
        try {
            $result = $this->change( $page, $show, $owner, $hash, $action, $selected, $duration );
            if ( is_wp_error( $result ) ) {
                $this->write( 'ROLLBACK' );
            } else {
                if ( null !== $payment_id ) {
                    $this->record_payment( $hash, $payment_id );
                }
                $this->write( 'COMMIT' );
            }
            return $result;
        } catch ( Throwable $error ) {
            try {
                $connection->rollback();
            } catch ( mysqli_sql_exception $rollback_error ) {
                // A lost connection also discards its uncommitted transaction.
            }
            throw $error;
        } finally {
            $this->transaction = null;
        }
    }

    /** The attempt row is locked by change() until this transaction commits. */
    private function record_payment( $hash, $payment_id ) {
        $rows = $this->rows( $this->db->prepare(
            "SELECT payment_id FROM `{$this->payments_table}` WHERE token_hash = %s",
            $hash
        ) );
        if ( $rows ) {
            if ( $payment_id !== $rows[0]['payment_id'] ) {
                throw new RuntimeException( 'The recorded test payment cannot be replaced.' );
            }
            return;
        }
        $this->write( $this->db->prepare(
            "INSERT INTO `{$this->payments_table}` (token_hash, payment_id) VALUES (%s, %s)",
            $hash, $payment_id
        ) );
    }

    private function change( $page, array $show, $owner, $hash, $action, array $selected, $duration ) {
        if ( 'reset' === $action ) {
            $this->write( $this->db->prepare(
                "UPDATE `{$this->holds_table}` SET state = 'reset'
                 WHERE page_id = %d AND show_id = %s AND state = 'confirmed'",
                $page, $show['id']
            ) );
            // Clear only bookings whose matching attempt was reset. A new confirmation
            // racing this operation and an active hold must keep their inventory.
            $this->write( $this->db->prepare(
                "UPDATE `{$this->seats_table}` AS seat
                 INNER JOIN `{$this->holds_table}` AS attempt
                 ON attempt.page_id = seat.page_id AND attempt.show_id = seat.show_id
                 AND attempt.booking_ref = seat.booking_ref AND attempt.state = 'reset'
                 SET seat.booking_ref = NULL
                 WHERE seat.page_id = %d AND seat.show_id = %s",
                $page, $show['id']
            ) );
            return true;
        }

        // Acquire the attempt row before acquiring seat rows. Retries use the same attempt key.
        if ( 'hold' === $action ) {
            $this->write( $this->db->prepare(
                "INSERT INTO `{$this->holds_table}` (token_hash, page_id, show_id, owner_id, seats_json, expires_at, state)
                VALUES (%s, %d, %s, %d, %s, 0, 'new') ON DUPLICATE KEY UPDATE token_hash = token_hash",
                $hash, $page, $show['id'], $owner, wp_json_encode( $selected )
            ) );
        }

        $attempt = $this->attempt( $hash, true );
        if ( ! $attempt || ! $this->owns_attempt( $attempt, $page, $show['id'], $owner ) ) {
            return self::error( 'hold_missing', 'This hold is unavailable.', 404 );
        }

        $seats = json_decode( $attempt['seats_json'], true );
        $state = $attempt['state'];
        if ( 'hold' === $action && $selected !== $seats ) {
            return self::error( 'hold_mismatch', 'This hold key already belongs to a different selection.', 409 );
        }
        if ( 'confirmed' === $state ) {
            if ( 'release' === $action ) {
                return self::error( 'already_booked', 'These demo seats have been booked.', 409 );
            }
            return true;
        }
        if ( 'reset' === $state ) {
            return self::error( 'booking_reset', 'This demo booking was reset. Choose your seats again.', 409 );
        }
        if ( 'released' === $state ) {
            return 'release' === $action ? true : self::error( 'hold_released', 'This hold was released.', 409 );
        }
        if ( 'hold' === $action && 'held' === $state ) {
            return (int) $attempt['expires_at'] > $this->now()
                ? true
                : self::error( 'hold_expired', 'The seat hold expired. Start a new hold.', 409 );
        }
        if ( 'new' !== $state && 'held' !== $state ) {
            throw new RuntimeException( 'Unexpected hold state.' );
        }

        $key_list = implode( ', ', array_fill( 0, count( $seats ), '%s' ) );
        $args = array_merge( array( $page, $show['id'] ), $seats );
        $locked = $this->rows( $this->db->prepare(
            "SELECT seat, blocked, hold_hash, hold_until, booking_ref
             FROM `{$this->seats_table}` WHERE page_id = %d AND show_id = %s AND seat IN ({$key_list})
             ORDER BY seat FOR UPDATE",
            $args
        ) );
        $now = $this->now();

        if ( count( $seats ) !== count( $locked ) ) {
            throw new RuntimeException( 'Missing inventory rows.' );
        }

        if ( 'release' === $action ) {
            $this->write( $this->db->prepare(
                "UPDATE `{$this->seats_table}` SET hold_hash = NULL, hold_until = 0
                 WHERE page_id = %d AND show_id = %s AND seat IN ({$key_list}) AND hold_hash = %s",
                array_merge( $args, array( $hash ) )
            ) );
            $this->set_attempt( $hash, 'released', (int) $attempt['expires_at'] );
            return true;
        }

        if ( 'hold' === $action ) {
            foreach ( $locked as $seat ) {
                if ( (int) $seat['blocked'] || $seat['booking_ref'] || (int) $seat['hold_until'] > $now ) {
                    return self::error( 'seat_unavailable', 'Another checkout has taken one or more of those seats.', 409 );
                }
            }

            $expiry = $now + $duration;
            $this->write( $this->db->prepare(
                "UPDATE `{$this->seats_table}` SET hold_hash = %s, hold_until = %d
                 WHERE page_id = %d AND show_id = %s AND seat IN ({$key_list})",
                array_merge( array( $hash, $expiry ), $args )
            ) );
            $this->set_attempt( $hash, 'held', $expiry );
            return true;
        }

        if ( 'held' !== $state || (int) $attempt['expires_at'] <= $now ) {
            return self::error( 'hold_expired', 'The seat hold expired. Start a new hold.', 409 );
        }
        foreach ( $locked as $seat ) {
            if ( $hash !== $seat['hold_hash'] || (int) $seat['hold_until'] <= $now || $seat['booking_ref'] || (int) $seat['blocked'] ) {
                return self::error( 'seat_unavailable', 'These seats are no longer held by this checkout.', 409 );
            }
        }

        $reference = 'TBZ-DEMO-' . strtoupper( substr( $hash, 0, 20 ) );
        $this->write( $this->db->prepare(
            "UPDATE `{$this->seats_table}` SET booking_ref = %s, hold_hash = NULL, hold_until = 0
             WHERE page_id = %d AND show_id = %s AND seat IN ({$key_list})",
            array_merge( array( $reference ), $args )
        ) );
        $this->set_attempt( $hash, 'confirmed', (int) $attempt['expires_at'], $reference );
        return true;
    }

    private function snapshot( $page, array $show, $owner, $hash ) {
        $inventory = $this->rows( $this->db->prepare(
            "SELECT seat, blocked, booking_ref, hold_until > UNIX_TIMESTAMP() AS held
             FROM `{$this->seats_table}` WHERE page_id = %d AND show_id = %s",
            $page, $show['id']
        ) );
        $unavailable = $show['blocked'];
        foreach ( $inventory as $seat ) {
            if ( (int) $seat['blocked'] || $seat['booking_ref'] || (int) $seat['held'] ) {
                $unavailable[] = $seat['seat'];
            }
        }

        $now = $this->now();
        $attempt = $hash ? $this->attempt( $hash, false ) : null;
        $result = array(
            'showId' => $show['id'],
            'price' => $show['price'],
            'serverNow' => $now,
            'unavailable' => array_values( array_unique( $unavailable ) ),
            'attempt' => null,
        );
        if ( $attempt && $this->owns_attempt( $attempt, $page, $show['id'], $owner ) ) {
            $state = $attempt['state'];
            $expires = (int) $attempt['expires_at'];
            if ( 'held' === $state && $expires <= $now ) {
                $state = 'expired';
            }
            $result['attempt'] = array(
                'state' => $state,
                'seats' => json_decode( $attempt['seats_json'], true ),
                'expiresAt' => $expires,
                'reference' => 'reset' === $state ? null : $attempt['booking_ref'],
            );
        }
        return $result;
    }

    private function attempt( $hash, $lock ) {
        $suffix = $lock ? ' FOR UPDATE' : '';
        $rows = $this->rows( $this->db->prepare(
            "SELECT page_id, show_id, owner_id, seats_json, expires_at, state, booking_ref
             FROM `{$this->holds_table}` WHERE token_hash = %s{$suffix}",
            $hash
        ) );
        return $rows[0] ?? null;
    }

    private function owns_attempt( array $attempt, $page, $show, $owner ) {
        return (int) $attempt['page_id'] === $page
            && $attempt['show_id'] === $show
            && (int) $attempt['owner_id'] === $owner;
    }

    private function set_attempt( $hash, $state, $expires, $reference = null ) {
        $booking = null === $reference ? 'NULL' : $this->db->prepare( '%s', $reference );
        $this->write( $this->db->prepare(
            "UPDATE `{$this->holds_table}` SET state = %s, expires_at = %d, booking_ref = {$booking} WHERE token_hash = %s",
            $state, $expires, $hash
        ) );
    }

    private function now() {
        $rows = $this->rows( 'SELECT UNIX_TIMESTAMP() AS database_time' );
        $clock = $rows[0]['database_time'] ?? null;
        if ( ! is_numeric( $clock ) ) {
            throw new RuntimeException( 'Inventory clock unavailable.' );
        }
        return (int) $clock;
    }

    private function write( $query ) {
        $result = $this->transaction ? $this->transaction->query( $query ) : $this->db->query( $query );
        if ( false === $result ) {
            throw new RuntimeException( 'Inventory write failed.' );
        }
    }

    private function rows( $query ) {
        if ( $this->transaction ) {
            $result = $this->transaction->query( $query );
            if ( ! $result instanceof mysqli_result ) {
                throw new RuntimeException( 'Inventory read failed.' );
            }
            $rows = $result->fetch_all( MYSQLI_ASSOC );
            $result->free();
            return $rows;
        }

        $rows = $this->db->get_results( $query, ARRAY_A );
        if ( $this->db->last_error ) {
            throw new RuntimeException( 'Inventory read failed.' );
        }
        return $rows;
    }

    private static function error( $code, $message, $status ) {
        return new WP_Error( 'tbz_' . $code, $message, array( 'status' => $status ) );
    }
}
