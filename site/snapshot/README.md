# Production snapshot

This is an audit and reconciliation snapshot for the private TFIBuzzZone repository. The capture used WordPress.com editor reads and the site's anonymous REST API on 1 December 2026 Singapore time. The catalog manifest records the actual UTC capture window. Read [the handoff](../README.md) and [deployment guide](../deployment.md) before attempting a rebuild.

## Files and relationships

| Path | What it contains |
| --- | --- |
| `catalog/movies.json` | WP ID, title, URL, plain-text description, excerpt, release dates and status, year terms, runtime as stored, language, trailer, artwork reference, source, SEO, credits and taxonomy IDs. |
| `catalog/people.json` | WP ID, name, description, profession, biography and source, portrait reference and featured attachment ID. |
| `catalog/film-taxonomies.json` | Language, genre, year, actor and director terms with WordPress IDs. |
| `catalog/media-references.json` | Public REST attachment references, titles, captions, alt text, MIME type and dimensions where present. |
| `catalog/manifest.json` | Endpoint totals, field coverage, credit validation findings and file checksums. |
| `design/` | Serialized homepage, templates, parts and synced patterns, registered pattern index, global style settings and CSS, and rendered homepage stylesheet, script, font and icon references. |
| `design/served/` | Served theme settings, stylesheet and navigation script, ten font binaries with OFL notices, site icon and asset checksums. |
| `public-content-index.json` | Published pages, posts, critic reviews and box-office REST index, with public SEO fields for pages and posts. |
| `site-settings.json` | Read-back of active theme, locale, timezone, homepage, posts page, permalink and site identity settings. |

A movie's `credits[].person_id` links to a person's `id`. The original serialized credits also remain in `meta.tfbz_credits`. Free-text credits can provide context where structured relationships are incomplete. Taxonomy IDs are scoped to the corresponding taxonomy. `featured_media` links to an attachment when it is present in the public media collection. Compare media by stable reference and verified content hash when moving between sites. Use the year taxonomy as recorded. Empty fields and unresolved links are coverage gaps. Movie and person IDs are WordPress post IDs on site 258869191. External identifiers can exist in plugin or database data outside this public snapshot.

The catalog capture excludes protected movie and person bodies, private statuses, unapproved numeric third-party rating inputs and artwork binaries. WordPress advertised 100 public-media rows and returned 99 attachments. The media list also cannot establish rights, asset availability or coverage of external URLs. URLs retain a small allowlist of query fields for common public links. Some references are thumbnails or remote embeds. Verify the identity and permission for each image before copying or reusing it. The captured role of an image comes from the WordPress field, while visual treatment such as background, overlays, border, aspect ratio, object fit and contrast comes from the theme, template, plugin and CSS. See the [artwork specification](../../docs/plan/12-artwork-and-media.md) and [design tokens](../../docs/plan/01-design-system.md).

## Field coverage on 1 December

The REST snapshot contains 1,698 movies and 1,422 people. It found 1,694 films with year terms, 89 runtime values and 527 films with structured film-to-person credits. All parsed person IDs resolve. There are 174 explicit poster references and 78 films with a featured attachment ID, with possible overlap. The exposed portrait URL and featured attachment fields were empty on all 1,422 people. This measures exposed fields. Other templates and plugins can supply artwork through fallbacks or additional storage. See [the manifest](catalog/manifest.json) for the full counts.

## Refresh and compare

1. Run `python3 site/capture-public-catalog.py /tmp/tfibz-catalog-next` from the repository root using a fresh output directory.
2. Compare IDs, data fields and coverage with the tracked catalog. REST pagination verifies counts and uniqueness across pages. Changes to individual records during a capture can still occur. Re-run during a quiet interval for release evidence.
3. Review changed descriptions and source references against the owner's editorial and reuse rules. Keep missing values as recorded. For a changed artwork reference, obtain clearance and confirm the rendered result before deployment.
4. Refresh the WordPress editor design artifacts and site settings separately. Keep serialized block comments and reference IDs intact. Capture both source and rendered design evidence for the same revision in staging.
5. Review the diff and checksums before committing. Use a restricted backup for restore operations.

The prior [production inventory](../production-inventory.json) includes private, draft, pending and future statuses. Compare like-for-like totals before treating a difference as drift. The separate article benchmark branch covers layouts and research metadata.
