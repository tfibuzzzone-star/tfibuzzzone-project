<?php

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

final class TBZ_Layout_Library {
    const PAGE = 'tbz-seating-charts';
    const CAPABILITY = 'manage_options';

    public static function register() {
        add_management_page( 'TBZ Seating Charts', 'TBZ Seating Charts', self::CAPABILITY, self::PAGE, array( self::class, 'render' ) );
    }

    public static function assets( $hook ) {
        if ( 'tools_page_' . self::PAGE === $hook ) {
            self::checkout_assets( (bool) TBZ_Pilot_Rehearsal::selected_id() );
        }
    }

    public static function checkout_assets( $rehearsal = true ) {
        wp_enqueue_style( 'tbz-layout-review', plugins_url( 'assets/layout-review.css', dirname( __DIR__ ) . '/tbz-booking.php' ), array(), '0.5.0' );
        if ( $rehearsal ) {
            wp_enqueue_script( 'tbz-pilot-rehearsal', plugins_url( 'assets/pilot-rehearsal.js', dirname( __DIR__ ) . '/tbz-booking.php' ), array(), '0.7.10', true );
        }
    }

    public static function handle() {
        self::authorize();
        check_admin_referer( 'tbz_layout_write' );
        $intent = sanitize_key( self::input( 'layout_action' ) );
        $target = 0;
        try {
            self::table();
            if ( 'import' === $intent ) {
                $target = self::import();
            } elseif ( 'approve' === $intent ) {
                $target = absint( self::input( 'layout_id' ) );
                self::approve( $target );
            } elseif ( 'pilot_show' === $intent ) {
                $target = absint( self::input( 'layout_id' ) );
                self::create_pilot_show( $target );
            } else {
                throw new InvalidArgumentException( 'Choose a seating chart action.' );
            }
        } catch ( InvalidArgumentException $error ) {
            self::redirect( $target, $error->getMessage(), false );
        } catch ( RuntimeException $error ) {
            self::redirect( $target, 'The seating chart could not be saved. Try again.', false );
        }

        $messages = array(
            'approve' => 'Approved layout version saved.',
            'import' => 'Draft layout is ready for review.',
            'pilot_show' => 'Pilot show draft saved.',
        );
        self::redirect( $target, $messages[ $intent ], true );
    }

    public static function download() {
        self::authorize();
        global $wpdb;

        $id = isset( $_GET['layout'] ) && is_scalar( $_GET['layout'] ) ? absint( $_GET['layout'] ) : 0;
        check_admin_referer( 'tbz_layout_download_' . $id );
        $table = self::table();
        $original = $wpdb->get_var( $wpdb->prepare( "SELECT original_csv FROM `{$table}` WHERE id = %d", $id ) );
        if ( ! is_string( $original ) ) {
            wp_die( 'Seating chart not found.', '', array( 'response' => 404 ) );
        }

        nocache_headers();
        // A text attachment preserves the original and does not invite spreadsheet formula evaluation.
        header( 'Content-Type: text/plain; charset=UTF-8' );
        header( 'Content-Disposition: attachment; filename="tbz-seating-chart-' . $id . '.csv.txt"' );
        echo $original; // Exact source bytes are required for review.
        exit;
    }

    public static function render() {
        self::authorize();
        $id = isset( $_GET['layout'] ) && is_scalar( $_GET['layout'] ) ? absint( $_GET['layout'] ) : 0;
        $flash = get_transient( self::notice_key() );
        if ( is_array( $flash ) ) {
            delete_transient( self::notice_key() );
        }
        echo '<div class="wrap tbz-layout-admin"><h1>TBZ Seating Charts</h1>';
        if ( is_array( $flash ) ) {
            printf( '<div class="notice notice-%s"><p>%s</p></div>', $flash['success'] ? 'success' : 'error', esc_html( $flash['message'] ) );
        }

        try {
            $table = self::table();
            if ( TBZ_Pilot_Rehearsal::selected_id() ) {
                TBZ_Pilot_Rehearsal::render( TBZ_Pilot_Rehearsal::selected_id() );
            } elseif ( $id ) {
                self::render_layout( self::find( $id, $table ) );
            } else {
                self::render_index( $table );
            }
        } catch ( RuntimeException $error ) {
            echo '<div class="notice notice-error"><p>The seating chart library is temporarily unavailable.</p></div>';
        }

        echo '</div>';
    }

