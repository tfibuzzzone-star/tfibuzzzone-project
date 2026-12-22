<?php
/**
 * TBZ platform API for WordPress (REST namespace tbz/v2).
 *
 * The same JSON contract as the Node API in platform/api/src/server.ts, so the new booking app
 * (platform/app, served by includes/platform-app.php) runs on a WordPress-only host.
 *
 * Rules (RULES.md 1, 3, 5): the server decides availability; every selected seat is checked together in one
 * InnoDB transaction with row locks taken in sorted key order; a conflict leaves the whole selection unchanged;
 * a hold token is stored only as its SHA-256; confirming twice returns the same booking.
 *
 * Everything here is fictional demo inventory: demo films, demo shows and illustrative seat maps.
 * No payment is taken. Existing tbz/v1 routes and Razorpay Test Mode features are untouched.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

require_once __DIR__ . '/platform-layout.php';
require_once __DIR__ . '/platform-search.php';

final class TBZ_Platform_Error extends Exception {
    public $error;
    public $status;
    public $detail;
    public $retry_after;

    public function __construct( $error, $message, $status, $detail = null, $retry_after = null ) {
        parent::__construct( $message );
        $this->error = $error;
        $this->status = $status;
        $this->detail = $detail;
        $this->retry_after = $retry_after;
    }
}

/** Thrown for InnoDB deadlocks and lock wait timeouts; the whole transaction is retried. */
final class TBZ_Platform_Retry extends Exception {
}

final class TBZ_Platform_Api {
    const SCHEMA = '2'; // 2 (0.7.14): rate-limit table
    const TABLES = array( 'theatres', 'screens', 'shows', 'show_seats', 'holds', 'bookings', 'events', 'rate' );
    /** Environment types (wp_get_environment_type()) where the demo app is on unless an administrator switched it off. */
    const DEMO_ENVIRONMENTS = array( 'staging', 'development', 'local' );
    /** Public write requests per client IP per window (filter tbz_v2_rate_limit; 0 switches the limit off). */
    const RATE_LIMITS = array( 'hold' => 20, 'confirm' => 30, 'release' => 30 );
    const RATE_WINDOW = 60;
    const WRITE_ROUTES = array( 'r_hold' => 'hold', 'r_confirm' => 'confirm', 'r_release' => 'release' );
    const RETRY_AFTER = 30;
    const NS = 'tbz/v2';
    const MAX_SEATS = 10;
    const DAYS = 4;
    const PAGE_SIZE = 24;
    const SHOWCASE = 60;
    const KEEP_PAST_DAYS = 3;
    const KEEP_BOOKINGS_DAYS = 30;

    const TIMES = array( '10:30', '14:15', '18:30', '21:45' );

    const MOVIES = array(
        array( 'id' => 'demo-akasha-veedhi', 'title' => 'Akasha Veedhi', 'title_te' => 'ఆకాశ వీధి', 'language' => 'Telugu', 'certificate' => 'U/A 13+', 'runtime_min' => 152, 'genres' => array( 'Drama', 'Family' ), 'synopsis' => 'A night-shift taxi driver in Vijayawada and the stranger who changes his route. Fictional demo film.' ),
        array( 'id' => 'demo-rakta-sindhuram', 'title' => 'Raktha Sindhuram', 'title_te' => 'రక్త సింధూరం', 'language' => 'Telugu', 'certificate' => 'A', 'runtime_min' => 168, 'genres' => array( 'Action', 'Thriller' ), 'synopsis' => 'A Rayalaseema police officer reopens a case nobody wants solved. Fictional demo film.' ),
        array( 'id' => 'demo-kotha-kathalu', 'title' => 'Kotha Kathalu', 'title_te' => 'కొత్త కథలు', 'language' => 'Telugu', 'certificate' => 'U', 'runtime_min' => 128, 'genres' => array( 'Comedy', 'Romance' ), 'synopsis' => 'Four Hyderabad flatmates, one wedding and a lot of borrowed suits. Fictional demo film.' ),
        array( 'id' => 'demo-samudra-raja', 'title' => 'Samudra Raja', 'title_te' => 'సముద్ర రాజు', 'language' => 'Telugu', 'certificate' => 'U/A 7+', 'runtime_min' => 171, 'genres' => array( 'Epic', 'Adventure' ), 'synopsis' => 'A fisherman from the Godavari delta becomes the legend of the coast. Fictional demo film.' ),
        array( 'id' => 'demo-last-matinee', 'title' => 'The Last Matinee', 'title_te' => 'చివరి మ్యాటినీ', 'language' => 'English', 'certificate' => 'U/A 13+', 'runtime_min' => 118, 'genres' => array( 'Mystery' ), 'synopsis' => 'An old single-screen cinema hides one final reel. Fictional demo film.' ),
        array( 'id' => 'demo-chinni-dost', 'title' => 'Chinni Dost', 'title_te' => 'చిన్ని దోస్త్', 'language' => 'Telugu', 'certificate' => 'U', 'runtime_min' => 104, 'genres' => array( 'Animation', 'Kids' ), 'synopsis' => 'A curious robot and a girl from Warangal build a kite that can fly to the moon. Fictional demo film.' ),
    );

    const DEMO_CINEMAS = array(
        array( 'id' => 'demo-tbz-cinemas-kadapa', 'name' => 'TBZ Cinemas Kadapa (demo)', 'state_id' => 'ap', 'district' => 'YSR Kadapa', 'locality' => 'Kadapa', 'seats' => 312, 'screen' => 'Screen 1' ),
        array( 'id' => 'demo-tbz-imax-hyderabad', 'name' => 'TBZ IMAX Hyderabad (demo)', 'state_id' => 'ts', 'district' => 'Hyderabad', 'locality' => 'Hyderabad', 'seats' => 486, 'screen' => 'IMAX Screen' ),
    );

    const STATES = array(
        'ap' => array( 'Andhra Pradesh', 'ఆంధ్రప్రదేశ్' ),
        'ts' => array( 'Telangana', 'తెలంగాణ' ),
    );

    /* ------------------------------------------------------------------ setup */

    public static function boot() {
        add_action( 'rest_api_init', array( self::class, 'register_routes' ) );
        add_filter( 'cron_schedules', array( self::class, 'cron_schedules' ) );
        add_action( 'tbz_v2_sweep', array( self::class, 'sweep_expired' ) );
        add_action( 'tbz_v2_daily', array( self::class, 'daily' ) );
        add_action( 'init', array( self::class, 'maybe_upgrade' ), 5 );
        add_filter( 'rest_allowed_cors_headers', array( self::class, 'cors_headers' ) );
    }

    public static function hold_seconds() {
        return defined( 'TBZ_PLATFORM_HOLD_SECONDS' ) ? max( 5, (int) TBZ_PLATFORM_HOLD_SECONDS ) : 420; // 7 minutes
    }

    /** True on staging, development and local sites (WP_ENVIRONMENT_TYPE); false on production. */
    public static function demo_environment() {
        return in_array( wp_get_environment_type(), self::DEMO_ENVIRONMENTS, true );
    }

    /**
     * The app and the public tbz/v2 API run only on staging/development/local sites, or where an administrator
     * explicitly switched on "TBZ Booking App (demo)" in Tools → TBZ Booking App (option tbz_v2_enabled = '1').
     * Option '0' switches it off everywhere. Production sites start switched off (review T-031 M-2).
     */
    public static function enabled() {
        $option = (string) get_option( 'tbz_v2_enabled', '' );
        if ( '1' === $option ) {
            $on = true;
        } elseif ( '0' === $option ) {
            $on = false;
        } else {
            $on = self::demo_environment();
        }
        return (bool) apply_filters( 'tbz_v2_enabled', $on );
    }

    /** True while the tables match this plugin version; during an upgrade the API and app answer 503. */
    public static function ready() {
        return self::SCHEMA === get_option( 'tbz_v2_schema' );
    }

    public static function table( $name ) {
        global $wpdb;
        return $wpdb->prefix . 'tbz_v2_' . $name;
    }

    public static function cron_schedules( $schedules ) {
        $schedules['tbz_v2_five_minutes'] = array( 'interval' => 300, 'display' => 'Every five minutes (TBZ demo holds)' );
        return $schedules;
    }

    public static function cors_headers( $headers ) {
        $headers[] = 'X-TBZ-Hold-Token';
        return $headers;
    }

    /**
     * A ZIP upgrade does not run the activation hook, so the first request after it upgrades the schema. Only one
     * request at a time does (install() takes a lock); the others carry on, and the API and app answer
     * 503 + Retry-After until the upgrade is done. A failed upgrade is logged and retried at most once an hour on
     * visitor requests (an administrator's request retries straight away). Never throws (review T-031 M-3).
     */
    public static function maybe_upgrade() {
        if ( self::ready() ) {
            return;
        }
        if ( get_transient( 'tbz_v2_install_wait' ) && ! current_user_can( 'manage_options' ) ) {
            return;
        }
        self::install( false );
    }

