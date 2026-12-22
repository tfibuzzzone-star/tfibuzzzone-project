#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
# A unique Compose project isolates the temporary database and WordPress volume.
project="tbzdemo$RANDOM$$"
dc=(docker compose -p "$project" -f compose.yaml)
trap '"${dc[@]}" down --volumes --remove-orphans' EXIT
"${dc[@]}" up -d web
for attempt in {1..60}; do
  if curl -fsSL http://127.0.0.1:18765/wp-admin/install.php >/dev/null; then break; fi
  sleep 2
done
wp=("${dc[@]}" run --rm -T cli wp)
"${wp[@]}" core install --url=http://127.0.0.1:18765 --title='TBZ test' \
  --admin_user=demo --admin_password=localdemo --admin_email=demo@example.test --skip-email
"${dc[@]}" exec -T web php -l /var/www/html/wp-content/plugins/tbz-booking/tbz-booking.php
"${wp[@]}" plugin activate tbz-booking
page_id=$("${wp[@]}" post create --post_type=page --post_status=publish --post_title=Booking --post_content='[tbz_booking]' --porcelain)
page_html=$(curl -fsSL "http://127.0.0.1:18765/?page_id=$page_id")
for fragment in 'id="tbz-booking"' 'assets/app.js' 'assets/app.css'; do
  grep -Fq "$fragment" <<<"$page_html"
done
python3 ../staging_smoke.py 'http://127.0.0.1:18765/?rest_route=/tbz/v1/' --disposable-demo