    private static function import() {
        global $wpdb;

        $venue_id = sanitize_text_field( self::input( 'venue_id' ) );
        $venue = self::venue( $venue_id );
        $screen_id = sanitize_text_field( self::input( 'screen_id' ) );
        $screen_name = sanitize_text_field( self::input( 'screen_name' ) );
        $effective = self::date( self::input( 'effective_on' ), 'Enter a valid layout effective date.' );
        $source_date = self::date( self::input( 'source_date' ), 'Enter the date of the operator chart.' );
        $source = sanitize_textarea_field( self::input( 'source_reference' ) );
        $lane = sanitize_key( self::input( 'layout_lane' ) );
        $licensed = self::input( 'licensed_capacity' );
        $orientation = sanitize_text_field( self::input( 'orientation' ) );

        if ( ! $venue ) {
            throw new InvalidArgumentException( 'Select an ID from the TBZ theatre directory.' );
        }
        if ( ! preg_match( '/\A[A-Za-z0-9][A-Za-z0-9._-]{0,79}\z/', $screen_id ) || '' === $screen_name || strlen( $screen_name ) > 160 ) {
            throw new InvalidArgumentException( 'Use a stable operator screen ID and a display name.' );
        }
        if ( '' === $source || strlen( $source ) > 1000 || '' === $orientation || strlen( $orientation ) > 240 ) {
            throw new InvalidArgumentException( 'Add a short source reference and explain how the layout is oriented.' );
        }
        if ( ! in_array( $lane, array( 'test', 'operator' ), true ) ) {
            throw new InvalidArgumentException( 'Choose a fictional test or operator-supplied chart.' );
        }
        if ( '' !== $licensed && ( ! ctype_digit( $licensed ) || (int) $licensed < 1 || (int) $licensed > 99999 ) ) {
            throw new InvalidArgumentException( 'Licensed capacity must be a whole number up to 99999.' );
        }

        $file = $_FILES['chart'] ?? null;
        if ( ! is_array( $file ) || UPLOAD_ERR_OK !== ( $file['error'] ?? null )
            || ! isset( $file['tmp_name'] ) || ! is_string( $file['tmp_name'] ) || ! is_uploaded_file( $file['tmp_name'] ) ) {
            throw new InvalidArgumentException( 'Choose a CSV file to import.' );
        }

        $original = file_get_contents( $file['tmp_name'], false, null, 0, TBZ_Layout_CSV::MAX_BYTES + 1 );
        $parsed = TBZ_Layout_CSV::parse( $original );
        $table = self::table();
        $window_key = hash( 'sha256', implode( '|', array( $lane, $venue_id, strtolower( $screen_id ), $effective ) ) );
        $checksum = hash( 'sha256', $original );
        $version_inputs = array( $window_key, $checksum, $screen_name, $source_date, $source, $orientation, $licensed );
        $measurements = TBZ_Auditorium_Measurements::upload( $parsed );
        if ( $measurements ) {
            if ( 'operator' !== $lane ) {
                throw new InvalidArgumentException( 'Attach auditorium measurements to an operator-supplied chart.' );
            }
            $parsed['measurements'] = $measurements;
            $version_inputs[] = $measurements;
        }
        $version_key = hash( 'sha256', wp_json_encode( $version_inputs ) );
        $geometry = wp_json_encode( $parsed, JSON_UNESCAPED_UNICODE );

        if ( false === $geometry ) {
            throw new RuntimeException( 'Chart encoding failed.' );
        }

        // Identical submissions reuse one draft. Revised drafts preserve the originally submitted chart.
        $previous_errors = $wpdb->suppress_errors( true );
        try {
            $saved = $wpdb->insert( $table, array(
                'version_key' => $version_key,
                'window_key' => $window_key,
                'checksum' => $checksum,
                'venue_id' => $venue_id,
                'venue_name' => $venue['name'],
                'screen_id' => $screen_id,
                'screen_name' => $screen_name,
                'lane' => $lane,
                'effective_on' => $effective,
                'source_date' => $source_date,
                'source_reference' => $source,
                'orientation' => $orientation,
                'licensed_capacity' => '' !== $licensed ? (int) $licensed : null,
                'seat_count' => $parsed['seat_count'],
                'wheelchair_count' => $parsed['wheelchair_count'],
                'geometry_json' => $geometry,
                'original_csv' => $original,
                'created_by' => get_current_user_id(),
                'created_at' => current_time( 'mysql', true ),
            ) );
        } finally {
            $wpdb->suppress_errors( $previous_errors );
        }

        if ( false !== $saved ) {
            return (int) $wpdb->insert_id;
        }

        $existing = $wpdb->get_row( $wpdb->prepare( "SELECT id, checksum FROM `{$table}` WHERE version_key = %s", $version_key ), ARRAY_A );
        if ( ! $existing ) {
            throw new RuntimeException( 'Chart write failed.' );
        }
        return (int) $existing['id'];
    }

