#!/usr/bin/env bash
# Installs the exact plugin release ZIP into a disposable WordPress + MariaDB (Docker), activates it, checks every
# tbz/v2 route, concurrency, expiry and idempotent confirm, the app served at /tbz-app/, the [tbz_booking_app]
# shortcode and the plain-permalink fallback, and runs the Playwright booking flow against /tbz-app/.
#
#   bash tests/integration/platform-v2/run.sh [path/to/TBZ-Booking-Preview-0.7.18.zip]
#
# The release version is read from the ZIP name (TBZ-Booking-Preview-<version>.zip). The upgrade and rollback
# checks start from 0.7.11, the last release without the new app.
#
# 0.7.14: the site runs as WP_ENVIRONMENT_TYPE=staging (compose.yaml); one block switches to production and checks
# that the app and API are off (403 disabled). A test-only mu-plugin (tbz-test-limits.php) turns the per-IP rate
# limit off unless a request sends X-TBZ-Test-Limit, so the concurrency checks are not throttled while api-check.mjs
# still proves the 21st hold gets 429. The upgrade runs with 20 parallel requests (no 500), and the suite ends by
# deactivating and deleting the plugin (no tables, options, cron events or uploads copies left).
#
# 0.7.16 (G-07): search-parity.mjs (PHP search port vs TypeScript, host PHP) and api-check.mjs checks tbz/v2/search.
#
# Env: TBZ_WP_PORT (default 18766), SKIP_BROWSER=1 to skip Playwright, KEEP=1 to leave the site running.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
zip="$(realpath "${1:-$repo/wordpress-handoff/releases/TBZ-Booking-Preview-0.7.18.zip}")"
[ -f "$zip" ] || { echo "Release ZIP not found: $zip (build it: cd platform && npm run build:wp-plugin)"; exit 1; }
version="$(basename "$zip" .zip)"; version="${version#TBZ-Booking-Preview-}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Cannot read the version from $(basename "$zip")"; exit 1; }
export TBZ_WP_PORT="${TBZ_WP_PORT:-18766}" TBZ_RELEASE_DIR="$(dirname "$zip")"
site="http://127.0.0.1:$TBZ_WP_PORT"
echo "Release: $zip"
echo "SHA-256: $(sha256sum "$zip" | cut -d' ' -f1)"

# The ZIP must contain the current plugin source. (app/ is the web export, checked by the browser run; the
# header and readme carry the release version.)
tmp="$(mktemp -d)"
unzip -q "$zip" -d "$tmp"
diff -r -x app -x tbz-booking.php -x readme.txt "$repo/wordpress-handoff/tbz-booking" "$tmp/tbz-booking"
diff <(grep -v -e '^ \* Version:' -e 'TBZ_BOOKING_VERSION' "$repo/wordpress-handoff/tbz-booking/tbz-booking.php") \
     <(grep -v -e '^ \* Version:' -e 'TBZ_BOOKING_VERSION' "$tmp/tbz-booking/tbz-booking.php")
[ -f "$tmp/tbz-booking/app/index.html" ] || { echo "ZIP has no app/index.html"; exit 1; }
# 0.7.15 (B-008): the web build ships WOFF2 fonts only (no TTF), so the ZIP fits a 2 MB upload limit.
asset="$(cd "$tmp/tbz-booking/app" && find assets -name 'Inter_400Regular.*.woff2' | head -1)"
[ -n "$asset" ] || { echo "ZIP has no Inter_400Regular WOFF2 font in app/assets"; exit 1; }
[ -z "$(cd "$tmp/tbz-booking/app" && find assets -name '*.ttf')" ] || { echo "ZIP still contains TTF fonts (B-008: use src/lib/fonts.web.ts)"; exit 1; }
mapfile -t php_files < <(cd "$tmp/tbz-booking" && find . -name '*.php' | sort)
echo "  ✓ ZIP matches the plugin source; $(cd "$tmp" && find . -type f | wc -l) files, ${#php_files[@]} PHP"

# G-07: the PHP search port gives the same JSON as platform/shared/src/search.ts for the whole test corpus.
node "$here/search-parity.mjs"

# set -e ignores "! cmd", so negative checks go through refute.
refute() { if "$@"; then echo "Unexpected success: $*"; exit 1; fi; }

