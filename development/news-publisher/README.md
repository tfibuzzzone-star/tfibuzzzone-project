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

The separate `tfbz-official-news` plugin starts with the official Mythri Movie Makers and Geetha Arts YouTube Atom feeds. Administrators manage the list under **Settings → TFIBuzzZone Official News**, with one `channel ID | @handle | studio name` per line. Add only channels verified as official and cleared for the intended use, then run the source preview. An empty list pauses intake. WordPress schedules an hourly backup. The separate GitHub Actions workflow wakes WP-Cron every 30 minutes on the default branch when `TFBZ_NEWS_CRON_ENABLED=true` and a matching `TFBZ_NEWS_CRON_TOKEN` is configured, through the authenticated intake endpoint. A host cron can wake WP-Cron instead. It verifies the studio, video, title and published date against the feed and YouTube oEmbed, requires a unique Telugu catalog match, and skips stale uploads, rumours and conflicting release dates. It gives the generation stage only the verified facts. WP-Cron timing depends on the host's cron runner.

An editor or an approved upstream integration can also supply a verified brief through WP-CLI. This accepts second-hand sources without scraping unapproved publications. The caller supplies an event ID, exact official title, media type, editorial category, source classification, evidence and source URLs. For a newly announced title, the caller can also supply the verified lead's WordPress person ID. Evidence must already be checked against sources permitted by the Source Register. Official items and verified second-hand briefs receive a separate factual check against the evidence before unattended release. First-hand briefs supplied through WP-CLI remain drafts unless handled by the official-source scheduler.

Automatic publishing is limited to Telugu movies, series and originals, including releases, official promotional material, professional cast and industry news, and verified ticket prices. Second-hand automated briefs must include `story_kind` set to one of `release`, `released`, `streaming`, `premiere`, `teaser`, `trailer`, `glimpse`, `poster`, `cast`, `production`, `celebrity` or `ticket-pricing`. The brief must match a Telugu title and cite a verified non-TMDB news source. TMDB remains available for title validation and cleared imagery. Each automated body must contain at least 250 characters of prose before the source drawer and reject repeated lines. Unsupported or thin stories stay unpublished.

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

### Scheduled second-hand intake

Point `TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED` at an HTTPS JSON feed operated by the newsroom or another approved evidence provider. It returns an object with a `briefs` array. A second-hand brief contains the usual fields, `is_second_hand: true`, and `verification_sources`. Each verification source includes `name`, `url`, and an exact `quote` from a corroborating source independent of the reports in `sources`. Use primary announcements for material facts wherever available.

The cron checks up to three unprocessed briefs per run. Before publication it verifies that the corroborating links respond and contain the supplied excerpts. The separate editorial model checks any material claim against the evidence and independent excerpts, then WordPress verifies the artwork and exact saved revision. ABORT, failed checks and unavailable artwork stop release. Headlines and main copy exclude second-hand publisher names, and the collapsed **Source +** drawer displays reporting and corroborating links. A registered source feed is required for scheduled second-hand ingestion. The code does not crawl unconfigured publishers.

### Configure and test

- Install the plugin on private staging. Build the ZIP from the repository root by copying `development/news-publisher/tfbz-official-news/` into a temporary package directory, and copy `prompts/editorial_master_prompt.md` into the plugin's `prompts/` folder before zipping. The generator also resolves the canonical prompt directly from a repository checkout.
- For AI-assisted breaking news, configure `TFBZ_EDITORIAL_OPENAI_KEY` and `TFBZ_EDITORIAL_OPENAI_MODEL` in **Settings → TFIBuzzZone Newsroom**. Use a Chat Completions model that supports JSON mode. Confirm the scoped author can edit posts and upload media. Keep cron disabled until the manual preview works.
- The site owner recorded clearance on 7 December 2026 for news poster and backdrop storage and display. Artwork is enabled by default on the official and editorial runners. Set `TFBZ_EDITORIAL_TMDB_ARTWORK` to `false` to disable it. Approved portraits may be identified by `TFBZ_EDITORIAL_CLEARED_MEDIA` (array of attachment IDs) or a media attachment clearance flag set by the editor.
- Under **Settings → TFIBuzzZone Official News**, use **Check sources without publishing**, or run `wp tfbz editorial <verified-brief.json> --author=<id> --preview`. Without `--preview`, eligible second-hand briefs publish after the same checks as scheduled runs. The separate approved queue also handles ordinary editorial drafts. Existing photos and review or tracker data need their own recorded clearance.
- Run `php test-editorial.php`, `php test-official-news.php` (requires SimpleXML), and `php test-queue.php` in this directory.

Disable the official ingestion option to pause scheduled drafting. Deactivation clears its cron hook. Existing drafts remain reviewable.

See the [central catalog automation configuration](../central-catalog/README.md#automation-configuration) for the current WordPress settings, scheduler token and feed formats.

The default Hybrid mode can use zero-token templates for verified news whenever the optional AI editor is unavailable. A template that cannot meet the publication checks stays unpublished. The model defaults to `gpt-4o-mini`.
