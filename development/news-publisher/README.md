# TFIBuzzZone WordPress news publisher

This candidate moves the publication step from the previous n8n workflow into WordPress. The site checks its existing editorial queue hourly from 7 AM through 10 PM IST. Each run selects the longest-waiting pending posts under the configured release author and approval tag, with a minimum of two and a configurable maximum of two or three. The publisher records the last scheduled result in WordPress and leaves publication disabled until configured.

## Validate and activate

1. Verify the existing release author, approval tag and scheduled publishers on the target WordPress site. Only trusted editors should be able to put posts into this queue. The designated author must have publish permission.
2. Install the plugin on private staging. Under **Settings → TFIBuzzZone News Publisher** set the release author and approval tag IDs. Leave publication disabled and use **Preview approval queue** to confirm the selected IDs. Check one, two and three eligible posts, an unrelated pending article and withdrawal of approval after queue selection.
3. Enable publication on staging and confirm a real host-triggered run in the settings panel. Check the resulting posts, the Newsroom and the RSS feed. Confirm that the host reliably runs due WP-Cron events even when visitor traffic is low.
4. Before activating publication on production, pause any old publisher writing to the same queue and verify there is no batch in flight. Configure the verified production IDs and dry-run the queue there. Once enabled, confirm the next unattended run, the published IDs and the Newsroom/RSS read-back. Disable the new publisher to pause it. Deactivation removes its scheduled hook.

Approval applies to individual articles. Editors should remove the approval tag before revising or withdrawing a queued post, then apply it to the final approved version. The publisher rechecks status, author, tag and modification time before writing. A failed or partial batch is visible in the status panel, and eligible posts can be considered in the next hourly slot. A failed run can leave fewer than two posts published if a write fails during the batch.

## Local checks

Run `php -l tfbz-news-publisher/tfbz-news-publisher.php` and `php test-queue.php` from this directory. The queue test uses WordPress doubles. The host scheduler, database claim and production cache behavior require staging and live verification.

## Unattended official news briefs

The separate `tfbz-official-news` plugin reads the official YouTube feeds of Mythri Movie Makers and Geetha Arts. It checks the channel and upload identifiers, matches a single published Telugu film in the WordPress catalog and confirms the exact video and publisher through YouTube oEmbed. The second check builds a fact-only brief with an untouched standard YouTube embed and an expandable Sources section. It skips stale uploads, ambiguous titles, promotional coverage, duplicates and any saved draft that differs from the generated revision. It requires neither external AI nor an editor approval tag.

The plugin supports official trailers, teasers and theatrical release announcements with an explicit day, month and year in the verified upload title. It never infers a date from a release window or from the catalog. Conflicting dates from verified candidates in the same run stay unpublished. Release-date briefs report what the studio announced and do not overwrite catalog dates. Other stories follow their existing editorial process.

On staging, install the `tfbz-official-news` directory as its own plugin, leave publishing disabled and select **Check sources without publishing** under **Settings → TFIBuzzZone Official News**. Verify that WordPress can reach both YouTube feeds and oEmbed, and that the Telugu category and newsroom author resolve. Compare any proposed post to the video and film record, then verify a scheduled run before enabling the production settings. The settings page shows the next cron check, most recent preview and most recent scheduled run. Check the resulting article, category and RSS feed for live verification. Disabling the checkbox pauses publication and deactivating the plugin removes its cron hook.

Run `php test-official-news.php` for the fixture-based workflow checks.