cd "$here"
project="tbzv2$RANDOM$$"
dc=(docker compose -p "$project" -f "$here/compose.yaml")
cleanup() { rm -rf "$tmp"; if [ "${KEEP:-0}" != 1 ]; then "${dc[@]}" down --volumes --remove-orphans >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT
"${dc[@]}" up -d web
for attempt in {1..90}; do
  if curl -fsS "$site/wp-admin/install.php" >/dev/null 2>&1; then break; fi
  sleep 2
done
wp=("${dc[@]}" run --rm -T cli wp)
"${wp[@]}" core install --url="$site" --title="TBZ $version test" \
  --admin_user=demo --admin_password=localdemo --admin_email=demo@example.test --skip-email >/dev/null
"${wp[@]}" rewrite structure '/%postname%/' >/dev/null
"${dc[@]}" exec -T web sh -c 'test -f .htaccess || printf "%s\n" "# BEGIN WordPress" "<IfModule mod_rewrite.c>" "RewriteEngine On" "RewriteBase /" "RewriteRule ^index\\.php$ - [L]" "RewriteCond %{REQUEST_FILENAME} !-f" "RewriteCond %{REQUEST_FILENAME} !-d" "RewriteRule . /index.php [L]" "</IfModule>" "# END WordPress" > .htaccess'

previous="$(dirname "$zip")/TBZ-Booking-Preview-0.7.11.zip"
if [ -f "$previous" ]; then
  # The owner's path: 0.7.11 is installed and active, then the new ZIP replaces it (no activation hook runs).
  echo "Installing 0.7.11, then upgrading to the exact $version ZIP with WP-CLI …"
  "${wp[@]}" plugin install /release/TBZ-Booking-Preview-0.7.11.zip --activate >/dev/null
  test "$("${wp[@]}" plugin get tbz-booking --field=version)" = 0.7.11
  # Test hook: the install sleeps 3 s, so the parallel requests below are sure to arrive during the upgrade.
  "${wp[@]}" config set TBZ_V2_TEST_INSTALL_DELAY 3 --raw --type=constant >/dev/null
  "${wp[@]}" plugin install "/release/$(basename "$zip")" --force
  sleep 3  # WP-CLI runs in another container, so the web server's OPcache revalidates files after ~2 s
  # M-3: 20 simultaneous first requests after the ZIP upgrade. One runs the upgrade under the lock; the others must
  # get the page (200) or, for the app and API, 503 with Retry-After. Never 500.
  upg="$(mktemp -d)"
  for i in $(seq 1 20); do
    case $((i % 4)) in 0) u="$site/" ;; 1) u="$site/wp-json/tbz/v2/movies" ;; 2) u="$site/tbz-app/" ;; *) u="$site/wp-json/tbz/v2/theatres?q=ravi" ;; esac
    curl -s -o /dev/null -D "$upg/h$i" -w '%{http_code}' --max-time 120 "$u" >"$upg/c$i" &
  done
  wait
  codes="$(for f in "$upg"/c*; do cat "$f"; echo; done | sort | uniq -c | awk '{printf "%s × %s, ", $1, $2}')"
  if grep -qv -e '^200$' -e '^503$' < <(for f in "$upg"/c*; do cat "$f"; echo; done); then echo "Unexpected status during the upgrade: $codes"; exit 1; fi
  grep -qi '^retry-after: 30' "$upg"/h* || { echo "No 503 with Retry-After during the upgrade: $codes"; exit 1; }
  for attempt in {1..30}; do
    [ "$(curl -s -o /dev/null -w '%{http_code}' "$site/wp-json/tbz/v2/movies")" = 200 ] && break
    sleep 2
  done
  test "$(curl -s -o /dev/null -w '%{http_code}' "$site/wp-json/tbz/v2/movies")" = 200
  rm -rf "$upg"
  "${wp[@]}" config delete TBZ_V2_TEST_INSTALL_DELAY --type=constant >/dev/null
  test "$("${wp[@]}" option get tbz_v2_schema)" = 2
  refute "${wp[@]}" option get tbz_v2_install_error >/dev/null 2>&1
  echo "  ✓ 20 parallel requests during the upgrade: $codes(no 500; 503 + Retry-After while upgrading), then 200, schema 2, no install error"
else
  echo "Installing the exact ZIP with WP-CLI …"
  "${wp[@]}" plugin install "/release/$(basename "$zip")" --activate
fi
test "$("${wp[@]}" plugin get tbz-booking --field=version)" = "$version"
for f in "${php_files[@]}"; do "${dc[@]}" exec -T web php -l "/var/www/html/wp-content/plugins/tbz-booking/$f" >/dev/null; done
echo "  ✓ active, version $version, ${#php_files[@]} PHP files lint clean in the container (PHP 8.3)"
test "$("${wp[@]}" db query "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE 'wp\_tbz\_v2\_%' AND ENGINE = 'InnoDB'" --skip-column-names)" = 8
echo "  ✓ 8 InnoDB tables wp_tbz_v2_* created (upgrade from 0.7.11 without re-activation)"
"${wp[@]}" cron event list --fields=hook,recurrence --format=csv | grep -c '^tbz_v2_' | grep -qx 2
echo "  ✓ WP-Cron events tbz_v2_sweep (5 min) and tbz_v2_daily scheduled"
page_id=$("${wp[@]}" post create --post_type=page --post_status=publish --post_title='Book tickets' --post_name=book --post_content='[tbz_booking_app]' --porcelain)
old_page=$("${wp[@]}" post create --post_type=page --post_status=draft --post_title=Legacy --post_content='[tbz_booking]' --porcelain)
"${wp[@]}" eval "echo do_shortcode('[tbz_booking]');" | grep -Fq 'id="tbz-booking"'
echo "  ✓ the earlier [tbz_booking] shortcode still renders"

