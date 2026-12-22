# Lift and shift

This is the short version. For every step from getting a server to switching the domain, use [STEP-BY-STEP.md](STEP-BY-STEP.md).

Commands below that contact the host were written from the site's settings and have not been run. Rehearse on a private staging site first.

## 1. Copy what is missing from the host

SSH is on for this site. Get the password at <https://my.wordpress.com/sites/tfibuzzzone.com/settings/sftp-ssh>, then connect:

```sh
ssh tfibuzzzone.wordpress.com@ssh.wp.com
```

On the host, from the WordPress folder (`cd ~/htdocs` if you are not already there):

```sh
tar -chzf ~/tfbz-code.tgz --exclude='*.log' \
  wp-content/plugins/{tfbz-*,tfibz-*,tbz-*,tfibuzzzone-*,tmdb-backfill,179a477a-*} \
  wp-content/themes/179a477a-813d-4255-8c88-1838549fff48
wp db export ~/tfbz-db.sql
tar -chzf ~/tfbz-uploads.tgz wp-content/uploads
wp cron event list
wp option list --search='tfbz_*' --field=option_name
```

Download the three files by SFTP (`sftp tfibuzzzone.wordpress.com@sftp.wp.com`), then delete them from the host.

- Put the plugin and theme code in this repository after checking it for keys.
- Keep the database and uploads **out of GitHub**. The database holds personal data and saved tokens.

## 2. Prepare the new host

Live versions: WordPress 7.2, PHP 8.4, MariaDB 11.8. Time zone Asia/Kolkata. Permalinks `/%year%/%monthnum%/%day%/%postname%/`. Everything else is in `wordpress/config/site-settings.json`.

Block search engines and outgoing email on the staging copy.

## 3. Restore

1. Import the database and uploads. This keeps the post IDs that the templates, home page and scheduled tasks rely on.
2. Install the theme and custom plugins copied in step 1. Install third-party plugins from `wordpress/config/plugins.json`.
3. If the address changes, run `wp search-replace 'https://tfibuzzzone.com' 'https://NEW-ADDRESS' --dry-run`, check the result, then run it without `--dry-run`.
4. Save the permalink settings once.
5. Re-enter credentials: TMDB key, the audit plugin's GitHub token, the news intake token, and the Google AI key if used.
6. Reconnect Jetpack. Image CDN, search, stats and forms depend on it.

`wordpress/design/` and `wordpress/content/` are for comparing and repairing. They do not replace the database.

## 4. Move the automation

Follow `automation/README.md`. Turn the old jobs off before turning the new ones on, or two copies will publish news.

## 5. Check

- Home, `/movies/`, one film, one person, `/box-office/`, `/blog/`, one article, `/ott/`, `/tbz-app/`, search, and a missing page, on a phone and a desktop
- Movie, people, post and page counts against `wordpress/catalog/manifest.json` and `wordpress/content/index.json`
- Scheduled jobs against the `wp cron event list` output from step 1

Keep the old site running until these pass. Rolling back is pointing the domain back to it.

## Build and test commands

| Part | Commands |
| --- | --- |
| OTT app (`apps/tbz_ott`) | `npm ci && npm test && npm run build`. Plugin ZIP: `scripts/package-wordpress.sh /tmp/tbz-ott.zip` (needs FFmpeg) |
| Booking plugin (`apps/tbz_booking/platform`) | `npm ci && npm run test:unit && npm run build:wp-plugin -- --demo-hall --out /tmp` |
| Repository PHP tests (branch root) | `php development/box-office/b01/test.php`, and the other `test*.php` files under `development/` and `implementation/` |
| n8n sandbox (branch root) | `python3 orchestration/n8n/tests/validate_workflows.py` |
| This package | `python3 full-source/tools/build_manifest.py --check` |
