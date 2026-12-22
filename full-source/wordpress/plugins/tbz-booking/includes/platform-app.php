<?php
/**
 * Serves the new TBZ booking app (Expo web export in the plugin's app/ folder) from WordPress.
 *
 * - Pretty permalinks: https://example.com/tbz-app/ (rewrite rule ^tbz-app(/.*)?$). Files are served with their
 *   MIME type and cache headers; every other path falls back to index.html with window.TBZ_CONFIG injected, so
 *   deep links such as /tbz-app/movie/demo-kotha-kathalu work after a reload.
 * - Plain permalinks: https://example.com/?tbz_app=/ (the app files are then served as static files from a copy
 *   in wp-content/uploads, because the server never passes /tbz-app/... paths to WordPress).
 * - Shortcode [tbz_booking_app] embeds the app in any page with a full-width iframe.
 * - Tools → TBZ Booking App shows the address, status and demo data controls.
 * - The app is on only on staging/development/local sites (WP_ENVIRONMENT_TYPE) or after an administrator switches on
 *   "TBZ Booking App (demo)" there; on production it shows a "switched off" page (review T-031 M-2).
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

final class TBZ_Platform_App {
    const QV = 'tbz_app';
    const SLUG = 'tbz-app';
    const BUILD_BASE = '/tbz-app'; // experiments.baseUrl used by platform/scripts/build-wp-plugin.mjs

    const TYPES = array(
        'html' => 'text/html; charset=utf-8',
        'js' => 'application/javascript; charset=utf-8',
        'mjs' => 'application/javascript; charset=utf-8',
        'css' => 'text/css; charset=utf-8',
        'json' => 'application/json; charset=utf-8',
        'map' => 'application/json; charset=utf-8',
        'txt' => 'text/plain; charset=utf-8',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'gif' => 'image/gif',
        'webp' => 'image/webp',
        'svg' => 'image/svg+xml',
        'ico' => 'image/x-icon',
        'ttf' => 'font/ttf',
        'otf' => 'font/otf',
        'woff' => 'font/woff',
        'woff2' => 'font/woff2',
        'mp4' => 'video/mp4',
        'webm' => 'video/webm',
        'glb' => 'model/gltf-binary',
        'gltf' => 'model/gltf+json',
        'wasm' => 'application/wasm',
    );

    public static function boot() {
        add_action( 'init', array( self::class, 'add_rewrite' ) );
        add_action( 'init', array( self::class, 'maybe_flush' ), 20 );
        add_filter( 'query_vars', array( self::class, 'query_vars' ) );
        add_action( 'parse_request', array( self::class, 'maybe_serve' ), 0 );
        add_shortcode( 'tbz_booking_app', array( self::class, 'shortcode' ) );
        add_action( 'admin_menu', array( self::class, 'admin_menu' ) );
        add_action( 'admin_notices', array( self::class, 'admin_notice' ) );
        add_action( 'admin_post_tbz_v2_admin', array( self::class, 'admin_action' ) );
    }

    public static function add_rewrite() {
        add_rewrite_rule( '^' . self::SLUG . '(/.*)?$', 'index.php?' . self::QV . '=app$matches[1]', 'top' );
    }

    /** Plugin upgrades by ZIP upload do not run the activation hook: refresh the rules once per version. */
    public static function maybe_flush() {
        if ( get_option( 'tbz_v2_rewrite_version' ) !== TBZ_BOOKING_VERSION ) {
            flush_rewrite_rules( false );
            update_option( 'tbz_v2_rewrite_version', TBZ_BOOKING_VERSION, true );
        }
    }

    public static function activate() {
        self::add_rewrite();
        flush_rewrite_rules();
        update_option( 'tbz_v2_rewrite_version', TBZ_BOOKING_VERSION, true );
        delete_option( 'tbz_v2_notice_dismissed' );
    }

    /** Removes the /tbz-app/ rule (added on init of this request) and flushes, so the address stops mapping (L-3). */
    public static function deactivate() {
        global $wp_rewrite;
        if ( $wp_rewrite && isset( $wp_rewrite->extra_rules_top ) ) {
            unset( $wp_rewrite->extra_rules_top[ '^' . self::SLUG . '(/.*)?$' ] );
        }
        flush_rewrite_rules();
        delete_option( 'tbz_v2_rewrite_version' );
    }

    public static function query_vars( $vars ) {
        $vars[] = self::QV;
        return $vars;
    }

    public static function pretty() {
        return '' !== (string) get_option( 'permalink_structure' );
    }

    /** The public address of the app. */
    public static function url( $route = '/' ) {
        $route = '/' . ltrim( $route, '/' );
        if ( self::pretty() ) {
            return home_url( '/' . self::SLUG . $route );
        }
        return add_query_arg( self::QV, $route, home_url( '/' ) );
    }

    private static function home_path() {
        return rtrim( (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH ), '/' );
    }

    private static function app_dir() {
        return dirname( __DIR__ ) . '/app';
    }

    public static function app_built() {
        return is_file( self::app_dir() . '/index.html' );
    }

    public static function maybe_serve( $wp ) {
        $value = $wp->query_vars[ self::QV ] ?? null;
        $query_mode = false;
        if ( null === $value ) {
            // Pretty URL that reached WordPress before the rewrite rules were refreshed.
            $path = (string) wp_parse_url( $_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH );
            if ( preg_match( '#^' . preg_quote( self::home_path() . '/' . self::SLUG, '#' ) . '(/.*)?$#', $path, $m ) ) {
                $value = 'app' . ( $m[1] ?? '' );
                $value = rawurldecode( $value );
            }
        }
        if ( null === $value || ! is_string( $value ) ) {
            return;
        }
        if ( 0 === strpos( $value, 'app' ) ) {
            $route = substr( $value, 3 );
        } else {
            $route = $value; // ?tbz_app=/movie/x
            $query_mode = true;
        }
        self::serve( '/' . ltrim( $route, '/' ), $query_mode );
        exit;
    }

    /** The URL path the app is built for on this site, and the folder that holds files for that path. */
    private static function variant( $query_mode ) {
        if ( ! $query_mode && self::BUILD_BASE === self::home_path() . '/' . self::SLUG ) {
            return array( self::BUILD_BASE, self::app_dir(), null );
        }
        // WordPress in a sub-folder, or plain permalinks: rewrite the build's base path in a copy under uploads.
        $uploads = wp_upload_dir( null, false );
        if ( $query_mode ) {
            $name = TBZ_BOOKING_VERSION . '-static';
            $base = rtrim( (string) wp_parse_url( $uploads['baseurl'], PHP_URL_PATH ), '/' ) . '/tbz-app/' . $name;
        } else {
            $base = self::home_path() . '/' . self::SLUG;
            $name = TBZ_BOOKING_VERSION . '-' . substr( md5( $base ), 0, 10 );
        }
        $dir = $uploads['basedir'] . '/tbz-app/' . $name;
        return array( $base, $dir, $name );
    }

    /**
     * Rewrites the build's base path in one file. Only the exact base path inside a quoted string or url(...) is
     * replaced ("/tbz-app/…", "/tbz-app", url(/tbz-app/…)), never other text that happens to contain /tbz-app (L-4).
     */
    public static function rebase( $text, $base ) {
        return preg_replace_callback(
            '~(?<=["\'`(])' . preg_quote( self::BUILD_BASE, '~' ) . '(?=[/"\'`)\\\\?#])~',
            function () use ( $base ) {
                return $base;
            },
            $text
        );
    }

    /** Deletes a folder tree (uploads copies only). */
    public static function remove_tree( $dir ) {
        if ( ! is_dir( $dir ) || is_link( $dir ) ) {
            return;
        }
        $items = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $dir, FilesystemIterator::SKIP_DOTS ), RecursiveIteratorIterator::CHILD_FIRST );
        foreach ( $items as $item ) {
            if ( $item->isDir() && ! $item->isLink() ) {
                @rmdir( $item->getPathname() ); // phpcs:ignore
            } else {
                @unlink( $item->getPathname() ); // phpcs:ignore
            }
        }
        @rmdir( $dir ); // phpcs:ignore
    }

    private static function ensure_copy( $base, $dir ) {
        if ( is_file( $dir . '/.tbz-ready' ) ) {
            return true;
        }
        $source = self::app_dir();
        $tmp = $dir . '.tmp' . wp_rand( 1000, 9999 );
        $files = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $source, FilesystemIterator::SKIP_DOTS ) );
        foreach ( $files as $file ) {
            $relative = substr( $file->getPathname(), strlen( $source ) );
            $target = $tmp . $relative;
            $ok = wp_mkdir_p( dirname( $target ) );
            if ( $ok ) {
                $ext = strtolower( pathinfo( $target, PATHINFO_EXTENSION ) );
                if ( in_array( $ext, array( 'js', 'html', 'json', 'css' ), true ) ) {
                    $ok = false !== file_put_contents( $target, self::rebase( file_get_contents( $file->getPathname() ), $base ) );
                } else {
                    $ok = copy( $file->getPathname(), $target );
                }
            }
            if ( ! $ok ) {
                self::remove_tree( $tmp ); // L-2: no half-written .tmp folders left behind
                return false;
            }
        }
        file_put_contents( $tmp . '/.tbz-ready', TBZ_BOOKING_VERSION );
        if ( is_dir( $dir ) || ! @rename( $tmp, $dir ) ) { // phpcs:ignore
            // Another request finished first, or rename is unavailable: keep whichever copy is complete.
            self::remove_tree( $tmp );
            return is_file( $dir . '/.tbz-ready' );
        }
        self::remove_old_copies();
        return true;
    }

    /** Copies made by earlier plugin versions (and abandoned .tmp folders older than an hour) are deleted. */
    private static function remove_old_copies() {
        $uploads = wp_upload_dir( null, false );
        $root = $uploads['basedir'] . '/tbz-app';
        foreach ( (array) glob( $root . '/*', GLOB_ONLYDIR ) as $path ) {
            $name = basename( $path );
            if ( 0 === strpos( $name, TBZ_BOOKING_VERSION . '-' ) && false === strpos( $name, '.tmp' ) ) {
                continue;
            }
            if ( false !== strpos( $name, '.tmp' ) && filemtime( $path ) > time() - HOUR_IN_SECONDS ) {
                continue;
            }
            self::remove_tree( $path );
        }
    }

    private static function serve( $route, $query_mode ) {
        if ( ! self::app_built() ) {
            self::plain_page( 500, 'The booking app files are missing from this plugin build. Install the release ZIP (TBZ-Booking-Preview-0.7.14.zip or later), not the plugin source folder.' );
        }
        if ( ! TBZ_Platform_Api::enabled() ) {
            self::plain_page( 403, 'The TBZ demo booking app is switched off on this site. An administrator can switch it on in Tools → TBZ Booking App.' );
        }
        if ( ! TBZ_Platform_Api::ready() ) {
            header( 'Retry-After: ' . TBZ_Platform_Api::RETRY_AFTER );
            self::plain_page( 503, 'The TBZ booking app is being updated. Please try again in a minute.' );
        }
        list( $base, $dir, $copy ) = self::variant( $query_mode );
        if ( $copy && ! self::ensure_copy( $base, $dir ) ) {
            self::plain_page( 500, 'The booking app could not prepare its files in wp-content/uploads. Make that folder writable, or switch Settings → Permalinks to any option other than Plain.' );
        }
        if ( preg_match( '#(^|/)\.\.?(/|$)|\\\\|\x00#', $route ) ) {
            self::plain_page( 400, 'Bad path.' );
        }
        $file = $dir . $route;
        $real = realpath( $file );
        $root = realpath( $dir );
        if ( '/' !== $route && $real && $root && 0 === strpos( $real, $root . DIRECTORY_SEPARATOR ) && is_file( $real ) && 'index.html' !== basename( $real ) ) {
            self::send_file( $real, $route );
        }
        if ( preg_match( '#\.[a-z0-9]{1,8}$#i', $route ) && ! preg_match( '#\.html?$#i', $route ) ) {
            self::plain_page( 404, 'Not found.' );
        }
        self::send_index( $dir, $base, $route, $query_mode );
    }

    private static function send_file( $path, $route ) {
        $ext = strtolower( pathinfo( $path, PATHINFO_EXTENSION ) );
        $mtime = filemtime( $path );
        status_header( 200 );
        header( 'Content-Type: ' . ( self::TYPES[ $ext ] ?? 'application/octet-stream' ) );
        header( 'X-Content-Type-Options: nosniff' );
        // Expo puts a content hash in every bundle and asset name, so those can be cached for a year.
        if ( preg_match( '#^/(_expo/static|assets)/#', $route ) ) {
            header( 'Cache-Control: public, max-age=31536000, immutable' );
        } else {
            header( 'Cache-Control: public, max-age=3600' );
        }
        header( 'Last-Modified: ' . gmdate( 'D, d M Y H:i:s', $mtime ) . ' GMT' );
        $since = isset( $_SERVER['HTTP_IF_MODIFIED_SINCE'] ) ? strtotime( wp_unslash( $_SERVER['HTTP_IF_MODIFIED_SINCE'] ) ) : false;
        if ( $since && $since >= $mtime ) {
            status_header( 304 );
            exit;
        }
        header( 'Content-Length: ' . filesize( $path ) );
        if ( 'HEAD' !== ( $_SERVER['REQUEST_METHOD'] ?? 'GET' ) ) {
            readfile( $path );
        }
        exit;
    }

    public static function config() {
        $config = array(
            'apiUrl' => wp_make_link_relative( rest_url( TBZ_Platform_Api::NS ) ),
            'live' => 'poll',
            'pollMs' => 5000,
            'demo' => true,
            'version' => TBZ_BOOKING_VERSION,
        );
        $halls_url = esc_url_raw( (string) apply_filters( 'tbz_v2_halls_url', '' ), array( 'http', 'https' ) );
        if ( '' !== $halls_url ) {
            $config['hallsUrl'] = $halls_url;
        }
        return $config;
    }

    private static function send_index( $dir, $base, $route, $query_mode ) {
        $html = file_get_contents( $dir . '/index.html' );
        $inject = '<meta name="robots" content="noindex, nofollow">'
            . '<script>window.TBZ_CONFIG=' . wp_json_encode( self::config(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES ) . ';';
        if ( $query_mode ) {
            // The router reads location.pathname: show the app's own path for the requested route.
            $inject .= 'history.replaceState(null,"",' . wp_json_encode( $base . ( '/' === $route ? '/' : $route ) ) . ');';
        }
        $inject .= '</script>';
        $html = preg_replace( '#</head>#i', $inject . '</head>', $html, 1 );
        status_header( 200 );
        nocache_headers();
        header( 'Content-Type: text/html; charset=utf-8' );
        header( 'X-Content-Type-Options: nosniff' );
        header( 'X-Robots-Tag: noindex, nofollow' );
        echo $html; // phpcs:ignore -- static build output plus JSON-encoded config
        exit;
    }

    private static function plain_page( $status, $message ) {
        status_header( $status );
        nocache_headers();
        header( 'Content-Type: text/html; charset=utf-8' );
        echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>TBZ booking app</title>'
            . '<body style="font-family:system-ui,sans-serif;background:#07080C;color:#f2f2f2;padding:24px"><p>' . esc_html( $message ) . '</p></body>';
        exit;
    }

    /* ------------------------------------------------------------------ shortcode */

    public static function shortcode( $atts ) {
        $atts = shortcode_atts( array( 'height' => '100vh', 'route' => '/', 'link' => 'yes' ), $atts, 'tbz_booking_app' );
        $height = preg_match( '/^\d{2,4}(px|vh)$/', $atts['height'] ) ? $atts['height'] : '100vh';
        $url = self::url( $atts['route'] );
        $out = '<div class="tbz-booking-app" style="width:100%;max-width:100%;margin:0 auto">';
        if ( 'no' !== $atts['link'] ) {
            $out .= '<p style="margin:0 0 8px;text-align:right;font-size:14px"><a href="' . esc_url( $url ) . '" target="_blank" rel="noopener">'
                . esc_html__( 'Open the booking app full screen', 'tbz-booking' ) . ' ↗</a></p>';
        }
        $out .= '<iframe src="' . esc_url( $url ) . '" title="' . esc_attr__( 'TBZ Cinemas booking app (demo: fictional shows, no payment)', 'tbz-booking' ) . '"'
            . ' style="display:block;width:100%;min-height:' . esc_attr( $height ) . ';height:' . esc_attr( $height ) . ';border:0;border-radius:12px;background:#07080C"'
            . ' allow="fullscreen; autoplay; xr-spatial-tracking" allowfullscreen loading="lazy"></iframe></div>';
        return $out;
    }

    /* ------------------------------------------------------------------ admin */

    public static function admin_menu() {
        add_management_page( 'TBZ Booking App', 'TBZ Booking App', 'manage_options', 'tbz-booking-app', array( self::class, 'admin_page' ) );
    }

    public static function admin_notice() {
        if ( ! current_user_can( 'manage_options' ) || get_option( 'tbz_v2_notice_dismissed' ) === TBZ_BOOKING_VERSION ) {
            return;
        }
        $screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
        if ( $screen && 'tools_page_tbz-booking-app' === $screen->id ) {
            return;
        }
        $dismiss = wp_nonce_url( admin_url( 'admin-post.php?action=tbz_v2_admin&do=dismiss' ), 'tbz_v2_admin' );
        if ( ! TBZ_Platform_Api::enabled() ) {
            echo '<div class="notice notice-info"><p><strong>TBZ Booking App ' . esc_html( TBZ_BOOKING_VERSION ) . '</strong> is installed but <strong>switched off</strong> on this site'
                . ( TBZ_Platform_Api::demo_environment() ? '' : ' (environment type: ' . esc_html( wp_get_environment_type() ) . ')' ) . '. '
                . 'It is a demo (fictional shows, no payment) and normally runs on a staging site. '
                . '<a href="' . esc_url( admin_url( 'tools.php?page=tbz-booking-app' ) ) . '">Status and settings</a> · <a href="' . esc_url( $dismiss ) . '">Dismiss</a></p></div>';
            return;
        }
        echo '<div class="notice notice-info"><p><strong>TBZ Booking App ' . esc_html( TBZ_BOOKING_VERSION ) . '</strong> is installed (demo: fictional shows, no payment). '
            . 'Open <a href="' . esc_url( self::url() ) . '" target="_blank" rel="noopener">' . esc_html( self::url() ) . '</a> or add <code>[tbz_booking_app]</code> to a page. '
            . '<a href="' . esc_url( admin_url( 'tools.php?page=tbz-booking-app' ) ) . '">Status and settings</a> · <a href="' . esc_url( $dismiss ) . '">Dismiss</a></p>';
        if ( ! self::pretty() ) {
            echo '<p>Permalinks are set to <em>Plain</em>. The app works at the address above; for shareable links choose any other option in <a href="' . esc_url( admin_url( 'options-permalink.php' ) ) . '">Settings → Permalinks</a> and save.</p>';
        }
        echo '</div>';
    }

    public static function admin_action() {
        if ( ! current_user_can( 'manage_options' ) ) {
            wp_die( 'Not allowed.', 403 );
        }
        check_admin_referer( 'tbz_v2_admin' );
        $do = isset( $_REQUEST['do'] ) ? sanitize_key( wp_unslash( $_REQUEST['do'] ) ) : '';
        $message = '';
        switch ( $do ) {
            case 'dismiss':
                update_option( 'tbz_v2_notice_dismissed', TBZ_BOOKING_VERSION, false );
                wp_safe_redirect( wp_get_referer() ? wp_get_referer() : admin_url() );
                exit;
            case 'refresh':
                TBZ_Platform_Api::install();
                flush_rewrite_rules();
                $message = 'refreshed';
                break;
            case 'reset':
                TBZ_Platform_Api::reset_demo_seats();
                $message = 'reset';
                break;
            case 'enable':
                // On a production site the administrator must confirm that this publishes a demo (M-2).
                if ( ! TBZ_Platform_Api::demo_environment() && empty( $_POST['tbz_confirm_demo'] ) ) {
                    $message = 'not-enabled-confirm-the-demo-checkbox-first';
                    break;
                }
                update_option( 'tbz_v2_enabled', '1', true );
                $message = 'enabled';
                break;
            case 'disable':
                update_option( 'tbz_v2_enabled', '0', true );
                $message = 'disabled';
                break;
        }
        wp_safe_redirect( admin_url( 'tools.php?page=tbz-booking-app&tbz_done=' . $message ) );
        exit;
    }

    private static function button( $do, $label, $class = 'button', $confirm = '' ) {
        echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" style="display:inline-block;margin:0 8px 8px 0">';
        wp_nonce_field( 'tbz_v2_admin' );
        echo '<input type="hidden" name="action" value="tbz_v2_admin"><input type="hidden" name="do" value="' . esc_attr( $do ) . '">';
        if ( $confirm ) {
            echo '<label style="display:block;margin:0 0 8px"><input type="checkbox" name="tbz_confirm_demo" value="1" required> ' . esc_html( $confirm ) . '</label>';
        }
        echo '<button class="' . esc_attr( $class ) . '">' . esc_html( $label ) . '</button></form>';
    }

    public static function admin_page() {
        if ( ! current_user_can( 'manage_options' ) ) {
            return;
        }
        $stats = TBZ_Platform_Api::stats();
        $done = isset( $_GET['tbz_done'] ) ? sanitize_key( wp_unslash( $_GET['tbz_done'] ) ) : '';
        $url = self::url();
        echo '<div class="wrap"><h1>TBZ Booking App</h1>';
        if ( $done ) {
            echo '<div class="notice notice-success"><p>Done: ' . esc_html( $done ) . '.</p></div>';
        }
        echo '<p>The new TBZ booking app (home, films, cinema directory, seat maps, best seats, hold, confirm, ticket, Telugu and English) running on this WordPress site. '
            . '<strong>Demo only:</strong> fictional films and shows, illustrative seat maps, no payment. Bookings are demo references.</p>';
        echo '<table class="form-table" role="presentation"><tbody>';
        echo '<tr><th>App address</th><td><a href="' . esc_url( $url ) . '" target="_blank" rel="noopener"><code>' . esc_html( $url ) . '</code></a></td></tr>';
        echo '<tr><th>Shortcode</th><td><code>[tbz_booking_app]</code> (options: <code>height="900px"</code>, <code>route="/cinemas"</code>, <code>link="no"</code>)</td></tr>';
        echo '<tr><th>Permalinks</th><td>' . ( self::pretty() ? 'Pretty permalinks: deep links work.' : 'Plain: the app runs at <code>/?tbz_app=/</code>. Choose another option in <a href="' . esc_url( admin_url( 'options-permalink.php' ) ) . '">Settings → Permalinks</a> for shareable links.' ) . '</td></tr>';
        echo '<tr><th>API</th><td><code>' . esc_html( rest_url( TBZ_Platform_Api::NS ) ) . '</code> · live seat updates by polling every 5 s</td></tr>';
        echo '<tr><th>App files</th><td>' . ( self::app_built() ? 'Present' : '<strong>Missing</strong>: install the release ZIP built by <code>npm run build:wp-plugin</code>.' ) . '</td></tr>';
        $env = wp_get_environment_type();
        $option = (string) get_option( 'tbz_v2_enabled', '' );
        if ( '1' === $option ) {
            $why = 'switched on by an administrator';
        } elseif ( '0' === $option ) {
            $why = 'switched off by an administrator';
        } else {
            $why = TBZ_Platform_Api::demo_environment() ? 'on automatically because this is a ' . $env . ' site' : 'off by default because this is a ' . $env . ' site';
        }
        echo '<tr><th>Environment</th><td><code>' . esc_html( $env ) . '</code> (WordPress environment type; set <code>WP_ENVIRONMENT_TYPE</code> to <code>staging</code> in wp-config.php on a staging copy)</td></tr>';
        echo '<tr><th>TBZ Booking App (demo)</th><td>' . ( TBZ_Platform_Api::enabled() ? '<strong>Switched on</strong>' : '<strong>Switched off</strong>' ) . ' (' . esc_html( $why ) . '). '
            . 'When off, <code>/tbz-app/</code> shows a "switched off" page and the <code>tbz/v2</code> API answers 403.</td></tr>';
        echo '<tr><th>Abuse protection</th><td>Per visitor IP address: ' . esc_html( sprintf( '%d holds, %d confirmations and %d releases per minute', TBZ_Platform_Api::RATE_LIMITS['hold'], TBZ_Platform_Api::RATE_LIMITS['confirm'], TBZ_Platform_Api::RATE_LIMITS['release'] ) ) . ', then HTTP 429.</td></tr>';
        $error = get_option( 'tbz_v2_install_error' );
        if ( $error ) {
            echo '<tr><th>Database</th><td><strong>' . esc_html( $error ) . '</strong></td></tr>';
        }
        if ( $stats ) {
            echo '<tr><th>Demo data</th><td>' . esc_html( sprintf(
                '%d cinemas, %d screens, %d upcoming demo shows (through %s, refreshed daily), %d active holds, %d demo bookings.',
                $stats['theatres'], $stats['screens'], $stats['upcoming_shows'], (string) $stats['shows_through'], $stats['active_holds'], $stats['bookings']
            ) ) . '</td></tr>';
        }
        echo '</tbody></table>';
        self::button( 'refresh', 'Rebuild demo data and links', 'button button-primary' );
        self::button( 'reset', 'Free all demo seats' );
        if ( TBZ_Platform_Api::enabled() ) {
            self::button( 'disable', 'Switch the app off' );
        } else {
            self::button(
                'enable', 'Switch on TBZ Booking App (demo)', 'button',
                TBZ_Platform_Api::demo_environment() ? '' : 'I understand this publishes a demo booking app (fictional films and shows, no payment) on this ' . $env . ' site.'
            );
        }
        echo '</div>';
    }
}