    private static function approve( $id ) {
        global $wpdb;
        $table = self::table();
        $layout = self::find( $id, $table );
        if ( ! $layout ) {
            throw new InvalidArgumentException( 'Seating chart not found.' );
        }
        if ( null !== $layout['approved_at'] ) {
            return;
        }
        if ( 'yes' !== self::input( 'checked_source' ) ) {
            throw new InvalidArgumentException( 'Confirm that you compared the layout, printed labels and aisles against its source.' );
        }

        $geometry = json_decode( $layout['geometry_json'], true );
        if ( isset( $geometry['measurements'] ) && 'yes' !== self::input( 'checked_measurements' ) ) {
            throw new InvalidArgumentException( 'Confirm that you checked the auditorium measurements against the operator source.' );
        }

        $notes = sanitize_textarea_field( self::input( 'review_notes' ) );
        if ( strlen( $notes ) > 2000 ) {
            throw new InvalidArgumentException( 'Keep review notes under 2,000 bytes.' );
        }
        if ( 'operator' === $layout['lane'] && ( ! $layout['licensed_capacity'] || self::capacity_discrepancy( $layout ) ) && '' === $notes ) {
            throw new InvalidArgumentException( 'Explain how the licensed capacity was reconciled or why it is unavailable.' );
        }

        $previous_errors = $wpdb->suppress_errors( true );
        try {
            $count = $wpdb->query( $wpdb->prepare(
                "UPDATE `{$table}` SET approved_key = window_key, approved_by = %d, approved_at = %s, review_notes = %s
                 WHERE id = %d AND approved_at IS NULL",
                get_current_user_id(), current_time( 'mysql', true ), $notes, $id
            ) );
        } finally {
            $wpdb->suppress_errors( $previous_errors );
        }
        if ( false === $count ) {
            $other = $wpdb->get_var( $wpdb->prepare(
                "SELECT id FROM `{$table}` WHERE approved_key = %s AND id <> %d",
                $layout['window_key'], $id
            ) );
            if ( $other ) {
                throw new InvalidArgumentException( 'Another version is already approved for this screen and effective date.' );
            }
            throw new RuntimeException( 'Chart approval failed.' );
        }
    }

