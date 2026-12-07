# TFIBuzzZone Central Catalog

The Directory already owns `tfbz_movie` and `tfbz_person`. The historical backfill plugin artifact uses `_tfbz_tmdb_movie_id`, `tfbz_source_url`, `tfbz_release_date` and `tfbz_original_language` on `tfbz_movie`. The repository includes the production catalog snapshot and Official News plugin. The historical importer source was inspected from the workspace's `tmdb-backfill.zip` deployment artifact.

The catalog plugin exposes `/wp-json/wp/v2/tfi_title` and `/wp-json/wp/v2/tfi_person` as REST aliases for the existing post types. Title records on the existing type can have `media_type=tv`. No CPT slug, post ID, rewrite, taxonomy, existing API route or template changes during installation. The REST fields are read-only in both the alias and original catalog responses. They resolve the existing keys and local attachment IDs plus new fields where needed. An absent number is returned as `null`. The plugin uses the WordPress options table's unique option-name index to claim synced identities `movie:<id>`, `tv:<id>` and `person:<id>` in separate key namespaces. It checks historical post meta and TMDB source URLs for collisions on lookup so an existing duplicate returns a conflict and is never silently merged.

## Local-first contract

1. External readers use `GET /wp-json/wp/v2/tfi_title?tmdb_id=123&media_type=movie`, `GET /wp-json/wp/v2/tfi_title?title=Example&year=2026&media_type=tv`, or `GET /wp-json/wp/v2/tfi_person?tmdb_person_id=456`. `title` is also supported for exact person names. Lookups return a WordPress collection. It contains zero or one eligible record; HTTP 409 means an identity conflict. TMDB's numeric ID is scoped by media type, with movies the default for exact title queries.
2. After a miss, an authorized worker can `POST /wp-json/tfbz-catalog/v1/sync` with `{"kind":"movie","tmdb_id":123}` or `{"kind":"movie","title":"Example","year":2026}`. The request uses WordPress authentication with create/publish capabilities for the target CPT and `upload_files`. WordPress-native automation calls the same resolver in process. The lookup checks drafts and other nonpublic identities before attempting a write so an editor's reserved record does not fork into a second title. The read-only REST aliases expose published records. The sync may publish a newly created catalog record. It does not publish an existing editorial draft.
3. The sync writes missing title/person data, a bounded set of up to twelve principal cast credits, and local attachment references. It uses the existing TMDB token configured by TFIBuzzZone TMDB Connection and settings in `config/central_sources.json`. Media uploads are serialized per TMDB image path and reuse attachments made by the previous Official News pipeline when their TMDB URL is recorded. When a legacy record exists with a missing ID or artwork, use explicit enrichment with a verified TMDB ID and `"enrich":true`. Existing curated metadata, public URLs and credits are retained. The media policy for new title art and optional person profiles is described below.
4. News reuses a backdrop, then a poster, then a cleared local lead portrait. It stores `related_title_id` and links qualifying posts on the title's content block. Readers can query `/wp-json/wp/v2/posts?related_title_id=123`. A verified report on `tfbz_bo_report` reuses the same artwork and canonical title relationship. Review and report records already relate through `tfbz_review_movie_id` and `tfbz_record_movie_id`. Those are still the write contract for their integrations. An external agent resolves a title with the same REST sync before writing these relationships. The production plugins that render standalone Critic Ratings and Box Office pages are outside this repository, so their existing renderers are not replaced by this PR. New readers can consume title fields from the shared REST response.

## Sources and report contract

- `config/central_sources.json` is the deployable source register for automation. The first-hand allowlist enables the existing verified YouTube studios. Their WordPress source option can select a subset. An empty option pauses official intake. New verified press feeds require a parser and verification adapter before they can be enabled.
- Add cleared second-hand sources to `second_hand.approved_sources` as `{"name":"Outlet","host":"outlet.example","auto_publish":true}`. Existing live clearance lists Sacnilk as citation-only and review RSS for discovery only. No second-hand auto-publication domains, licensed box-office providers or third-party numeric critic-score outlets are populated by default. Being able to corroborate a report does not grant reuse rights. The pipeline still requires live independent corroboration, its second editorial check, and the collapsed Source + drawer.
- Published `tfbz_bo_report` records populate lifetime-to-cutoff values when verified, from a configured approved source, with a recorded reporting cutoff and verification timestamp, worldwide market, all-language scope, and cumulative period. Use the keys `tfbz_record_status=verified`, `tfbz_record_source_type` (producer, distributor, or licensed_provider), `tfbz_record_source_url`, `tfbz_record_reporting_cutoff`, `tfbz_record_last_verified_at`, `tfbz_record_language_scope=all_languages`, `tfbz_record_market=worldwide`, and `tfbz_record_kind=cumulative`. Submit metrics in the explicitly named fields `bo_india_net_cr`, `bo_overseas_usd_m` and `bo_worldwide_cr`. Structured legacy INR crore India net and worldwide gross can be reused with explicit units and a positive value. Overseas values in another currency are left alone. Older reports that lack verification or units remain original source records and do not become central totals.
- A verified newsroom brief may include a `box_office` object with `cutoff`, `verified_at` (ISO 8601 with zone), `source_url` matching a brief citation, `source_type` (producer, distributor, or licensed_provider), `language_scope: "all_languages"`, `kind: "cumulative"`, and any of the explicit metric keys. This object is included in the second evidence check. Publishing recalculates each metric from eligible records, preferring producers, then distributors, then licensed providers, and the latest reporting cutoff within each source class, with provenance retained in protected title meta.
- Published critic inputs need `tfbz_review_status=verified`, a source URL on a configured approved score domain, and `tfbz_review_score_5` within its stated scale. The canonical field is normalized to ten points. Multiple copies of the same source URL count once. A source permission or module change requires refreshing affected titles before claiming a production rollout is complete.