# Test-only mu-plugin: rate limits apply only to requests that send X-TBZ-Test-Limit; X-TBZ-Test-Proxy makes the
# site trust X-Forwarded-For through the documented filter tbz_v2_client_ip (as a site behind a known proxy would).
"${dc[@]}" exec -T web sh -c 'mkdir -p wp-content/mu-plugins && cat > wp-content/mu-plugins/tbz-test-limits.php' <<'PHP'
<?php
add_filter( 'tbz_v2_rate_limit', function ( $limit ) { return isset( $_SERVER['HTTP_X_TBZ_TEST_LIMIT'] ) ? $limit : 0; } );
add_filter( 'tbz_v2_client_ip', function ( $ip ) {
    return isset( $_SERVER['HTTP_X_TBZ_TEST_PROXY'], $_SERVER['HTTP_X_FORWARDED_FOR'] ) ? trim( explode( ',', $_SERVER['HTTP_X_FORWARDED_FOR'] )[0] ) : $ip;
} );
PHP

cd "$repo"
export SITE="$site"
export SQL_CMD="docker compose -p $project -f $here/compose.yaml run --rm -T cli wp db query --skip-column-names"
export CRON_CMD="docker compose -p $project -f $here/compose.yaml run --rm -T cli wp cron event run tbz_v2_sweep"
export CACHE_FLUSH_CMD="docker compose -p $project -f $here/compose.yaml run --rm -T cli wp cache flush"
node "$here/api-check.mjs"
PAGE_URL="$site/book/" MODE=pretty ASSET="/$asset" node "$here/app-check.mjs"
test "$("${wp[@]}" eval '$_SERVER["REMOTE_ADDR"] = "192.0.2.10"; $_SERVER["HTTP_X_FORWARDED_FOR"] = "198.51.100.7"; echo TBZ_Platform_Api::client_ip();')" = 192.0.2.10
echo "  ✓ rate limits key on REMOTE_ADDR; X-Forwarded-For is ignored unless a site filter (tbz_v2_client_ip) trusts it"

# M-2: on a production site the app and API are off until an administrator switches them on.
echo "Production environment type …"
"${wp[@]}" config set WP_ENVIRONMENT_TYPE production --type=constant >/dev/null
sleep 3  # OPcache revalidates wp-config.php
test "$("${wp[@]}" eval 'echo wp_get_environment_type(), TBZ_Platform_Api::enabled() ? "-on" : "-off";')" = production-off
hold_status="$(curl -s -o "$tmp/prod.json" -w '%{http_code}' -H 'Content-Type: application/json' -d '{"showId":"x","seats":["A1"]}' "$site/wp-json/tbz/v2/holds")"
test "$hold_status" = 403
grep -q '"error":"disabled"' "$tmp/prod.json"
test "$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$site/wp-json/tbz/v2/holds/abc")" = 403
test "$(curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -d '{"token":"x"}' "$site/wp-json/tbz/v2/holds/abc/confirm")" = 403
test "$(curl -s -o /dev/null -w '%{http_code}' "$site/wp-json/tbz/v2/movies")" = 403
curl -s "$site/wp-json/tbz/v2/health" | grep -q '"enabled":false'
test "$(curl -s -o "$tmp/prod.html" -w '%{http_code}' "$site/tbz-app/")" = 403
grep -q 'switched off' "$tmp/prod.html"
refute grep -q 'TBZ_CONFIG' "$tmp/prod.html"
echo "  ✓ production: POST /holds, confirm, DELETE and reads 403 disabled; /tbz-app/ shows the switched-off page; health says enabled:false"
"${wp[@]}" option update tbz_v2_enabled 1 >/dev/null   # what Tools → TBZ Booking App → "Switch on TBZ Booking App (demo)" stores
test "$(curl -s -o /dev/null -w '%{http_code}' "$site/tbz-app/")" = 200
test "$(curl -s -o /dev/null -w '%{http_code}' "$site/wp-json/tbz/v2/movies")" = 200
"${wp[@]}" option update tbz_v2_enabled 0 >/dev/null
"${wp[@]}" config delete WP_ENVIRONMENT_TYPE --type=constant >/dev/null
sleep 3
test "$(curl -s -o /dev/null -w '%{http_code}' "$site/wp-json/tbz/v2/movies")" = 403
"${wp[@]}" option delete tbz_v2_enabled >/dev/null
test "$(curl -s -o /dev/null -w '%{http_code}' "$site/wp-json/tbz/v2/movies")" = 200
echo "  ✓ production after the administrator switches the app on: 200; staging with the app switched off: 403; staging default: on"