    private static function create_pilot_show( $id ) {
        global $wpdb;
        $layouts = self::table();
        $layout = self::find( $id, $layouts );
        if ( ! $layout || 'operator' !== $layout['lane'] || ! $layout['approved_at'] ) {
            throw new InvalidArgumentException( 'Choose an approved operator-supplied chart for the pilot show.' );
        }

        $title = sanitize_text_field( self::input( 'film_title' ) );
        $operator_show = sanitize_text_field( self::input( 'operator_show' ) );
        $date = self::date( self::input( 'show_date' ), 'Enter a valid pilot show date.' );
        $clock = self::input( 'show_time' );
        $price = self::input( 'show_price' );
        if ( '' === $title || strlen( $title ) > 240 || '' === $operator_show || strlen( $operator_show ) > 128 ) {
            throw new InvalidArgumentException( 'Enter the film title and the operator’s show reference.' );
        }
        if ( ! preg_match( '/\A(?:[01][0-9]|2[0-3]):[0-5][0-9]\z/', $clock ) ) {
            throw new InvalidArgumentException( 'Enter a local showtime in India Standard Time.' );
        }
        if ( ! preg_match( '/\A[0-9]{1,5}(?:\.[0-9]{1,2})?\z/', $price ) ) {
            throw new InvalidArgumentException( 'Enter a test price in rupees with up to two decimal places.' );
        }

        $effective_id = $wpdb->get_var( $wpdb->prepare(
            "SELECT id FROM `{$layouts}` WHERE venue_id = %s AND LOWER(screen_id) = %s AND lane = 'operator'
             AND approved_at IS NOT NULL AND effective_on <= %s ORDER BY effective_on DESC LIMIT 1",
            $layout['venue_id'], strtolower( $layout['screen_id'] ), $date
        ) );
        if ( $id !== (int) $effective_id ) {
            throw new InvalidArgumentException( 'Use the approved layout that is effective on this show date.' );
        }

        $table = self::pilot_table();
        $key = hash( 'sha256', implode( '|', array( $layout['venue_id'], strtolower( $layout['screen_id'] ), $operator_show ) ) );
        $show_time = new DateTimeImmutable( $date . ' ' . $clock, new DateTimeZone( 'Asia/Kolkata' ) );
        $utc = $show_time->setTimezone( new DateTimeZone( 'UTC' ) )->format( 'Y-m-d H:i:s' );
        list( $rupees, $paise ) = array_pad( explode( '.', $price, 2 ), 2, '' );
        $price_paise = 100 * (int) $rupees + (int) str_pad( $paise, 2, '0', STR_PAD_RIGHT );
        $previous_errors = $wpdb->suppress_errors( true );
        try {
            $saved = $wpdb->insert( $table, array(
                'show_key' => $key,
                'layout_id' => $id,
                'operator_show' => $operator_show,
                'film_title' => $title,
                'starts_utc' => $utc,
                'price_paise' => $price_paise,
                'created_by' => get_current_user_id(),
                'created_at' => current_time( 'mysql', true ),
            ) );
        } finally {
            $wpdb->suppress_errors( $previous_errors );
        }
        if ( false === $saved ) {
            $existing = $wpdb->get_row( $wpdb->prepare(
                "SELECT layout_id, film_title, starts_utc, price_paise FROM `{$table}` WHERE show_key = %s",
                $key
            ), ARRAY_A );
            if ( ! $existing ) {
                throw new RuntimeException( 'Pilot show draft could not be saved.' );
            }
            if ( $id !== (int) $existing['layout_id'] || $title !== $existing['film_title']
                || $utc !== $existing['starts_utc'] || $price_paise !== (int) $existing['price_paise'] ) {
                throw new InvalidArgumentException( 'That operator show reference is already saved with different show details.' );
            }
        }
    }