## Staging and cutover

1. Back up the database and existing plugin archives. Package the central and editorial plugins from the repository root:

   ```sh
   build_dir=$(mktemp -d)
   cp -R development/central-catalog/tfbz-central-catalog "$build_dir/"
   cp config/central_sources.json "$build_dir/tfbz-central-catalog/"
   cp -R development/news-publisher/tfbz-official-news "$build_dir/"
   mkdir -p "$build_dir/tfbz-official-news/prompts"
   cp prompts/editorial_master_prompt.md "$build_dir/tfbz-official-news/prompts/"
   (cd "$build_dir" && zip -qr tfbz-central-catalog.zip tfbz-central-catalog && zip -qr tfbz-official-news.zip tfbz-official-news)
   printf '%s\n' "$build_dir"
   ```

2. On staging, disable the Newsroom publish checkbox, pause any active historical import batch during cutover, and activate Central Catalog before upgrading Official News to 1.5.0. Preserve `tfbz_official_news_sources` and the existing TMDB connection. Compare sampled title and person IDs, media URLs, release dates, legacy endpoint responses and detail permalinks. Investigate 409s on ambiguous matches. Legacy records without a TMDB ID can still resolve by exact title and year.
3. Explicitly enrich sampled older titles missing media with a verified ID. Run the same sync twice and confirm stable post and attachment IDs. Try one existing and one missing movie, series and person, and verify a second-hand preview leaves public content untouched. For report fixtures test a verified cumulative figure, an older update, a missing territory, withdrawal, conflicting units and a reviewer without score clearance. Refresh existing affected titles after approvals with `wp eval 'tfbz_catalog_refresh_metrics(123);'` using their WordPress IDs. Legacy values do not receive fabricated scope, currency, timestamps, or accreditation. If a worker dies while holding a `tfbz_catalog_lock_…` option, verify no worker or write is still active, then remove only that stranded lock and retry.
4. Use the **TFIBuzzZone Central Catalog** module settings to turn on News Feed, Box Office Tracker, Critic Ratings, or OTT Originals. Check the site attribution and separately confirm catalog/profile image rights for any uses beyond matched news art. Set `TFBZ_CATALOG_PROFILE_ARTWORK=true` on the WordPress host only when covered. A title without eligible artwork remains ineligible for automated news publication until its assets are enriched or a cleared portrait is available.
5. Enable the **Automatically publish verified news** WordPress option only after staging readbacks, source approvals, and a successful preview. Verify GitHub Actions reaches WordPress and WordPress records a scheduled result. A successful wake-up is not a publication check. For production rollback, disable that checkbox, restore Official News 1.4.0 and deactivate Central Catalog. The catalog posts, media attachments, relationships and identity options remain in WordPress for recovery.

## Automation configuration

| Location | Exact key | Required value |
| --- | --- | --- |
| GitHub Actions repository variable | `TFBZ_NEWS_CRON_ENABLED` | `true` to wake WordPress at minutes 07 and 37 |
| GitHub Actions repository secrets | None for `news-cron.yml` | This workflow only wakes WP-Cron |
| WordPress host secret | `TFBZ_EDITORIAL_OPENAI_KEY` | OpenAI API key |
| WordPress host configuration | `TFBZ_EDITORIAL_OPENAI_MODEL` | Chat Completions model supporting JSON mode |
| WordPress host configuration | `TFBZ_EDITORIAL_VERIFIED_BRIEFS_FEED` | Trusted HTTPS JSON brief feed, required for scheduled second-hand intake |
| WordPress Settings | `tfbz_official_news_enabled` | On after preview |
| WordPress Settings | `tfbz_catalog_modules` | Desired module switches |
| WordPress TMDB Connection settings | `TFBZ_TMDB_CONNECTION_OPTION` | Existing plugin-owned option containing the TMDB bearer token |
| External writer, when used | WordPress application credential | Store with that writer. The GitHub wake-up workflow requires no WordPress credential. |

Box office and review record hooks run when a qualified record is saved. Separate, approved upstream publishers for those records are still needed for automatic ingestion. GitHub's scheduler does not discover or verify their sources.
