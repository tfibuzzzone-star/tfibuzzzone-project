# Deploy and restore TFIBuzzZone

Read the [project blueprint](../docs/blueprint.md), [production handoff](README.md), [100-step recovery runbook](runbook.md) and [live snapshot](snapshot/README.md). The default branch contains candidate component code, editorial rules, visual prototypes, CI and captured runtime evidence. WordPress.com Atomic serves the site. The active project packages, uploads and operational database must be obtained before reproducing production.

## How a request is served

A visitor follows the WordPress permalink to a page, news post, movie, person or taxonomy archive. WordPress passes the route through its theme template. The template combines block content, header and footer parts, synced patterns, dynamic plugin rendering, global styles and loaded assets. Film plugins provide post types and metadata. A film uses taxonomy terms for discovery, person IDs for credits, attachment IDs and external references for artwork, and separate verified records for critic and box-office views. The source register governs what may feed the site.

An editor reviews sources and artwork, and a data owner records IDs, provenance and the proposed before/after values. The release owner verifies those values against the staging environment and applies the approved change-set. Read back the change and collect visual and data evidence. Scheduled WordPress data jobs must be inventoried from the host because the repository does not establish which jobs are running.

## Assemble the release inputs

1. Resolve the Git commit and record the platform, WordPress and PHP versions, active theme and all plugin versions. Compare the [historical production inventory](production-inventory.json) with a fresh host read. WordPress.com reported zero GitHub deployments during this audit. Identify the actual install path and owner.
2. Obtain the deployed theme tree and project-owned plugin packages through authorized hosting access or owner-supplied archives. Include must-use plugins where accessible, the theme JSON, templates, patterns, CSS and JavaScript, fonts and licence files, icons, images, dependency manifests and build tools. Collect runtime package checksums before changing anything. Recover upstream dependencies from pinned versions and capture package source and licence. Match repo candidates by SHA-256 or record the exact differences before replacing a deployed component.
3. Obtain a full database and uploads backup from the host for private staging. Record capture time, checksum, access role, location and restore owner. Confirm routes, redirects, rewrite rules, core environment settings, scheduled hooks, plugin options, menus, block overrides, revisions, custom metadata and comment policy. Use a host export or operator-provided artifact delivered through an access-controlled channel. Keep credentials and restricted data in their approved stores.
4. Build a media manifest keyed to the film, person or page ID. Record original source, WordPress attachment ID, hosted filename, dimensions and checksum, alt text, crop, licence scope, credit and approved fallback. Add owned or cleared binaries only after checking distribution terms. Font URLs and font-face declarations alone leave a dependency on an external or untracked binary.

## Rehearse in private staging

1. Provision the same PHP and WordPress runtime. Close public indexing and isolate outbound mail, social publishing, payments and scheduled imports. Record the staging URL and the operator responsible for approvals.
2. Install the exact dependency packages and restore the database and uploads following the hosting provider's import procedure. Preserve source IDs through a database restore. For a content-only migration, explicitly map post, attachment, taxonomy, template, navigation and synced-pattern IDs. Use WordPress-aware URL replacement for serialized values. Check the [snapshot](snapshot/README.md) alongside the restored data.
3. Verify the homepage, newsroom, article, film archive, single film, person, search, all five taxonomy views and missing-page handling. Check 375 px and 1440 px plus the widths specified in the project acceptance rules. Confirm poster and portrait crop, fallback, text contrast, icons, font loading and Telugu rendering. Check sitemap, metadata and canonical URLs against the intended staging settings.
4. Compare film and people counts by status, resolve representative credits and attachments, verify each release's source and rights checks, and review critic, audience and box-office visibility. Confirm redirects, caching, cron hooks, permissions and outgoing integrations. Run applicable repo checks and the staging regression list. Record failures and owner in the release evidence.
5. Rehearse rollback with the pre-change backup and prior packages. Verify homepage, key catalog routes and background jobs after recovery. Record actual restore time and data loss window.

## Release and rollback

Apply the exact reviewed revision only after the release owner verifies staging and confirms scope, timing and rollback artifact. Package each changed component separately for WordPress.com, verify its checksum after upload, and read back relevant files and settings. Run production smoke checks for the homepage, one film, one person, a taxonomy, an article, fonts, icons and media. If verification fails, stop further mutations, restore the prior package or state for the affected component and recheck. Use the [recovery runbook](runbook.md) for escalation and verification.

## n8n

The [separate n8n hosting package](../deploy/n8n/README.md) runs a scheduled, read-only WordPress monitor while the site remains on WordPress.com.

The existing [n8n package](../orchestration/n8n/README.md) contains a Compose stack, a FastAPI control service backed by PostgreSQL and 15 inactive JSON workflows. The runtime flow in the sandbox is manual trigger → authenticated control API → deterministic rules or PostgreSQL state → workflow result. Deployment, editorial publishing, development execution and visual QA report blocked adapters. The production scheduler and any external n8n deployment still require a verified owner and inventory.

Run static checks from the repository root.

```sh
python3 orchestration/n8n/tests/validate_workflows.py
python3 -m unittest discover -s orchestration/n8n/tests -p 'test_*.py'
```

For an isolated import test, follow the package README and choose a tested n8n version. Store the encryption key, DB credentials and control token in a secret manager. Validate Compose, import workflows inactive, bind test credentials and exercise manual dispatch, messaging and failover with synthetic records. Record the tested version and logs. Before any production cutover, inventory enabled workflows and schedules, node versions, credential types, webhook owners, state and backups. Test idempotency, retry limits, recovery, access control and restore of PostgreSQL and encrypted credential state. Connect a production service only after its adapter and ownership meet the repository's [acceptance rules](../docs/plan/13-preproduction-gates.md). Roll back by deactivating the changed workflow, restoring the prior definition, verifying pending work and replaying only operations known to be safe.
