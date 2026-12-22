# Move tfibuzzzone.com to another server, step by step

Do the steps in order. The old site stays live until step 24. These commands have not been run against your host or a new server, so stop at any step whose result does not match and fix that first.

Replace the words in capitals: `NEW-SERVER`, `USER`, `SITE-FOLDER`, `DB-NAME`, `DB-USER`, `DB-PASSWORD`, `TEST-ADDRESS` (for example `test.tfibuzzzone.com`).

## Part A. Get a server

1. Get hosting that offers WordPress, PHP 8.4, MariaDB 10.6 or newer (the live site uses 11.8), SSH access, free SSL and real cron jobs. Check your uploads size in WordPress.com first and allow at least three times that much disk space.
2. In the hosting panel, create the test address `TEST-ADDRESS`, turn on SSL for it, and protect it with a password so search engines cannot see it.
3. Create an empty database and a database user. Write down the name, user and password.
4. Check that WP-CLI works on the new server: `wp --info`. If it is missing, ask the host or install it from <https://wp-cli.org>.

## Part B. Copy everything from WordPress.com

5. Pause the enabled Claude scheduled tasks (hourly news, daily news, In cinemas refresh) so content does not change during the copy.
6. Open <https://my.wordpress.com/sites/tfibuzzzone.com/settings/sftp-ssh> and reset the password to see it.
7. On your computer, open a terminal and connect:

   ```sh
   ssh tfibuzzzone.wordpress.com@ssh.wp.com
   ```

8. Go to the WordPress folder. `wp core version` should print a version number. If it does not, try `cd ~/htdocs` or `cd /htdocs`.
9. Make the three copies and note the table prefix:

   ```sh
   tar -chzf ~/tfbz-code.tgz --exclude='*.log' \
     wp-content/plugins/{tfbz-*,tfibz-*,tbz-*,tfibuzzzone-*,tmdb-backfill,179a477a-*} \
     wp-content/themes/179a477a-813d-4255-8c88-1838549fff48
   wp db export ~/tfbz-db.sql
   tar -chzf ~/tfbz-uploads.tgz wp-content/uploads
   wp db prefix
   wp cron event list > ~/tfbz-cron.txt
   ls -lh ~/tfbz-*
   ```

   All four files should have a size above zero. Type `exit`.
10. Download them to your computer:

    ```sh
    sftp tfibuzzzone.wordpress.com@sftp.wp.com
    get tfbz-code.tgz
    get tfbz-db.sql
    get tfbz-uploads.tgz
    get tfbz-cron.txt
    exit
    ```

11. Keep a second copy somewhere private. Do not put the database or uploads in GitHub. After the move is finished, delete the four files from WordPress.com.

## Part C. Build the site on the new server

12. Upload the files: `scp tfbz-code.tgz tfbz-db.sql tfbz-uploads.tgz USER@NEW-SERVER:~/`
13. Connect with `ssh USER@NEW-SERVER`, then install WordPress files. Use the prefix from step 9 in place of `wp_`:

    ```sh
    cd SITE-FOLDER
    wp core download --version=7.2
    wp config create --dbname=DB-NAME --dbuser=DB-USER --prompt=dbpass --dbprefix=wp_
    wp config set DISABLE_WP_CRON true --raw
    ```

    Turning WordPress cron off stops imports and publishing while you test.
14. Restore the code, images and database:

    ```sh
    tar -xzf ~/tfbz-code.tgz
    tar -xzf ~/tfbz-uploads.tgz
    wp db import ~/tfbz-db.sql
    ```

15. Install the third-party plugins you want to keep. The database already remembers which plugins are active:

    ```sh
    wp plugin install jetpack akismet gutenberg image-optimization page-optimize \
      gravatar-enhanced aryo-activity-log --skip-plugins --skip-themes
    ```

    See `wordpress/config/plugins.json` for the rest. WordPress Agent (`big-sky`) belongs to WordPress.com and may not be available elsewhere.
16. Change the address to the test address. Read the first result before running the second command:

    ```sh
    wp search-replace 'https://tfibuzzzone.com' 'https://TEST-ADDRESS' --all-tables-with-prefix --skip-plugins --skip-themes --dry-run
    wp search-replace 'https://tfibuzzzone.com' 'https://TEST-ADDRESS' --all-tables-with-prefix --skip-plugins --skip-themes
    ```

17. Finish the setup:

    ```sh
    wp option update blog_public 0
    wp rewrite flush --hard
    wp cache flush
    wp plugin list --status=active
    wp theme list --status=active
    ```

18. Open `https://TEST-ADDRESS/wp-admin` and sign in. If you normally sign in through WordPress.com, first set a password: `wp user list`, then `wp user update YOUR-USER --prompt=user_pass`.

If the site shows an error, run `wp plugin list --skip-plugins --skip-themes`, deactivate the plugin named in the error log, and try again.

## Part D. Reconnect and test

19. In wp-admin, re-enter the TMDB key, the Google AI key if used, and the audit plugin's GitHub token. Leave Jetpack disconnected on the test address. If it offers a choice, pick Safe Mode, so it does not disturb the live site.
20. Check on a phone and a computer: home, `/movies/`, one film, one person, `/box-office/`, `/blog/`, one article, `/ott/`, `/tbz-app/`, search, and a page that does not exist.
21. Compare counts. The first two should be at least 41 and 186:

    ```sh
    wp post list --post_type=page --post_status=publish --format=count
    wp post list --post_type=post --post_status=publish --format=count
    wp post list --post_type=tfbz_movie --post_status=publish --format=count
    wp post list --post_type=tfbz_person --post_status=publish --format=count
    ```

    Movie and people counts should be close to those in `wordpress/catalog/manifest.json`.
22. Set up email sending (SMTP) with your host, and automatic backups. WordPress.com did both for you.

## Part E. Go live

23. Choose a quiet hour. If anything changed on the old site since step 9, repeat steps 9 to 17 with a fresh database and uploads copy. Then change the address back:

    ```sh
    wp search-replace 'https://TEST-ADDRESS' 'https://tfibuzzzone.com' --all-tables-with-prefix --skip-plugins --skip-themes
    wp option update blog_public 1
    wp cache flush
    ```

24. Add `tfibuzzzone.com` and `www.tfibuzzzone.com` to the new hosting account and remove the test password. In your domain's DNS settings, point the A record (and `www`) to the new server's IP address. **Do not change the MX or TXT records**, or your email may stop. Write down the old values first. The change can take up to a day or two to reach everyone.
25. When the domain opens the new server, turn on SSL for it and check that `https://tfibuzzzone.com` shows no warning.
26. Turn scheduled jobs on. Run `wp config delete DISABLE_WP_CRON`, compare `wp cron event list` with `tfbz-cron.txt`, and add the host cron command `wp tfbz-audit tick` from `automation/README.md`.
27. Reconnect Jetpack and turn on downtime monitoring.
28. Update the Claude scheduled tasks. Their prompts use WordPress.com site ID 258869191, so connect the new site, replace the ID, test one task by hand, then turn them on.
29. Repeat the checks in step 20 on the real address.
30. Keep the WordPress.com site and plan for at least two to four weeks. **To undo the move, put the old DNS values back.** Your domain may be registered through WordPress.com. If so, keep renewing it there or transfer it before closing the account.