if [ "${SKIP_BROWSER:-0}" != 1 ]; then
  [ -d "$repo/platform/node_modules/@playwright/test" ] || (cd "$repo/platform" && npm ci --no-audit --no-fund)
  (cd "$repo/platform" && WP_SITE="$site" WP_PAGE="$site/book/" npx playwright test -c e2e-wp/playwright.config.ts --grep-invert 'plain permalinks')
fi

echo "Switching to plain permalinks …"
"${wp[@]}" rewrite structure '' >/dev/null
MODE=query PAGE_URL="$site/?page_id=$page_id" node "$here/app-check.mjs"
if [ "${SKIP_BROWSER:-0}" != 1 ]; then
  (cd "$repo/platform" && WP_SITE="$site" npx playwright test -c e2e-wp/playwright.config.ts -g 'plain permalinks')
fi
if [ -f "$previous" ]; then
  echo "Rollback to 0.7.11 and forward again …"
  "${wp[@]}" plugin install /release/TBZ-Booking-Preview-0.7.11.zip --force >/dev/null
  test "$("${wp[@]}" plugin get tbz-booking --field=version)" = 0.7.11
  sleep 3  # WP-CLI runs in another container, so the web server's OPcache revalidates files after ~2 s
  curl -fsS --retry 5 --retry-all-errors --retry-delay 2 -o /dev/null "$site/"
  test "$(curl -s -o /dev/null -w '%{http_code}' "$site/?rest_route=/tbz/v2/movies")" = 404
  "${wp[@]}" eval "echo do_shortcode('[tbz_booking]');" | grep -Fq 'id="tbz-booking"'
  echo "  ✓ 0.7.11 runs again after rollback (tbz/v2 gone, [tbz_booking] renders)"
  "${wp[@]}" plugin install "/release/$(basename "$zip")" --force >/dev/null
  sleep 3  # WP-CLI runs in another container, so the web server's OPcache revalidates files after ~2 s
  curl -fsS --retry 5 --retry-all-errors --retry-delay 2 -o /dev/null "$site/"
  test "$(curl -s -o /dev/null -w '%{http_code}' "$site/?rest_route=/tbz/v2/movies")" = 200
  test "$("${wp[@]}" db query "SELECT COUNT(*) FROM wp_tbz_v2_bookings" --skip-column-names)" -ge 1
  echo "  ✓ $version again: demo bookings kept across rollback and upgrade"
fi

echo "Deactivate and delete the plugin …"
"${wp[@]}" rewrite structure '/%postname%/' >/dev/null
"${wp[@]}" option get rewrite_rules --format=json | grep -q 'tbz-app'
"${dc[@]}" exec -T web test -d wp-content/uploads/tbz-app
"${wp[@]}" plugin deactivate tbz-booking >/dev/null
"${wp[@]}" option get rewrite_rules --format=json >"$tmp/rules.json"
refute grep -q 'tbz-app' "$tmp/rules.json"
refute "${wp[@]}" option get tbz_v2_rewrite_version >/dev/null 2>&1
echo "  ✓ deactivation removes the /tbz-app/ rewrite rule (data kept for rollback)"
"${wp[@]}" plugin uninstall tbz-booking >/dev/null
test "$("${wp[@]}" db query "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE 'wp\_tbz\_%'" --skip-column-names)" = 0
test "$("${wp[@]}" db query "SELECT COUNT(*) FROM wp_options WHERE option_name LIKE 'tbz%' OR option_name LIKE '\_transient\_%tbz%'" --skip-column-names)" = 0
"${wp[@]}" cron event list --fields=hook --format=csv >"$tmp/cron.csv"
refute grep -q '^tbz_v2_' "$tmp/cron.csv"
refute "${dc[@]}" exec -T web test -e wp-content/uploads/tbz-app
refute "${dc[@]}" exec -T web test -e wp-content/plugins/tbz-booking
echo "  ✓ uninstall: no wp_tbz_* tables, no tbz options or transients, no cron events, no uploads/tbz-app, plugin files gone"
echo "platform-v2: all checks passed for $(basename "$zip")"