    private static function pilot_table() {
        global $wpdb;
        $table = $wpdb->prefix . 'tbz_pilot_shows';
        if ( '1' === get_option( 'tbz_pilot_show_schema' ) ) {
            return $table;
        }
        $collation = $wpdb->get_charset_collate();
        $created = $wpdb->query(
            "CREATE TABLE IF NOT EXISTS `{$table}` (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                show_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                layout_id BIGINT UNSIGNED NOT NULL,
                operator_show VARCHAR(128) NOT NULL,
                film_title TEXT NOT NULL,
                starts_utc DATETIME NOT NULL,
                price_paise INT UNSIGNED NOT NULL,
                created_by BIGINT UNSIGNED NOT NULL,
                created_at DATETIME NOT NULL,
                PRIMARY KEY (id),
                UNIQUE KEY show_key (show_key),
                KEY layout_start (layout_id, starts_utc)
            ) ENGINE=InnoDB {$collation}"
        );
        if ( false === $created ) {
            throw new RuntimeException( 'Pilot show storage could not be initialized.' );
        }
        update_option( 'tbz_pilot_show_schema', '1', false );
        return $table;
    }

    private static function date( $value, $error ) {
        if ( ! preg_match( '/\A(\d{4})-(\d{2})-(\d{2})\z/', $value, $parts )
            || (int) $parts[1] < 1900 || ! checkdate( (int) $parts[2], (int) $parts[3], (int) $parts[1] ) ) {
            throw new InvalidArgumentException( $error );
        }
        return $value;
    }

    private static function venue( $id ) {
        foreach ( self::directory() as $venue ) {
            if ( $venue['id'] === $id ) {
                return $venue;
            }
        }
        return null;
    }

    private static function directory() {
        // The public directory and the intake selector use the same generated source.
        $script = file_get_contents( __DIR__ . '/../assets/directory.js' );
        $prefix = 'window.tbzDirectory = ';
        if ( ! is_string( $script ) || 0 !== strpos( $script, $prefix ) ) {
            throw new RuntimeException( 'The venue directory could not be read.' );
        }
        $decoded = json_decode( rtrim( substr( $script, strlen( $prefix ) ), ";\r\n" ), true );
        if ( ! isset( $decoded['venues'] ) || ! is_array( $decoded['venues'] ) ) {
            throw new RuntimeException( 'The venue directory has an invalid format.' );
        }
        return $decoded['venues'];
    }

    private static function table() {
        global $wpdb;
        $table = $wpdb->prefix . 'tbz_layout_versions';
        if ( '1' === get_option( 'tbz_layout_schema' ) ) {
            return $table;
        }

        $collation = $wpdb->get_charset_collate();
        $created = $wpdb->query(
            "CREATE TABLE IF NOT EXISTS `{$table}` (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                version_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                window_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                approved_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
                checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                venue_id VARCHAR(120) NOT NULL,
                venue_name TEXT NOT NULL,
                screen_id VARCHAR(80) NOT NULL,
                screen_name VARCHAR(160) NOT NULL,
                lane VARCHAR(12) NOT NULL,
                effective_on DATE NOT NULL,
                source_date DATE NOT NULL,
                source_reference TEXT NOT NULL,
                orientation TEXT NOT NULL,
                licensed_capacity INT UNSIGNED DEFAULT NULL,
                seat_count INT UNSIGNED NOT NULL,
                wheelchair_count INT UNSIGNED NOT NULL,
                geometry_json LONGTEXT NOT NULL,
                original_csv LONGBLOB NOT NULL,
                created_by BIGINT UNSIGNED NOT NULL,
                created_at DATETIME NOT NULL,
                approved_by BIGINT UNSIGNED DEFAULT NULL,
                approved_at DATETIME DEFAULT NULL,
                review_notes TEXT DEFAULT NULL,
                PRIMARY KEY (id),
                UNIQUE KEY version_key (version_key),
                UNIQUE KEY approved_key (approved_key)
            ) ENGINE=InnoDB {$collation}"
        );

        if ( false === $created ) {
            throw new RuntimeException( 'Chart storage could not be initialized.' );
        }
        update_option( 'tbz_layout_schema', '1', false );
        return $table;
    }

    private static function find( $id, $table ) {
        global $wpdb;
        return $wpdb->get_row( $wpdb->prepare(
            "SELECT id, window_key, venue_id, venue_name, screen_id, screen_name, lane, effective_on, source_date, source_reference, orientation,
                    licensed_capacity, seat_count, wheelchair_count, geometry_json, created_by, created_at, approved_by, approved_at, review_notes
             FROM `{$table}` WHERE id = %d",
            $id
        ), ARRAY_A );
    }

    private static function capacity_discrepancy( array $layout ) {
        return $layout['licensed_capacity'] && (int) $layout['licensed_capacity'] !== (int) $layout['seat_count'];
    }

    private static function input( $name ) {
        return isset( $_POST[ $name ] ) && is_string( $_POST[ $name ] ) ? trim( wp_unslash( $_POST[ $name ] ) ) : '';
    }

    private static function url( $id = 0 ) {
        $args = array( 'page' => self::PAGE );
        if ( $id ) {
            $args['layout'] = $id;
        }
        return add_query_arg( $args, admin_url( 'tools.php' ) );
    }

    private static function notice_key() {
        return 'tbz_layout_notice_' . get_current_user_id();
    }

    private static function redirect( $target, $message, $success ) {
        set_transient( self::notice_key(), array( 'message' => $message, 'success' => $success ), MINUTE_IN_SECONDS );
        wp_safe_redirect( self::url( $target ) );
        exit;
    }

    private static function authorize() {
        if ( ! current_user_can( self::CAPABILITY ) ) {
            wp_die( 'An administrator account is required to manage seating charts.', '', array( 'response' => 403 ) );
        }
    }

    private static function render_index( $table ) {
        global $wpdb;
        $page = isset( $_GET['chart_page'] ) && is_scalar( $_GET['chart_page'] ) ? min( 100000, max( 1, absint( $_GET['chart_page'] ) ) ) : 1;
        $rows = $wpdb->get_results( $wpdb->prepare(
            "SELECT id, venue_name, screen_name, lane, effective_on, approved_at FROM `{$table}` ORDER BY id DESC LIMIT 26 OFFSET %d",
            ( $page - 1 ) * 25
        ), ARRAY_A );
        $directory = self::directory();
        ?>
        <p>Import an operator seating chart as a draft, then review and approve that dated version. Approved versions stay available for reference. Ticket sales require a separate inventory connection.</p>
        <h2>Import a chart</h2>
        <form method="post" enctype="multipart/form-data" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="tbz-layout-form">
            <input type="hidden" name="action" value="tbz_layout_write">
            <input type="hidden" name="layout_action" value="import">
            <?php wp_nonce_field( 'tbz_layout_write' ); ?>
            <label>Venue ID <input name="venue_id" list="tbz-layout-venues" required maxlength="120"></label>
            <datalist id="tbz-layout-venues">
                <?php foreach ( $directory as $venue ) : ?>
                    <option value="<?php echo esc_attr( $venue['id'] ); ?>"><?php echo esc_html( $venue['name'] . ' · ' . $venue['city'] . ', ' . $venue['state'] ); ?></option>
                <?php endforeach; ?>
            </datalist>
            <label>Operator screen ID <input name="screen_id" required maxlength="80"><span>Reuse the same ID for later versions of this room.</span></label>
            <label>Screen name <input name="screen_name" required maxlength="160"></label>
            <label>Layout effective date <input name="effective_on" type="date" required></label>
            <label>Source chart date <input name="source_date" type="date" required></label>
            <label>Chart type
                <select name="layout_lane"><option value="test">Fictional test data</option><option value="operator">Operator-supplied chart</option></select>
            </label>
            <label>Licensed capacity <input name="licensed_capacity" type="number" min="1" max="99999"></label>
            <label>Screen orientation <input name="orientation" required maxlength="240" placeholder="e.g. Rows ordered from the screen toward the back"></label>
            <label>Source reference <textarea name="source_reference" required maxlength="1000" rows="2" placeholder="Identify the operator export or privately stored original chart"></textarea></label>
            <label>Auditorium measurements JSON (optional) <input name="measurements" type="file" accept=".json,application/json"><span>Attach measurements from the operator for marked seats and the screen.</span></label>
            <label>Seating chart CSV <input name="chart" type="file" accept=".csv,text/csv" required><span>UTF-8 file, maximum 1 MB.</span></label>
            <details><summary>CSV header and import format</summary><code><?php echo esc_html( TBZ_Layout_CSV::header() ); ?></code><p>Use one row per seat, wheelchair space or gap. Use the printed labels and positive section, row, group and position order. Supported kinds are standard, premium, recliner, companion, wheelchair and gap. Set aisle_before_row to yes or no.</p></details>
            <?php submit_button( 'Save draft layout' ); ?>
        </form>
        <h2>Saved layouts</h2>
        <table class="widefat striped">
            <thead><tr><th>Venue and screen</th><th>Effective date</th><th>Chart type</th><th>Status</th></tr></thead>
            <tbody>
            <?php if ( ! $rows ) : ?>
                <tr><td colspan="4">No layouts are saved on this page.</td></tr>
            <?php endif; ?>
            <?php foreach ( array_slice( $rows, 0, 25 ) as $row ) : ?>
                <tr>
                    <td><a href="<?php echo esc_url( self::url( (int) $row['id'] ) ); ?>"><?php echo esc_html( $row['venue_name'] . ' · ' . $row['screen_name'] ); ?></a></td>
                    <td><?php echo esc_html( $row['effective_on'] ); ?></td>
                    <td><?php echo 'test' === $row['lane'] ? 'Fictional test' : 'Operator-supplied'; ?></td>
                    <td><?php echo null === $row['approved_at'] ? 'Draft' : 'Approved'; ?></td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <?php if ( $page > 1 ) : ?>
            <a class="button" href="<?php echo esc_url( add_query_arg( 'chart_page', $page - 1, self::url() ) ); ?>">Previous layouts</a>
        <?php endif; ?>
        <?php if ( count( $rows ) > 25 ) : ?>
            <a class="button" href="<?php echo esc_url( add_query_arg( 'chart_page', $page + 1, self::url() ) ); ?>">Next layouts</a>
        <?php endif;
    }

    private static function render_layout( $layout ) {
        echo '<p><a href="' . esc_url( self::url() ) . '">All seating charts</a></p>';
        if ( ! $layout ) {
            echo '<p>Seating chart not found.</p>';
            return;
        }
        $geometry = json_decode( $layout['geometry_json'], true );
        $download = wp_nonce_url( add_query_arg( array(
            'action' => 'tbz_layout_source',
            'layout' => (int) $layout['id'],
        ), admin_url( 'admin-post.php' ) ), 'tbz_layout_download_' . (int) $layout['id'] );
        $approver = $layout['approved_by'] ? get_userdata( (int) $layout['approved_by'] ) : false;
        ?>
        <h2><?php echo esc_html( $layout['venue_name'] . ' · ' . $layout['screen_name'] ); ?></h2>
        <p><strong><?php echo 'test' === $layout['lane'] ? 'Fictional test data' : 'Operator-supplied chart'; ?> · <?php echo $layout['approved_at'] ? 'Approved' : 'Draft'; ?></strong></p>
        <dl class="tbz-layout-summary">
            <dt>Screen ID</dt><dd><?php echo esc_html( $layout['screen_id'] ); ?></dd>
            <dt>Effective date</dt><dd><?php echo esc_html( $layout['effective_on'] ); ?></dd>
            <dt>Source date</dt><dd><?php echo esc_html( $layout['source_date'] ); ?></dd>
            <dt>Source reference</dt><dd><?php echo esc_html( $layout['source_reference'] ); ?></dd>
            <dt>Screen orientation</dt><dd><?php echo esc_html( $layout['orientation'] ); ?></dd>
            <dt>Licensed capacity</dt><dd><?php echo esc_html( $layout['licensed_capacity'] ?? 'Pending' ); ?></dd>
            <dt>Mapped seats</dt><dd><?php echo esc_html( $layout['seat_count'] ); ?></dd>
            <?php if ( isset( $geometry['measurements'] ) ) : ?>
                <dt>Measurement source</dt><dd><?php echo esc_html( $geometry['measurements']['source'] ); ?></dd>
                <dt>Measured positions</dt><dd><?php echo esc_html( (string) count( $geometry['measurements']['seats'] ) ); ?></dd>
            <?php endif; ?>
            <dt>Wheelchair spaces</dt><dd><?php echo esc_html( $layout['wheelchair_count'] ); ?></dd>
        </dl>
        <p><a class="button" href="<?php echo esc_url( $download ); ?>">Download original CSV as text</a></p>
        <?php if ( self::capacity_discrepancy( $layout ) ) : ?>
            <div class="notice notice-warning inline"><p>Licensed capacity differs from mapped physical seats. Compare the chart, wheelchair spaces and operator records before approval.</p></div>
        <?php endif; ?>
        <h3>Seating plan</h3>
        <p>Blue dividers mark aisle boundaries. Dashed tiles are wheelchair spaces. Dotted outlines mark explicit gaps.</p>
        <div class="tbz-layout-scroll" tabindex="0" role="region" aria-label="Seating chart">
            <p class="tbz-layout-screen">SCREEN</p>
            <?php foreach ( $geometry['sections'] as $section ) : ?>
                <h4><?php echo esc_html( $section['name'] ); ?></h4>
                <?php foreach ( $section['rows'] as $row ) : ?>
                    <?php self::render_row( $row ); ?>
                <?php endforeach; ?>
            <?php endforeach; ?>
        </div>
        <?php if ( $layout['approved_at'] ) : ?>
            <p>Approved <?php echo esc_html( $layout['approved_at'] ); ?> UTC<?php echo $approver ? ' by ' . esc_html( $approver->display_name ) : ''; ?>.</p>
            <p><?php echo esc_html( $layout['review_notes'] ?? '' ); ?></p>
            <?php if ( 'operator' === $layout['lane'] ) : ?>
                <?php self::render_pilot_shows( $layout ); ?>
            <?php endif; ?>
        <?php else : ?>
            <h3>Approve this dated version</h3>
            <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="tbz-layout-form">
                <input type="hidden" name="action" value="tbz_layout_write">
                <input type="hidden" name="layout_action" value="approve">
                <input type="hidden" name="layout_id" value="<?php echo esc_attr( $layout['id'] ); ?>">
                <?php wp_nonce_field( 'tbz_layout_write' ); ?>
                <label class="tbz-layout-check"><input type="checkbox" name="checked_source" value="yes" required> I compared the printed labels, row order, positions and aisles with the source chart.</label>
                <?php if ( isset( $geometry['measurements'] ) ) : ?>
                    <label class="tbz-layout-check"><input type="checkbox" name="checked_measurements" value="yes" required> I compared the screen and seat measurements against the operator's source.</label>
                <?php endif; ?>
                <label>Review notes <textarea name="review_notes" rows="3" maxlength="2000"><?php echo esc_textarea( $layout['review_notes'] ?? '' ); ?></textarea></label>
                <?php submit_button( 'Approve layout version' ); ?>
            </form>
        <?php endif;
    }

    private static function render_pilot_shows( array $layout ) {
        global $wpdb;
        $table = self::pilot_table();
        $shows = $wpdb->get_results( $wpdb->prepare(
            "SELECT id, operator_show, film_title, starts_utc, price_paise FROM `{$table}`
             WHERE layout_id = %d ORDER BY starts_utc DESC LIMIT 25",
            (int) $layout['id']
        ), ARRAY_A );
        ?>
        <h3>Pilot show drafts</h3>
        <p>Each show uses this exact layout version. Sales are disabled for pilot drafts.</p>
        <?php if ( $shows ) : ?>
            <ul>
                <?php foreach ( $shows as $show ) :
                    $time = new DateTimeImmutable( $show['starts_utc'], new DateTimeZone( 'UTC' ) );
                    $time = $time->setTimezone( new DateTimeZone( 'Asia/Kolkata' ) );
                    ?>
                    <li>
                        <span><?php echo esc_html( $show['film_title'] . ' · ' . $time->format( 'Y-m-d H:i' ) . ' IST · ₹' . number_format( $show['price_paise'] / 100, 2 ) . ' · ' . $show['operator_show'] ); ?></span>
                        <a href="<?php echo esc_url( TBZ_Pilot_Rehearsal::url( (int) $show['id'] ) ); ?>">Open checkout rehearsal</a>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php endif; ?>
        <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="tbz-layout-form">
            <input type="hidden" name="action" value="tbz_layout_write">
            <input type="hidden" name="layout_action" value="pilot_show">
            <input type="hidden" name="layout_id" value="<?php echo esc_attr( $layout['id'] ); ?>">
            <?php wp_nonce_field( 'tbz_layout_write' ); ?>
            <label>Film title <input name="film_title" maxlength="240" required></label>
            <label>Operator show reference <input name="operator_show" maxlength="128" required></label>
            <label>Show date <input type="date" name="show_date" min="<?php echo esc_attr( $layout['effective_on'] ); ?>" required></label>
            <label>Showtime in India Standard Time <input type="time" name="show_time" required></label>
            <label>Test price in INR <input name="show_price" type="number" step="0.01" min="0" max="99999.99" required></label>
            <?php submit_button( 'Save pilot show draft' ); ?>
        </form>
        <?php
    }

    private static function render_row( array $row ) {
        $positions = $row['positions'];
        $track_size = $positions[ count( $positions ) - 1 ]['number'];
        ?>
        <div class="tbz-chart-row<?php echo $row['aisle_before'] ? ' tbz-chart-row-aisle' : ''; ?>" style="--tbz-column-count:<?php echo (int) $track_size; ?>">
            <strong class="tbz-chart-row-label"><?php echo esc_html( $row['label'] ); ?></strong>
            <?php
            $previous_group = null;
            foreach ( $positions as $point ) :
                $group_start = null !== $previous_group && $point['group'] !== $previous_group;
                $previous_group = $point['group'];
                $label = 'gap' === $point['kind'] ? 'Gap' : $point['label'] . ' · ' . $point['kind'];
                ?>
                <span class="tbz-chart-position tbz-chart-<?php echo esc_attr( $point['kind'] ); ?><?php echo $group_start ? ' tbz-chart-group-start' : ''; ?>"
                    style="grid-column:<?php echo (int) ( 1 + $point['number'] ); ?>"
                    title="<?php echo esc_attr( $label ); ?>"><?php echo esc_html( $point['label'] ); ?></span>
            <?php endforeach; ?>
        </div>
        <?php
    }
}
