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

## From sources to WordPress drafts

The separate `tfbz-official-news` plugin starts with the official Mythri Movie Makers and Geetha Arts YouTube Atom feeds. Administrators manage the list under **Settings → TFIBuzzZone Official News**, with one `channel ID | @handle | studio name` per line. Add only channels verified as official and cleared for the intended use, then run the source preview. An empty list pauses intake. WordPress schedules an official-news check every 30 minutes. The separate GitHub Actions workflow wakes WP-Cron every 30 minutes on the default branch when the repository variable `TFBZ_NEWS_CRON_ENABLED` is `true`. A host cron can wake WP-Cron instead. It verifies the studio, video, title and published date against the feed and YouTube oEmbed, requires a unique Telugu catalog match, and skips stale uploads, rumours and conflicting release dates. It gives the generation stage only the verified facts. WP-Cron timing depends on the host's cron runner.

An editor or an approved upstream integration can also supply a verified brief through WP-CLI. This accepts second-hand sources without scraping unapproved publications. The caller supplies an event ID, exact official title, media type, editorial category, source classification, evidence and source URLs. For a newly announced title, the caller can also supply the verified lead's WordPress person ID. Evidence must already be checked against sources permitted by the Source Register. Editorial briefs supplied through WP-CLI remain drafts. Verified official items entering through the studio channels receive a separate factual check against the evidence before unattended release.

```json
{
  "event_id": "film-title-official-trailer-2026",
  "title": "Film Title",
  "year": 2026,
  "media_type": "movie",
  "category": "Telugu Cinema",
  "is_second_hand": false,
  "evidence": "Verified factual text supplied by the editor",
  "sources": [{"name": "Verified studio", "url": "https://example.test/source"}]
}
```

`editorial.php` loads the versioned [master prompt](../../prompts/editorial_master_prompt.md), requests JSON from the configured OpenAI Chat Completions model, and checks the exact fields, verified source links and numeric values before handing a result to the draft runner. An ABORT, invalid response, or failed generation exits before saving media or a post. The body uses a limited HTML allowlist. Every story includes a collapsed **Source +** drawer. In second-hand articles the publisher names and citations appear there. The official YouTube embed survives the upgrade. Event and video identities prevent duplicate draft creation.

`artwork.php` reuses the server-side TFIBuzzZone TMDB Connection. It searches the requested API media type, requires one exact title match and checks the release year when supplied. It prefers a widescreen backdrop, then a poster, downloads only a validated TMDB image URL and uses WordPress's POST `/wp-json/wp/v2/media` controller. The media ID becomes the draft's featured image. No image generator runs here. When no TMDB image is available for a newly announced title, the verified lead's cleared WordPress profile photo is reused if available. Without cleared artwork an official item fails the unattended publication check, while an editorial draft can still be created.

### Configure and test

- Install the plugin on private staging. Build the ZIP from the repository root by copying `development/news-publisher/tfbz-official-news/` into a temporary package directory, and copy `prompts/editorial_master_prompt.md` into the plugin's `prompts/` folder before zipping. The generator also resolves the canonical prompt directly from a repository checkout.
- Configure `TFBZ_EDITORIAL_OPENAI_KEY` and `TFBZ_EDITORIAL_OPENAI_MODEL` in the host's secret-backed WordPress configuration. Use a Chat Completions model that supports JSON mode. Confirm the scoped author can edit posts and upload media. Keep cron disabled until the manual preview works.
- The latest Source Register entry covers TMDB film metadata and calls for separate artwork review. Once image storage and editorial display are cleared and recorded there, enable `TFBZ_EDITORIAL_TMDB_ARTWORK` in WordPress configuration. Approved portraits may be identified by `TFBZ_EDITORIAL_CLEARED_MEDIA` (array of attachment IDs) or a media attachment clearance flag set by the editor.
- Under **Settings → TFIBuzzZone Official News**, use **Check sources without publishing**, or run `wp tfbz editorial <verified-brief.json> --author=<id> --preview`. An explicit run without `--preview` can only create a draft. Eligible scheduled official stories publish only after the second evidence check, artwork validation and read-back of the exact saved revision. The separate approved queue handles editorial drafts. Existing photos and review or tracker data need their own recorded clearance.
- Run `php test-editorial.php`, `php test-official-news.php` (requires SimpleXML), and `php test-queue.php` in this directory.

Disable the official ingestion option to pause scheduled drafting. Deactivation clears its cron hook. Existing drafts remain reviewable.