    private static $lock = null;

    private static function lock_name() {
        global $wpdb;
        return 'tbz_v2_install_' . substr( md5( DB_NAME . '|' . $wpdb->prefix ), 0, 16 );
    }

    /** Non-blocking install lock: MySQL/MariaDB GET_LOCK, or an option-based mutex where GET_LOCK is unavailable. */
    private static function lock() {
        global $wpdb;
        $suppress = $wpdb->suppress_errors( true );
        $got = $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, 0)', self::lock_name() ) );
        $wpdb->suppress_errors( $suppress );
        if ( '1' === (string) $got ) {
            self::$lock = 'db';
            return true;
        }
        if ( '0' === (string) $got ) {
            return false;
        }
        // GET_LOCK not available (some managed databases): add_option is atomic (option_name is unique).
        $until = (int) get_option( 'tbz_v2_install_lock', 0 );
        if ( $until && $until < time() ) {
            delete_option( 'tbz_v2_install_lock' );
        }
        if ( add_option( 'tbz_v2_install_lock', time() + 600, '', 'no' ) ) {
            self::$lock = 'option';
            return true;
        }
        return false;
    }

    private static function unlock() {
        global $wpdb;
        if ( 'db' === self::$lock ) {
            $wpdb->query( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', self::lock_name() ) );
        } elseif ( 'option' === self::$lock ) {
            delete_option( 'tbz_v2_install_lock' );
        }
        self::$lock = null;
    }

    /**
     * Creates or upgrades the tables, imports the theatre directory and generates demo shows. Idempotent.
     * Runs under a lock and returns false at once when another request is installing. Never throws.
     * $force = false (automatic upgrade) skips the work when another request finished it while this one started.
     */
    public static function install( $force = true ) {
        if ( ! self::lock() ) {
            return false;
        }
        ignore_user_abort( true );
        try {
            if ( ! $force ) {
                wp_cache_delete( 'alloptions', 'options' );
                wp_cache_delete( 'tbz_v2_schema', 'options' );
            }
            $ok = ( ! $force && self::ready() ) ? true : self::do_install();
        } catch ( Throwable $e ) {
            error_log( 'TBZ v2 install: ' . $e->getMessage() ); // phpcs:ignore
            update_option( 'tbz_v2_install_error', 'Install failed: ' . $e->getMessage(), false );
            $ok = false;
        } finally {
            self::unlock();
        }
        if ( $ok ) {
            delete_transient( 'tbz_v2_install_wait' );
        } else {
            set_transient( 'tbz_v2_install_wait', 1, HOUR_IN_SECONDS );
        }
        return $ok;
    }

    private static function do_install() {
        global $wpdb;
        if ( defined( 'TBZ_V2_TEST_INSTALL_DELAY' ) ) {
            sleep( (int) TBZ_V2_TEST_INSTALL_DELAY ); // test hook: widens the upgrade window for the concurrency check
        }
        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        $c = $wpdb->get_charset_collate();
        // One character set for every column: wpdb rejects non-ASCII data (theatre names) in mixed-charset tables.
        $t = array();
        foreach ( self::TABLES as $name ) {
            $t[ $name ] = self::table( $name );
        }
        $sql = array(
            "CREATE TABLE {$t['theatres']} (
  id varchar(64) NOT NULL,
  name varchar(191) NOT NULL,
  address text NOT NULL,
  pin varchar(16) NOT NULL DEFAULT '',
  locality varchar(128) NOT NULL,
  district_id varchar(128) NOT NULL,
  district varchar(128) NOT NULL,
  state_id varchar(4) NOT NULL,
  state varchar(64) NOT NULL,
  status_note text NOT NULL,
  sources text NOT NULL,
  demo tinyint(1) NOT NULL DEFAULT 0,
  verified tinyint(1) NOT NULL DEFAULT 0,
  screens smallint(5) unsigned NOT NULL DEFAULT 0,
  search text NOT NULL,
  PRIMARY KEY  (id),
  KEY state_id (state_id),
  KEY district_id (district_id)
) ENGINE=InnoDB $c;",
            "CREATE TABLE {$t['screens']} (
  id varchar(80) NOT NULL,
  theatre_id varchar(64) NOT NULL,
  name varchar(128) NOT NULL,
  reported_capacity int(10) unsigned NOT NULL DEFAULT 0,
  seats_wanted int(10) unsigned NOT NULL,
  capacity int(10) unsigned NOT NULL,
  format varchar(16) NOT NULL DEFAULT '2D',
  PRIMARY KEY  (id),
  KEY theatre_id (theatre_id)
) ENGINE=InnoDB $c;",
            "CREATE TABLE {$t['shows']} (
  id varchar(120) NOT NULL,
  movie_id varchar(64) NOT NULL,
  screen_id varchar(80) NOT NULL,
  theatre_id varchar(64) NOT NULL,
  layout_id varchar(96) NOT NULL,
  starts_at datetime NOT NULL,
  language varchar(32) NOT NULL,
  format varchar(16) NOT NULL,
  demo tinyint(1) NOT NULL DEFAULT 1,
  seats_ready tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY  (id),
  KEY movie_time (movie_id,starts_at),
  KEY theatre_time (theatre_id,starts_at),
  KEY starts_at (starts_at)
) ENGINE=InnoDB $c;",
            "CREATE TABLE {$t['show_seats']} (
  show_id varchar(120) NOT NULL,
  seat_key varchar(12) NOT NULL,
  tier varchar(12) NOT NULL,
  price int(10) unsigned NOT NULL,
  status varchar(8) NOT NULL DEFAULT 'free',
  hold_id char(36) DEFAULT NULL,
  hold_expires_at bigint(20) unsigned DEFAULT NULL,
  booking_id char(36) DEFAULT NULL,
  version int(10) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (show_id,seat_key),
  KEY hold_id (hold_id),
  KEY status_expiry (status,hold_expires_at)
) ENGINE=InnoDB $c;",
            "CREATE TABLE {$t['holds']} (
  id char(36) NOT NULL,
  show_id varchar(120) NOT NULL,
  token_hash char(64) NOT NULL,
  seat_keys text NOT NULL,
  expires_at bigint(20) unsigned NOT NULL,
  created_at bigint(20) unsigned NOT NULL,
  state varchar(10) NOT NULL DEFAULT 'active',
  PRIMARY KEY  (id),
  KEY state_expiry (state,expires_at),
  KEY show_id (show_id)
) ENGINE=InnoDB $c;",
            "CREATE TABLE {$t['bookings']} (
  id char(36) NOT NULL,
  reference varchar(20) NOT NULL,
  hold_id char(36) NOT NULL,
  show_id varchar(120) NOT NULL,
  seat_keys text NOT NULL,
  total int(10) unsigned NOT NULL,
  created_at bigint(20) unsigned NOT NULL,
  PRIMARY KEY  (id),
  UNIQUE KEY reference (reference),
  UNIQUE KEY hold_id (hold_id),
  KEY show_id (show_id)
) ENGINE=InnoDB $c;",
            "CREATE TABLE {$t['events']} (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  show_id varchar(120) NOT NULL,
  seat_keys text NOT NULL,
  action varchar(10) NOT NULL,
  hold_id char(36) DEFAULT NULL,
  at bigint(20) unsigned NOT NULL,
  PRIMARY KEY  (id),
  KEY show_id (show_id)
) ENGINE=InnoDB $c;",
            "CREATE TABLE {$t['rate']} (
  bucket varchar(80) NOT NULL,
  hits int(10) unsigned NOT NULL DEFAULT 0,
  expires_at bigint(20) unsigned NOT NULL,
  PRIMARY KEY  (bucket),
  KEY expires_at (expires_at)
) ENGINE=InnoDB $c;",
        );
        dbDelta( $sql );
        foreach ( $t as $table ) {
            $engine = $wpdb->get_var( $wpdb->prepare(
                'SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = %s',
                $table
            ) );
            if ( 'InnoDB' !== $engine ) {
                // Seat locking needs InnoDB. Leave the schema option unset so the admin page shows the problem.
                update_option( 'tbz_v2_install_error', "Table $table is not InnoDB ($engine).", false );
                return false;
            }
        }
        self::import_directory();
        update_option( 'tbz_v2_schema', self::SCHEMA, true );
        delete_option( 'tbz_v2_install_error' );
        delete_option( 'tbz_v2_shows_through' );
        self::ensure_shows( true );
        self::schedule();
        return true;
    }

    public static function schedule() {
        if ( ! wp_next_scheduled( 'tbz_v2_sweep' ) ) {
            wp_schedule_event( time() + 300, 'tbz_v2_five_minutes', 'tbz_v2_sweep' );
        }
        if ( ! wp_next_scheduled( 'tbz_v2_daily' ) ) {
            wp_schedule_event( time() + 3600, 'daily', 'tbz_v2_daily' );
        }
    }

    /** Keeps tables and options (rollback relies on them); uninstall.php removes everything. */
    public static function deactivate() {
        wp_clear_scheduled_hook( 'tbz_v2_sweep' );
        wp_clear_scheduled_hook( 'tbz_v2_daily' );
    }

    public static function slug( $s ) {
        $s = preg_replace( '/[^a-z0-9]+/', '-', strtolower( (string) $s ) );
        $s = trim( $s, '-' );
        return '' === $s ? 'unknown' : $s;
    }

    private static function lower( $s ) {
        return function_exists( 'mb_strtolower' ) ? mb_strtolower( $s, 'UTF-8' ) : strtolower( $s );
    }

    /** Imports the bundled public theatre directory (assets/directory.js) plus the two fictional demo cinemas. */
    public static function import_directory() {
        global $wpdb;
        $raw = file_get_contents( __DIR__ . '/../assets/directory.js' );
        $dir = json_decode( substr( $raw, strpos( $raw, '{' ), strrpos( $raw, '}' ) - strpos( $raw, '{' ) + 1 ), true );
        if ( ! is_array( $dir ) || empty( $dir['venues'] ) ) {
            throw new RuntimeException( 'The theatre directory could not be read.' );
        }
        $theatres = array();
        $screens = array();
        $showcase = array();
        foreach ( self::DEMO_CINEMAS as $cinema ) {
            $showcase[] = $cinema['id'];
        }
        $seen_district = array();

        foreach ( $dir['venues'] as $v ) {
            $state_id = 'Telangana' === $v['state'] ? 'ts' : 'ap';
            $district = ! empty( $v['district'] ) ? $v['district'] : ( ! empty( $v['area'] ) ? $v['area'] : 'Other' );
            $district_id = $state_id . '-' . self::slug( $district );
            $locality = ! empty( $v['city'] ) ? $v['city'] : $district;
            $sources = array( array( 'label' => 'Central Bureau of Communication cinema directory', 'url' => $dir['governmentSource'], 'checked' => $dir['checked'] ) );
            if ( ! empty( $v['source'] ) ) {
                $sources[] = array( 'label' => ! empty( $v['sourceLabel'] ) ? $v['sourceLabel'] : 'Public listing', 'url' => $v['source'], 'checked' => $dir['checked'] );
            }
            $search = self::lower( implode( ' ', array_filter( array( $v['name'], $v['aliases'] ?? '', $v['city'] ?? '', $district, $v['state'], $v['pin'] ?? '', $v['address'] ?? '' ) ) ) );
            $records = ! empty( $v['records'] ) ? $v['records'] : array( array( 'screen' => null, 'seats' => null ) );
            foreach ( $records as $i => $r ) {
                $screen_id = $v['id'] . '-s' . ( $i + 1 );
                $name = ! empty( $r['screen'] ) ? $r['screen'] : ( count( $records ) > 1 ? 'Screen ' . ( $i + 1 ) : 'Screen 1' );
                $wanted = isset( $r['seats'] ) && null !== $r['seats'] ? (int) $r['seats'] : 250;
                $layout = TBZ_Platform_Layout::illustrative( $screen_id . '-v1', $wanted );
                $screens[] = array( $screen_id, $v['id'], $name, isset( $r['seats'] ) ? (int) $r['seats'] : 0, $wanted, TBZ_Platform_Layout::capacity( $layout ), '2D' );
            }
            $theatres[] = array(
                $v['id'], $v['name'], $v['address'] ?? '', $v['pin'] ?? '', $locality, $district_id, $district, $state_id, $v['state'],
                ! empty( $v['statusEvidence'] ) ? $v['statusEvidence'] : 'Listing from public directories. Seat map is illustrative until the cinema confirms it.',
                wp_json_encode( $sources ), 0, 0, count( $records ), $search,
            );
            // Same showcase rule as platform/api/src/seed.ts: Ravi Theatre plus one listed cinema per district.
            if ( 'Ravi Theatre' === $v['name'] || ( ! isset( $seen_district[ $district_id ] ) && count( $showcase ) < self::SHOWCASE ) ) {
                if ( ! in_array( $v['id'], $showcase, true ) ) {
                    $showcase[] = $v['id'];
                }
                $seen_district[ $district_id ] = true;
            }
        }
        foreach ( self::DEMO_CINEMAS as $cinema ) {
            $district_id = $cinema['state_id'] . '-' . self::slug( $cinema['district'] );
            $theatres[] = array(
                $cinema['id'], $cinema['name'], 'Fictional demo venue', '', $cinema['locality'], $district_id, $cinema['district'],
                $cinema['state_id'], self::STATES[ $cinema['state_id'] ][0], 'Fictional demo cinema for trying the full booking experience.',
                '[]', 1, 0, 1, self::lower( $cinema['name'] . ' ' . $cinema['locality'] . ' demo' ),
            );
            $layout = TBZ_Platform_Layout::illustrative( $cinema['id'] . '-s1-v1', $cinema['seats'] );
            $screens[] = array( $cinema['id'] . '-s1', $cinema['id'], $cinema['screen'], $cinema['seats'], $cinema['seats'], TBZ_Platform_Layout::capacity( $layout ), '2D' );
        }

        // One transaction: readers never see an empty directory, and a failure leaves the previous one in place.
        self::tx( function () use ( $theatres, $screens ) {
            self::q( 'DELETE FROM ' . self::table( 'theatres' ) );
            self::q( 'DELETE FROM ' . self::table( 'screens' ) );
            self::insert_many( 'theatres', array( 'id', 'name', 'address', 'pin', 'locality', 'district_id', 'district', 'state_id', 'state', 'status_note', 'sources', 'demo', 'verified', 'screens', 'search' ), '%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%d,%d,%d,%s', $theatres );
            self::insert_many( 'screens', array( 'id', 'theatre_id', 'name', 'reported_capacity', 'seats_wanted', 'capacity', 'format' ), '%s,%s,%s,%d,%d,%d,%s', $screens );
        } );
        update_option( 'tbz_v2_showcase', $showcase, false );
        update_option( 'tbz_v2_directory_checked', $dir['checked'], false );
    }

    private static function insert_many( $name, $cols, $format, $rows, $ignore = false ) {
        global $wpdb;
        $table = self::table( $name );
        foreach ( array_chunk( $rows, 200 ) as $chunk ) {
            $values = array();
            $args = array();
            foreach ( $chunk as $row ) {
                $values[] = '(' . $format . ')';
                foreach ( $row as $value ) {
                    $args[] = $value;
                }
            }
            self::q( $wpdb->prepare(
                ( $ignore ? 'INSERT IGNORE' : 'INSERT' ) . " INTO $table (" . implode( ',', $cols ) . ') VALUES ' . implode( ',', $values ),
                $args
            ) );
        }
    }

    /* ------------------------------------------------------------------ demo shows */

    private static function kolkata_today() {
        return new DateTimeImmutable( 'today', new DateTimeZone( 'Asia/Kolkata' ) );
    }

    /**
     * Keeps demo shows available from today (Asia/Kolkata) for the next DAYS days, so shows never run out.
     * Runs daily from WP-Cron and lazily on API reads (cheap option check), so a site without visitors or with
     * WP-Cron disabled still has shows.
     */
    public static function ensure_shows( $force = false ) {
        $today = self::kolkata_today();
        $through = $today->modify( '+' . ( self::DAYS - 1 ) . ' days' )->format( 'Y-m-d' );
        if ( ! $force && get_option( 'tbz_v2_shows_through' ) === $through ) {
            return;
        }
        if ( ! $force && get_transient( 'tbz_v2_generating' ) ) {
            return;
        }
        set_transient( 'tbz_v2_generating', 1, 60 );
        global $wpdb;
        $showcase = get_option( 'tbz_v2_showcase', array() );
        $screens = array();
        foreach ( $wpdb->get_results( 'SELECT id, theatre_id FROM ' . self::table( 'screens' ) . " WHERE id LIKE '%-s1'", ARRAY_A ) as $row ) {
            $screens[ $row['theatre_id'] ] = $row['id'];
        }
        $utc = new DateTimeZone( 'UTC' );
        $rows = array();
        for ( $d = 0; $d < self::DAYS; $d++ ) {
            $date = $today->modify( "+$d days" );
            $day_number = (int) floor( $date->setTimezone( $utc )->getTimestamp() / 86400 );
            foreach ( $showcase as $theatre_id ) {
                if ( empty( $screens[ $theatre_id ] ) ) {
                    continue;
                }
                $screen_id = $screens[ $theatre_id ];
                foreach ( self::TIMES as $i => $time ) {
                    $movie = self::MOVIES[ ( $i + $day_number + strlen( $theatre_id ) ) % count( self::MOVIES ) ];
                    $start = new DateTimeImmutable( $date->format( 'Y-m-d' ) . ' ' . $time, new DateTimeZone( 'Asia/Kolkata' ) );
                    $rows[] = array(
                        'show-' . self::slug( $theatre_id ) . '-' . $date->format( 'Ymd' ) . '-' . str_replace( ':', '', $time ),
                        $movie['id'], $screen_id, $theatre_id, $screen_id . '-v1',
                        $start->setTimezone( $utc )->format( 'Y-m-d H:i:s' ), $movie['language'],
                        false !== strpos( $screen_id, 'imax' ) ? 'IMAX 2D' : '2D',
                    );
                }
            }
        }
        self::insert_many( 'shows', array( 'id', 'movie_id', 'screen_id', 'theatre_id', 'layout_id', 'starts_at', 'language', 'format' ), '%s,%s,%s,%s,%s,%s,%s,%s', $rows, true );
        self::purge_old();
        update_option( 'tbz_v2_shows_through', $through, true );
        delete_transient( 'tbz_v2_generating' );
    }

    /** Removes demo shows that ended days ago with their seats and holds. Bookings are kept for 30 days. */
    public static function purge_old() {
        global $wpdb;
        $cut = gmdate( 'Y-m-d H:i:s', time() - self::KEEP_PAST_DAYS * DAY_IN_SECONDS );
        $old = $wpdb->get_col( $wpdb->prepare( 'SELECT id FROM ' . self::table( 'shows' ) . ' WHERE starts_at < %s', $cut ) );
        foreach ( array_chunk( $old, 100 ) as $ids ) {
            $in = implode( ',', array_fill( 0, count( $ids ), '%s' ) );
            foreach ( array( 'show_seats' => 'show_id', 'holds' => 'show_id', 'events' => 'show_id', 'shows' => 'id' ) as $name => $col ) {
                self::q( $wpdb->prepare( 'DELETE FROM ' . self::table( $name ) . " WHERE $col IN ($in)", $ids ) );
            }
        }
        self::q( $wpdb->prepare( 'DELETE FROM ' . self::table( 'bookings' ) . ' WHERE created_at < %d', time() - self::KEEP_BOOKINGS_DAYS * DAY_IN_SECONDS ) );
    }

    public static function daily() {
        self::ensure_shows( true );
        self::sweep_expired();
    }

    /** Frees seats whose holds expired. Reads already treat expired holds as free, so this is housekeeping. */
    public static function sweep_expired() {
        global $wpdb;
        $now = time();
        $wpdb->query( $wpdb->prepare(
            'UPDATE ' . self::table( 'show_seats' ) . " SET status = 'free', hold_id = NULL, hold_expires_at = NULL, version = version + 1
             WHERE status = 'held' AND hold_expires_at <= %d", $now
        ) );
        $wpdb->query( $wpdb->prepare(
            'UPDATE ' . self::table( 'holds' ) . " SET state = 'expired' WHERE state = 'active' AND expires_at <= %d", $now
        ) );
        $wpdb->query( $wpdb->prepare( 'DELETE FROM ' . self::table( 'rate' ) . ' WHERE expires_at <= %d', $now ) );
    }

    /** Admin action: frees every demo seat of upcoming shows (holds and bookings) without deleting bookings. */
    public static function reset_demo_seats() {
        self::q( 'DELETE FROM ' . self::table( 'show_seats' ) );
        self::q( 'UPDATE ' . self::table( 'shows' ) . ' SET seats_ready = 0' );
        self::q( 'UPDATE ' . self::table( 'holds' ) . " SET state = 'released' WHERE state = 'active'" );
    }

    /* ------------------------------------------------------------------ database helpers */

    /** Runs one statement. Deadlocks and lock wait timeouts become TBZ_Platform_Retry; other errors throw. */
    private static function q( $sql, $mode = 'query' ) {
        global $wpdb;
        $suppress = $wpdb->suppress_errors( true );
        if ( 'rows' === $mode ) {
            $result = $wpdb->get_results( $sql, ARRAY_A );
        } else {
            $result = $wpdb->query( $sql );
        }
        $wpdb->suppress_errors( $suppress );
        if ( '' !== $wpdb->last_error ) {
            if ( preg_match( '/deadlock|lock wait timeout/i', $wpdb->last_error ) ) {
                throw new TBZ_Platform_Retry( $wpdb->last_error );
            }
            throw new RuntimeException( 'Database error: ' . $wpdb->last_error );
        }
        return $result;
    }

    private static function rows( $sql ) {
        return self::q( $sql, 'rows' );
    }

    /** Runs $fn in one InnoDB transaction; retries the whole transaction after a deadlock (up to 5 attempts). */
    private static function tx( callable $fn ) {
        for ( $attempt = 1; ; $attempt++ ) {
            self::q( 'START TRANSACTION' );
            try {
                $result = $fn();
                self::q( 'COMMIT' );
                return $result;
            } catch ( TBZ_Platform_Retry $e ) {
                self::q( 'ROLLBACK' );
                if ( $attempt >= 5 ) {
                    throw new TBZ_Platform_Error( 'unavailable', 'The booking service is busy. Please try again.', 503 );
                }
                usleep( wp_rand( 5, 30 ) * 1000 * $attempt );
            } catch ( Throwable $e ) {
                self::q( 'ROLLBACK' );
                throw $e;
            }
        }
    }

    private static function iso( $timestamp ) {
        return gmdate( 'Y-m-d\TH:i:s.000\Z', (int) $timestamp );
    }

    private static function iso_db( $datetime ) {
        return self::iso( strtotime( $datetime . ' UTC' ) );
    }

    private static function now_db() {
        return gmdate( 'Y-m-d H:i:s' );
    }

    private static function nullable( $v ) {
        return ( null === $v || '' === $v ) ? null : $v;
    }

    private static function movie( $id ) {
        foreach ( self::MOVIES as $m ) {
            if ( $m['id'] === $id ) {
                return $m;
            }
        }
        return null;
    }

    private static function movie_json( $m ) {
        return array(
            'id' => $m['id'], 'title' => $m['title'], 'title_te' => $m['title_te'], 'language' => $m['language'],
            'certificate' => $m['certificate'], 'runtime_min' => $m['runtime_min'], 'genres' => $m['genres'],
            'synopsis' => $m['synopsis'], 'poster_url' => null, 'backdrop_url' => null, 'trailer_url' => null, 'demo' => true,
        );
    }

    /** The layout for a layout ID ("<screen id>-v1"), rebuilt deterministically from the screen's seat count. */
    public static function layout( $layout_id ) {
        static $cache = array();
        if ( isset( $cache[ $layout_id ] ) ) {
            return $cache[ $layout_id ];
        }
        global $wpdb;
        if ( ! preg_match( '/^(.+)-v1$/', (string) $layout_id, $m ) ) {
            return null;
        }
        $wanted = $wpdb->get_var( $wpdb->prepare( 'SELECT seats_wanted FROM ' . self::table( 'screens' ) . ' WHERE id = %s', $m[1] ) );
        if ( null === $wanted ) {
            return null;
        }
        $cache[ $layout_id ] = TBZ_Platform_Layout::illustrative( $layout_id, (int) $wanted );
        return $cache[ $layout_id ];
    }

    /** seat key => array(tier, price) in layout order. */
    private static function seat_prices( $layout ) {
        $out = array();
        foreach ( TBZ_Platform_Layout::seats( $layout ) as $seat ) {
            $out[ $seat['key'] ] = array( $seat['tier'], $layout['tierPrices'][ $seat['tier'] ] );
        }
        return $out;
    }

    private static function get_show_row( $id ) {
        global $wpdb;
        $rows = self::rows( $wpdb->prepare( 'SELECT * FROM ' . self::table( 'shows' ) . ' WHERE id = %s', $id ) );
        return $rows ? $rows[0] : null;
    }

    /** Seat status for a show; a held seat whose hold has expired reads as free. */
    public static function seat_status( $show ) {
        global $wpdb;
        $layout = self::layout( $show['layout_id'] );
        $taken = array();
        $now = time();
        foreach ( self::rows( $wpdb->prepare(
            'SELECT seat_key, status, hold_expires_at FROM ' . self::table( 'show_seats' ) . " WHERE show_id = %s AND status <> 'free'",
            $show['id']
        ) ) as $row ) {
            if ( 'held' === $row['status'] && (int) $row['hold_expires_at'] <= $now ) {
                continue;
            }
            $taken[ $row['seat_key'] ] = $row['status'];
        }
        $out = array();
        foreach ( self::seat_prices( $layout ) as $key => $tp ) {
            $out[] = array( 'seat_key' => $key, 'tier' => $tp[0], 'price' => $tp[1], 'status' => $taken[ $key ] ?? 'free' );
        }
        return $out;
    }

    /** Creates one row per seat for a show the first time anyone holds a seat in it. Safe to run concurrently. */
    private static function ensure_seat_rows( $show, $layout ) {
        if ( '1' === (string) $show['seats_ready'] ) {
            return;
        }
        global $wpdb;
        $rows = array();
        foreach ( self::seat_prices( $layout ) as $key => $tp ) {
            $rows[] = array( $show['id'], $key, $tp[0], $tp[1] );
        }
        for ( $attempt = 1; ; $attempt++ ) {
            try {
                self::insert_many( 'show_seats', array( 'show_id', 'seat_key', 'tier', 'price' ), '%s,%s,%s,%d', $rows, true );
                break;
            } catch ( TBZ_Platform_Retry $e ) {
                if ( $attempt >= 5 ) {
                    throw new TBZ_Platform_Error( 'unavailable', 'The booking service is busy. Please try again.', 503 );
                }
                usleep( wp_rand( 5, 30 ) * 1000 );
            }
        }
        self::q( $wpdb->prepare( 'UPDATE ' . self::table( 'shows' ) . ' SET seats_ready = 1 WHERE id = %s', $show['id'] ) );
    }

    private static function in_list( $values ) {
        global $wpdb;
        return $wpdb->prepare( implode( ',', array_fill( 0, count( $values ), '%s' ) ), $values );
    }

    /* ------------------------------------------------------------------ inventory */

    public static function hold_seats( $show_id, $seat_keys ) {
        global $wpdb;
        $keys = array_values( array_unique( $seat_keys ) );
        sort( $keys, SORT_STRING ); // sorted locking order prevents deadlocks
        if ( ! $keys || count( $keys ) > self::MAX_SEATS ) {
            throw new TBZ_Platform_Error( 'selection', 'Choose between 1 and ' . self::MAX_SEATS . ' seats.', 400 );
        }
        if ( count( $keys ) !== count( $seat_keys ) ) {
            throw new TBZ_Platform_Error( 'selection', 'Each seat can be chosen once.', 400 );
        }
        $show = self::get_show_row( $show_id );
        if ( ! $show ) {
            throw new TBZ_Platform_Error( 'show', 'This show does not exist.', 404 );
        }
        if ( strtotime( $show['starts_at'] . ' UTC' ) < time() ) {
            throw new TBZ_Platform_Error( 'show_started', 'This show has already started.', 409 );
        }
        $layout = self::layout( $show['layout_id'] );
        $prices = self::seat_prices( $layout );
        $missing = array_values( array_filter( $keys, function ( $k ) use ( $prices ) {
            return ! isset( $prices[ $k ] );
        } ) );
        if ( $missing ) {
            throw new TBZ_Platform_Error( 'seat', 'One or more seats do not exist in this show.', 400, array( 'missing' => $missing ) );
        }
        self::ensure_seat_rows( $show, $layout );

        $token = rtrim( strtr( base64_encode( random_bytes( 32 ) ), '+/', '-_' ), '=' );
        $hold_id = wp_generate_uuid4();
        $seats_table = self::table( 'show_seats' );
        $in = self::in_list( $keys );
        return self::tx( function () use ( $wpdb, $show_id, $keys, $token, $hold_id, $seats_table, $in ) {
            $rows = self::rows( $wpdb->prepare(
                "SELECT seat_key, status, hold_expires_at, price FROM $seats_table
                  WHERE show_id = %s AND seat_key IN ($in) ORDER BY seat_key FOR UPDATE",
                $show_id
            ) );
            if ( count( $rows ) !== count( $keys ) ) {
                throw new TBZ_Platform_Error( 'seat', 'One or more seats do not exist in this show.', 400 );
            }
            $now = time();
            $unavailable = array();
            $total = 0;
            foreach ( $rows as $r ) {
                $total += (int) $r['price'];
                if ( ! ( 'free' === $r['status'] || ( 'held' === $r['status'] && (int) $r['hold_expires_at'] <= $now ) ) ) {
                    $unavailable[] = $r['seat_key'];
                }
            }
            if ( $unavailable ) {
                throw new TBZ_Platform_Error( 'unavailable', 'Someone just took one of these seats. Your other choices are still free.', 409, array( 'unavailable' => $unavailable ) );
            }
            $expires = $now + self::hold_seconds();
            self::q( $wpdb->prepare(
                'INSERT INTO ' . self::table( 'holds' ) . ' (id, show_id, token_hash, seat_keys, expires_at, created_at, state) VALUES (%s, %s, %s, %s, %d, %d, %s)',
                $hold_id, $show_id, hash( 'sha256', $token ), wp_json_encode( $keys ), $expires, $now, 'active'
            ) );
            self::q( $wpdb->prepare(
                "UPDATE $seats_table SET status = 'held', hold_id = %s, hold_expires_at = %d, booking_id = NULL, version = version + 1
                  WHERE show_id = %s AND seat_key IN ($in)",
                $hold_id, $expires, $show_id
            ) );
            self::event( $show_id, $keys, 'hold', $hold_id );
            return array( 'holdId' => $hold_id, 'token' => $token, 'expiresAt' => self::iso( $expires ), 'seats' => $keys, 'total' => $total );
        } );
    }

    private static function event( $show_id, $keys, $action, $hold_id ) {
        global $wpdb;
        self::q( $wpdb->prepare(
            'INSERT INTO ' . self::table( 'events' ) . ' (show_id, seat_keys, action, hold_id, at) VALUES (%s, %s, %s, %s, %d)',
            $show_id, wp_json_encode( $keys ), $action, $hold_id, time()
        ) );
    }

    private static function lock_hold( $hold_id, $token ) {
        global $wpdb;
        $rows = self::rows( $wpdb->prepare( 'SELECT * FROM ' . self::table( 'holds' ) . ' WHERE id = %s FOR UPDATE', $hold_id ) );
        if ( ! $rows || ! is_string( $token ) || ! hash_equals( $rows[0]['token_hash'], hash( 'sha256', $token ) ) ) {
            throw new TBZ_Platform_Error( 'hold', 'This seat hold was not found.', 404 );
        }
        return $rows[0];
    }

    private static function booking_json( $row ) {
        return array(
            'reference' => $row['reference'], 'showId' => $row['show_id'], 'seats' => json_decode( $row['seat_keys'], true ),
            'total' => (int) $row['total'], 'createdAt' => self::iso( $row['created_at'] ),
        );
    }

    public static function confirm_hold( $hold_id, $token ) {
        global $wpdb;
        return self::tx( function () use ( $wpdb, $hold_id, $token ) {
            $hold = self::lock_hold( $hold_id, $token );
            if ( 'confirmed' === $hold['state'] ) {
                // Idempotent retry: return the original booking.
                $existing = self::rows( $wpdb->prepare( 'SELECT * FROM ' . self::table( 'bookings' ) . ' WHERE hold_id = %s', $hold_id ) );
                return self::booking_json( $existing[0] );
            }
            $now = time();
            if ( 'active' !== $hold['state'] || (int) $hold['expires_at'] <= $now ) {
                throw new TBZ_Platform_Error( 'expired', 'Your seat hold ended. Please choose seats again.', 410 );
            }
            $keys = json_decode( $hold['seat_keys'], true );
            $in = self::in_list( $keys );
            $seats_table = self::table( 'show_seats' );
            $seats = self::rows( $wpdb->prepare(
                "SELECT seat_key, status, hold_id, price FROM $seats_table WHERE show_id = %s AND seat_key IN ($in) ORDER BY seat_key FOR UPDATE",
                $hold['show_id']
            ) );
            $total = 0;
            foreach ( $seats as $s ) {
                $total += (int) $s['price'];
                if ( 'held' !== $s['status'] || $s['hold_id'] !== $hold_id ) {
                    throw new TBZ_Platform_Error( 'expired', 'Your seat hold ended. Please choose seats again.', 410 );
                }
            }
            if ( count( $seats ) !== count( $keys ) ) {
                throw new TBZ_Platform_Error( 'expired', 'Your seat hold ended. Please choose seats again.', 410 );
            }
            $booking = array(
                'id' => wp_generate_uuid4(),
                'reference' => 'TBZ-' . strtoupper( bin2hex( random_bytes( 5 ) ) ),
                'hold_id' => $hold_id,
                'show_id' => $hold['show_id'],
                'seat_keys' => wp_json_encode( $keys ),
                'total' => $total,
                'created_at' => $now,
            );
            self::q( $wpdb->prepare(
                'INSERT INTO ' . self::table( 'bookings' ) . ' (id, reference, hold_id, show_id, seat_keys, total, created_at) VALUES (%s, %s, %s, %s, %s, %d, %d)',
                array_values( $booking )
            ) );
            self::q( $wpdb->prepare(
                "UPDATE $seats_table SET status = 'booked', booking_id = %s, hold_expires_at = NULL, version = version + 1
                  WHERE show_id = %s AND seat_key IN ($in)",
                $booking['id'], $hold['show_id']
            ) );
            self::q( $wpdb->prepare( 'UPDATE ' . self::table( 'holds' ) . " SET state = 'confirmed' WHERE id = %s", $hold_id ) );
            self::event( $hold['show_id'], $keys, 'confirm', $hold_id );
            return self::booking_json( $booking );
        } );
    }

    public static function release_hold( $hold_id, $token ) {
        global $wpdb;
        self::tx( function () use ( $wpdb, $hold_id, $token ) {
            $hold = self::lock_hold( $hold_id, $token );
            if ( 'active' !== $hold['state'] ) {
                return;
            }
            self::q( $wpdb->prepare(
                'UPDATE ' . self::table( 'show_seats' ) . " SET status = 'free', hold_id = NULL, hold_expires_at = NULL, version = version + 1
                  WHERE show_id = %s AND hold_id = %s AND status = 'held'",
                $hold['show_id'], $hold_id
            ) );
            self::q( $wpdb->prepare( 'UPDATE ' . self::table( 'holds' ) . " SET state = 'released' WHERE id = %s", $hold_id ) );
            self::event( $hold['show_id'], json_decode( $hold['seat_keys'], true ), 'release', $hold_id );
        } );
    }

    /* ------------------------------------------------------------------ catalogue reads */

    public static function list_states() {
        global $wpdb;
        $districts = self::rows(
            'SELECT district_id AS id, district AS name, state_id, COUNT(*) AS theatres FROM ' . self::table( 'theatres' ) .
            ' GROUP BY district_id, district, state_id ORDER BY district'
        );
        $out = array();
        foreach ( self::STATES as $id => $names ) {
            $list = array();
            foreach ( $districts as $d ) {
                if ( $d['state_id'] === $id ) {
                    $list[] = array( 'id' => $d['id'], 'name' => $d['name'], 'state_id' => $id, 'theatres' => (int) $d['theatres'] );
                }
            }
            $out[] = array( 'id' => $id, 'name' => $names[0], 'name_te' => $names[1], 'districts' => $list );
        }
        return $out;
    }

    public static function list_theatres( $state, $district, $q, $page ) {
        global $wpdb;
        $t = self::table( 'theatres' );
        // The conditions are constant SQL with placeholders; every value goes into $args and one prepare() call
        // (review T-031 L-1); the count and the page use the same conditions and values.
        $where = array( '1=1' );
        $args = array();
        if ( '' !== $state ) {
            $where[] = 't.state_id = %s';
            $args[] = $state;
        }
        if ( '' !== $district ) {
            $where[] = 't.district_id = %s';
            $args[] = $district;
        }
        $terms = preg_split( '/\s+/', self::lower( trim( $q ) ), -1, PREG_SPLIT_NO_EMPTY );
        foreach ( array_slice( $terms, 0, 6 ) as $term ) {
            $where[] = 't.search LIKE %s';
            $args[] = '%' . $wpdb->esc_like( $term ) . '%';
        }
        $filter = 'WHERE ' . implode( ' AND ', $where );
        $count = "SELECT COUNT(*) FROM $t t $filter";
        $total = (int) $wpdb->get_var( $args ? $wpdb->prepare( $count, $args ) : $count ); // no values: constant SQL
        $page = max( 0, $page );
        $rows = self::rows( $wpdb->prepare(
            "SELECT t.id, t.name, t.address, t.pin, t.demo, t.verified, t.locality, t.district, t.state, t.screens,
                    EXISTS (SELECT 1 FROM " . self::table( 'shows' ) . " sh WHERE sh.theatre_id = t.id AND sh.starts_at > %s) AS has_shows
               FROM $t t $filter ORDER BY t.demo DESC, has_shows DESC, t.name LIMIT %d OFFSET %d",
            array_merge( array( self::now_db() ), $args, array( self::PAGE_SIZE, $page * self::PAGE_SIZE ) )
        ) );
        $theatres = array();
        foreach ( $rows as $r ) {
            $theatres[] = array(
                'id' => $r['id'], 'name' => $r['name'], 'address' => self::nullable( $r['address'] ), 'pin' => self::nullable( $r['pin'] ),
                'demo' => (bool) $r['demo'], 'verified' => (bool) $r['verified'], 'locality' => $r['locality'], 'district' => $r['district'],
                'state' => $r['state'], 'screens' => (int) $r['screens'], 'has_shows' => (bool) $r['has_shows'],
            );
        }
        return array( 'total' => $total, 'page' => $page, 'pageSize' => self::PAGE_SIZE, 'theatres' => $theatres );
    }

    public static function get_theatre( $id ) {
        global $wpdb;
        $rows = self::rows( $wpdb->prepare( 'SELECT * FROM ' . self::table( 'theatres' ) . ' WHERE id = %s', $id ) );
        if ( ! $rows ) {
            return null;
        }
        $t = $rows[0];
        $screens = array();
        foreach ( self::rows( $wpdb->prepare( 'SELECT * FROM ' . self::table( 'screens' ) . ' WHERE theatre_id = %s ORDER BY name', $id ) ) as $s ) {
            $screens[] = array(
                'id' => $s['id'], 'name' => $s['name'], 'format' => $s['format'],
                'reported_capacity' => (int) $s['reported_capacity'] ? (int) $s['reported_capacity'] : null,
                'layout' => array( 'id' => $s['id'] . '-v1', 'version' => 1, 'illustrative' => true, 'capacity' => (int) $s['capacity'] ),
            );
        }
        $shows = array();
        foreach ( self::rows( $wpdb->prepare(
            'SELECT sh.id, sh.starts_at, sh.language, sh.format, sh.movie_id, sc.name AS screen FROM ' . self::table( 'shows' ) . ' sh
               JOIN ' . self::table( 'screens' ) . ' sc ON sc.id = sh.screen_id
              WHERE sh.theatre_id = %s AND sh.starts_at > %s ORDER BY sh.starts_at LIMIT 60',
            $id, self::now_db()
        ) ) as $s ) {
            $m = self::movie( $s['movie_id'] );
            $shows[] = array(
                'id' => $s['id'], 'starts_at' => self::iso_db( $s['starts_at'] ), 'language' => $s['language'], 'format' => $s['format'],
                'screen' => $s['screen'], 'movie_id' => $s['movie_id'], 'title' => $m ? $m['title'] : $s['movie_id'], 'certificate' => $m ? $m['certificate'] : null,
            );
        }
        return array(
            'id' => $t['id'], 'locality_id' => $t['district_id'] . '-' . self::slug( $t['locality'] ), 'name' => $t['name'],
            'address' => self::nullable( $t['address'] ), 'pin' => self::nullable( $t['pin'] ), 'status_note' => $t['status_note'],
            'sources' => json_decode( $t['sources'], true ), 'demo' => (bool) $t['demo'], 'verified' => (bool) $t['verified'],
            'locality' => $t['locality'], 'district' => $t['district'], 'state' => $t['state'],
            'screens' => $screens, 'shows' => $shows,
        );
    }

    private static function upcoming_counts() {
        global $wpdb;
        $counts = array();
        foreach ( self::rows( $wpdb->prepare(
            'SELECT movie_id, COUNT(*) AS n FROM ' . self::table( 'shows' ) . ' WHERE starts_at > %s GROUP BY movie_id', self::now_db()
        ) ) as $r ) {
            $counts[ $r['movie_id'] ] = (int) $r['n'];
        }
        return $counts;
    }

    public static function list_movies() {
        $counts = self::upcoming_counts();
        $out = array();
        foreach ( self::MOVIES as $m ) {
            $json = self::movie_json( $m );
            $json['upcoming_shows'] = $counts[ $m['id'] ] ?? 0;
            $out[] = $json;
        }
        usort( $out, function ( $a, $b ) {
            return $b['upcoming_shows'] <=> $a['upcoming_shows'] ?: strcmp( $a['title'], $b['title'] );
        } );
        return $out;
    }

    /** Seats taken (booked, blocked or held and not expired) per show. */
    private static function taken_counts( $show_ids ) {
        global $wpdb;
        if ( ! $show_ids ) {
            return array();
        }
        $counts = array();
        foreach ( self::rows( $wpdb->prepare(
            'SELECT show_id, COUNT(*) AS n FROM ' . self::table( 'show_seats' ) . ' WHERE show_id IN (' . self::in_list( $show_ids ) . ")
               AND (status IN ('booked', 'blocked') OR (status = 'held' AND hold_expires_at > %d)) GROUP BY show_id",
            time()
        ) ) as $r ) {
            $counts[ $r['show_id'] ] = (int) $r['n'];
        }
        return $counts;
    }

    public static function get_movie( $id ) {
        global $wpdb;
        $m = self::movie( $id );
        if ( ! $m ) {
            return null;
        }
        $rows = self::rows( $wpdb->prepare(
            'SELECT sh.id, sh.starts_at, sh.language, sh.format, sc.name AS screen, sc.capacity, t.id AS theatre_id, t.name AS theatre, t.locality, t.district
               FROM ' . self::table( 'shows' ) . ' sh JOIN ' . self::table( 'screens' ) . ' sc ON sc.id = sh.screen_id
               JOIN ' . self::table( 'theatres' ) . ' t ON t.id = sh.theatre_id
              WHERE sh.movie_id = %s AND sh.starts_at > %s ORDER BY sh.starts_at, t.name',
            $id, self::now_db()
        ) );
        $taken = self::taken_counts( array_column( $rows, 'id' ) );
        $shows = array();
        foreach ( $rows as $r ) {
            $shows[] = array(
                'id' => $r['id'], 'starts_at' => self::iso_db( $r['starts_at'] ), 'language' => $r['language'], 'format' => $r['format'],
                'screen' => $r['screen'], 'theatre_id' => $r['theatre_id'], 'theatre' => $r['theatre'], 'locality' => $r['locality'],
                'district' => $r['district'], 'capacity' => (int) $r['capacity'], 'free' => (int) $r['capacity'] - ( $taken[ $r['id'] ] ?? 0 ),
            );
        }
        $json = self::movie_json( $m );
        $json['shows'] = $shows;
        return $json;
    }

    public static function get_show( $id ) {
        global $wpdb;
        $rows = self::rows( $wpdb->prepare(
            'SELECT sh.*, sc.name AS screen, t.name AS theatre, t.address, t.locality FROM ' . self::table( 'shows' ) . ' sh
               JOIN ' . self::table( 'screens' ) . ' sc ON sc.id = sh.screen_id JOIN ' . self::table( 'theatres' ) . ' t ON t.id = sh.theatre_id
              WHERE sh.id = %s',
            $id
        ) );
        if ( ! $rows ) {
            return null;
        }
        $s = $rows[0];
        $m = self::movie( $s['movie_id'] );
        return array(
            'id' => $s['id'], 'movie_id' => $s['movie_id'], 'screen_id' => $s['screen_id'], 'layout_id' => $s['layout_id'],
            'starts_at' => self::iso_db( $s['starts_at'] ), 'language' => $s['language'], 'format' => $s['format'], 'demo' => true,
            'screen' => $s['screen'], 'theatre_id' => $s['theatre_id'], 'theatre' => $s['theatre'], 'address' => self::nullable( $s['address'] ),
            'locality' => $s['locality'], 'title' => $m['title'], 'title_te' => $m['title_te'], 'certificate' => $m['certificate'],
            'runtime_min' => $m['runtime_min'], 'poster_url' => null, 'backdrop_url' => null, 'trailer_url' => null,
            'layout' => self::layout( $s['layout_id'] ),
            'seats' => self::seat_status( $s ),
        );
    }

    /* ------------------------------------------------------------------ search (G-07) */

    /**
     * The search catalogue: demo films, every cinema, and upcoming shows with their cheapest seat price and free seat
     * count. Same shape as loadCatalog() in platform/api/src/search.ts.
     */
    public static function search_catalog() {
        global $wpdb;
        $films = array();
        foreach ( self::MOVIES as $m ) {
            $films[] = array( 'id' => $m['id'], 'title' => $m['title'], 'title_te' => $m['title_te'], 'language' => $m['language'], 'genres' => $m['genres'] );
        }
        $cinemas = array();
        foreach ( self::rows( 'SELECT id, name, search, locality, district, state, demo FROM ' . self::table( 'theatres' ) . ' ORDER BY id' ) as $r ) {
            $cinemas[] = array(
                'id' => $r['id'], 'name' => $r['name'], 'search' => $r['search'], 'locality' => $r['locality'], 'district' => $r['district'],
                'state' => $r['state'], 'demo' => (bool) $r['demo'],
            );
        }
        $rows = self::rows( $wpdb->prepare(
            'SELECT sh.id, sh.movie_id, sh.theatre_id, sh.starts_at, sh.language, sh.format, sh.layout_id, sc.capacity
               FROM ' . self::table( 'shows' ) . ' sh JOIN ' . self::table( 'screens' ) . ' sc ON sc.id = sh.screen_id
              WHERE sh.starts_at > %s ORDER BY sh.starts_at, sh.id',
            self::now_db()
        ) );
        $taken = self::taken_counts( array_column( $rows, 'id' ) );
        $min_price = array();
        $shows = array();
        foreach ( $rows as $r ) {
            if ( ! isset( $min_price[ $r['layout_id'] ] ) ) {
                $layout = self::layout( $r['layout_id'] );
                $min_price[ $r['layout_id'] ] = $layout ? (int) min( array_column( self::seat_prices( $layout ), 1 ) ) : 0;
            }
            $shows[] = array(
                'id' => $r['id'], 'movie_id' => $r['movie_id'], 'theatre_id' => $r['theatre_id'], 'starts_at' => self::iso_db( $r['starts_at'] ),
                'language' => $r['language'], 'format' => $r['format'], 'min_price' => $min_price[ $r['layout_id'] ],
                'free' => (int) $r['capacity'] - ( $taken[ $r['id'] ] ?? 0 ), 'layout_id' => $r['layout_id'],
            );
        }
        return array( 'films' => $films, 'cinemas' => $cinemas, 'shows' => $shows );
    }

    /** Longest block of free seats side by side per show, from live seat status. */
    private static function search_together( $catalog, $ids ) {
        $by_id = array();
        foreach ( $catalog['shows'] as $s ) {
            $by_id[ $s['id'] ] = $s;
        }
        $out = array();
        foreach ( $ids as $id ) {
            if ( ! isset( $by_id[ $id ] ) ) {
                continue;
            }
            $layout = self::layout( $by_id[ $id ]['layout_id'] );
            if ( ! $layout ) {
                continue;
            }
            $free = array();
            foreach ( self::seat_status( array( 'id' => $id, 'layout_id' => $by_id[ $id ]['layout_id'] ) ) as $seat ) {
                if ( 'free' === $seat['status'] ) {
                    $free[ $seat['seat_key'] ] = true;
                }
            }
            $out[ $id ] = TBZ_Platform_Search::max_together( $layout, $free );
        }
        return $out;
    }

    public static function search( $q, $now_ms = null ) {
        $now_ms = null === $now_ms ? (int) round( microtime( true ) * 1000 ) : $now_ms;
        $catalog = self::search_catalog();
        $prep = TBZ_Platform_Search::prepare( $catalog );
        $parsed = TBZ_Platform_Search::parse_query( $q, $catalog, $now_ms, $prep );
        $ids = TBZ_Platform_Search::together_candidates( $parsed, $catalog, $now_ms );
        if ( $ids ) {
            $mt = self::search_together( $catalog, $ids );
            foreach ( $catalog['shows'] as $i => $s ) {
                if ( isset( $mt[ $s['id'] ] ) ) {
                    $catalog['shows'][ $i ]['max_together'] = $mt[ $s['id'] ];
                }
            }
        }
        return TBZ_Platform_Search::search( $q, $catalog, $now_ms, $parsed, $prep );
    }

    /* ------------------------------------------------------------------ REST */

    public static function register_routes() {
        $public = '__return_true'; // fictional demo inventory; no personal data, no payment
        $routes = array(
            '/regions' => array( 'GET', 'r_regions' ),
            '/theatres' => array( 'GET', 'r_theatres' ),
            '/theatres/(?P<id>[A-Za-z0-9_.-]{1,64})' => array( 'GET', 'r_theatre' ),
            '/layouts/(?P<id>[A-Za-z0-9_.-]{1,100})' => array( 'GET', 'r_layout' ),
            '/movies' => array( 'GET', 'r_movies' ),
            '/search' => array( 'GET', 'r_search' ),
            '/movies/(?P<id>[A-Za-z0-9_.-]{1,64})' => array( 'GET', 'r_movie' ),
            '/shows/(?P<id>[A-Za-z0-9_.-]{1,120})' => array( 'GET', 'r_show' ),
            '/shows/(?P<id>[A-Za-z0-9_.-]{1,120})/seats' => array( 'GET', 'r_seats' ),
            '/holds' => array( 'POST', 'r_hold' ),
            '/holds/(?P<id>[A-Za-z0-9-]{1,64})/confirm' => array( 'POST', 'r_confirm' ),
            '/health' => array( 'GET', 'r_health' ),
        );
        foreach ( $routes as $path => $def ) {
            register_rest_route( self::NS, $path, array(
                'methods' => $def[0],
                'callback' => self::wrap( $def[1] ),
                'permission_callback' => $public,
            ) );
        }
        register_rest_route( self::NS, '/holds/(?P<id>[A-Za-z0-9-]{1,64})', array(
            'methods' => 'DELETE',
            'callback' => self::wrap( 'r_release' ),
            'permission_callback' => $public,
        ) );
    }

    private static function wrap( $method ) {
        return function ( WP_REST_Request $request ) use ( $method ) {
            if ( ! self::enabled() && 'r_health' !== $method ) {
                return self::json( array(
                    'error' => 'disabled',
                    'message' => 'The TBZ demo booking app is switched off on this site. An administrator can switch it on in Tools → TBZ Booking App.',
                ), 403, 'no-store' );
            }
            try {
                if ( ! self::ready() ) {
                    throw new TBZ_Platform_Error( 'unavailable', 'The booking service is being set up. Please try again in a minute.', 503, null, self::RETRY_AFTER );
                }
                if ( isset( self::WRITE_ROUTES[ $method ] ) ) {
                    self::rate_limit( self::WRITE_ROUTES[ $method ] );
                }
                self::ensure_shows();
                return call_user_func( array( self::class, $method ), $request );
            } catch ( TBZ_Platform_Error $e ) {
                $body = array( 'error' => $e->error, 'message' => $e->getMessage() );
                if ( null !== $e->detail ) {
                    $body['detail'] = $e->detail;
                }
                $response = self::json( $body, $e->status, 'no-store' );
                if ( null !== $e->retry_after ) {
                    $response->header( 'Retry-After', (string) (int) $e->retry_after );
                }
                return $response;
            } catch ( Throwable $e ) {
                error_log( 'TBZ v2: ' . $e->getMessage() ); // phpcs:ignore
                return self::json( array( 'error' => 'unavailable', 'message' => 'The booking service is busy. Please try again.' ), 503, 'no-store' );
            }
        };
    }

    /**
     * The client address for rate limiting: REMOTE_ADDR only. Behind a trusted reverse proxy or CDN, a site can
     * return the real visitor address with the filter tbz_v2_client_ip (X-Forwarded-For is never trusted by default).
     */
    public static function client_ip() {
        $ip = isset( $_SERVER['REMOTE_ADDR'] ) ? (string) wp_unslash( $_SERVER['REMOTE_ADDR'] ) : '';
        $ip = (string) apply_filters( 'tbz_v2_client_ip', $ip );
        return filter_var( $ip, FILTER_VALIDATE_IP ) ? $ip : 'unknown';
    }

    /**
     * Fixed-window limit per client IP and action (review T-031 M-1): at most RATE_LIMITS[$action] requests per
     * RATE_WINDOW seconds, then 429 rate_limited with Retry-After. One atomic upsert per request; the IP is stored
     * only as a keyed hash. Filters: tbz_v2_rate_limit ($limit, $action, $ip; 0 = no limit), tbz_v2_rate_window.
     */
    private static function rate_limit( $action ) {
        global $wpdb;
        $ip = self::client_ip();
        $limit = (int) apply_filters( 'tbz_v2_rate_limit', self::RATE_LIMITS[ $action ], $action, $ip );
        if ( $limit <= 0 ) {
            return;
        }
        $window = max( 1, (int) apply_filters( 'tbz_v2_rate_window', self::RATE_WINDOW, $action ) );
        $bucket = $action . ':' . hash_hmac( 'sha256', $ip, wp_salt( 'nonce' ) );
        $now = time();
        $table = self::table( 'rate' );
        self::q( $wpdb->prepare(
            "INSERT INTO $table (bucket, hits, expires_at) VALUES (%s, 1, %d)
             ON DUPLICATE KEY UPDATE hits = IF(expires_at <= %d, 1, hits + 1), expires_at = IF(expires_at <= %d, %d, expires_at)",
            $bucket, $now + $window, $now, $now, $now + $window
        ) );
        $row = self::rows( $wpdb->prepare( "SELECT hits, expires_at FROM $table WHERE bucket = %s", $bucket ) );
        if ( $row && (int) $row[0]['hits'] > $limit ) {
            throw new TBZ_Platform_Error(
                'rate_limited', 'Too many requests from this device. Please wait a moment and try again.', 429,
                array( 'limit' => $limit, 'window' => $window ), max( 1, (int) $row[0]['expires_at'] - $now )
            );
        }
    }

    private static function json( $data, $status = 200, $cache = null ) {
        $response = new WP_REST_Response( $data, $status );
        if ( $cache ) {
            $response->header( 'Cache-Control', $cache );
        }
        $response->header( 'X-TBZ-Demo', 'fictional inventory, no payment' );
        return $response;
    }

    private static function not_found( $error, $message ) {
        return self::json( array( 'error' => $error, 'message' => $message ), 404, 'no-store' );
    }

    public static function r_health() {
        return self::json( array( 'ok' => true, 'demo' => true, 'enabled' => self::enabled() ), 200, 'no-store' );
    }

    public static function r_regions() {
        return self::json( array( 'states' => self::list_states() ), 200, 'public, max-age=300' );
    }

    public static function r_theatres( WP_REST_Request $r ) {
        $str = function ( $v ) {
            return is_string( $v ) ? substr( $v, 0, 100 ) : '';
        };
        return self::json(
            self::list_theatres( $str( $r->get_param( 'state' ) ), $str( $r->get_param( 'district' ) ), $str( $r->get_param( 'q' ) ), (int) $r->get_param( 'page' ) ),
            200, 'no-store'
        );
    }

    public static function r_theatre( WP_REST_Request $r ) {
        $theatre = self::get_theatre( $r['id'] );
        return $theatre ? self::json( $theatre, 200, 'no-store' ) : self::not_found( 'theatre', 'Theatre not found.' );
    }

    public static function r_layout( WP_REST_Request $r ) {
        $layout = self::layout( $r['id'] );
        return $layout ? self::json( $layout, 200, 'public, max-age=300' ) : self::not_found( 'layout', 'Layout not found.' );
    }

    public static function r_movies() {
        return self::json( array( 'movies' => self::list_movies() ), 200, 'no-store' );
    }

    public static function r_search( WP_REST_Request $r ) {
        $q = $r->get_param( 'q' );
        $q = is_string( $q ) ? $q : '';
        if ( mb_strlen( $q, 'UTF-8' ) > 200 ) {
            throw self::bad_request( 'q must be at most 200 characters' );
        }
        return self::json( self::search( $q ), 200, 'no-store' );
    }

    public static function r_movie( WP_REST_Request $r ) {
        $movie = self::get_movie( $r['id'] );
        return $movie ? self::json( $movie, 200, 'no-store' ) : self::not_found( 'movie', 'Movie not found.' );
    }

    public static function r_show( WP_REST_Request $r ) {
        $show = self::get_show( $r['id'] );
        return $show ? self::json( $show, 200, 'no-store' ) : self::not_found( 'show', 'Show not found.' );
    }

    public static function r_seats( WP_REST_Request $r ) {
        $show = self::get_show_row( $r['id'] );
        return $show ? self::json( array( 'seats' => self::seat_status( $show ) ), 200, 'no-store' ) : self::not_found( 'show', 'Show not found.' );
    }

    private static function bad_request( $message ) {
        return new TBZ_Platform_Error( 'request', $message, 400 );
    }

    public static function r_hold( WP_REST_Request $r ) {
        $body = $r->get_json_params();
        if ( ! is_array( $body ) || ! isset( $body['showId'], $body['seats'] ) || array_diff( array_keys( $body ), array( 'showId', 'seats' ) ) ) {
            throw self::bad_request( 'body must have showId and seats only' );
        }
        if ( ! is_string( $body['showId'] ) || strlen( $body['showId'] ) > 80 || ! is_array( $body['seats'] ) || count( $body['seats'] ) > 20
            || array_values( $body['seats'] ) !== $body['seats'] ) {
            throw self::bad_request( 'showId must be a string and seats a list of up to 20 seat keys' );
        }
        foreach ( $body['seats'] as $seat ) {
            if ( ! is_string( $seat ) || strlen( $seat ) > 12 ) {
                throw self::bad_request( 'each seat must be a string of up to 12 characters' );
            }
        }
        return self::json( self::hold_seats( $body['showId'], $body['seats'] ), 201, 'no-store' );
    }

    public static function r_confirm( WP_REST_Request $r ) {
        $body = $r->get_json_params();
        if ( ! is_array( $body ) || ! isset( $body['token'] ) || ! is_string( $body['token'] ) || strlen( $body['token'] ) > 100 ) {
            throw self::bad_request( 'body must have token' );
        }
        return self::json( self::confirm_hold( $r['id'], $body['token'] ), 200, 'no-store' );
    }

    public static function r_release( WP_REST_Request $r ) {
        self::release_hold( $r['id'], (string) $r->get_header( 'x_tbz_hold_token' ) );
        return self::json( null, 204, 'no-store' );
    }

    /** Counts for the admin page. */
    public static function stats() {
        global $wpdb;
        if ( ! self::ready() ) {
            return null;
        }
        $now = self::now_db();
        return array(
            'theatres' => (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . self::table( 'theatres' ) ),
            'screens' => (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . self::table( 'screens' ) ),
            'upcoming_shows' => (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::table( 'shows' ) . ' WHERE starts_at > %s', $now ) ),
            'bookings' => (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . self::table( 'bookings' ) ),
            'active_holds' => (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::table( 'holds' ) . " WHERE state = 'active' AND expires_at > %d", time() ) ),
            'shows_through' => get_option( 'tbz_v2_shows_through' ),
        );
    }
}
