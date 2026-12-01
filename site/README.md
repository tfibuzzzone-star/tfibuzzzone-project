# TFIBuzzZone site handoff

Start with the [project goal](../GOAL.md), [blueprint](../docs/blueprint.md), [design sources](../design/), and [execution plans](../docs/plan/). The [production inventory](production-inventory.json) records observed versions, WordPress IDs, and catalogue totals. The [100-step runbook](runbook.md) covers capture, staging, launch, and recovery. The [production snapshot](snapshot/README.md) contains captured design and catalog data. The [deployment guide](deployment.md) covers the remaining inputs and the staging, release, and rollback sequence.

| Area | Tracked source or recovery owner | Evidence still required |
| --- | --- | --- |
| Blueprint and design | [Blueprint](../docs/blueprint.md), [design system](../docs/plan/01-design-system.md), [prototypes](../design/), [block snapshots](../implementation/) | Compare edited templates and patterns with WordPress. |
| Production theme and plugins | WordPress.com Atomic; [component candidates](../development/) in GitHub | Export exact deployed packages. Compare hashes and track project-owned source after review. Record package origin for managed dependencies. |
| Database and configuration | Restricted hosting backup; sanitized settings and schemas in this repository | Obtain a recoverable snapshot with timestamp, checksum, and restore access. Reconcile settings, custom fields, taxonomies, statuses, and relationships. |
| Metadata | WordPress catalogue; experimental [article benchmark metadata branch](https://github.com/tfibuzzzone-star/tfibuzzzone-project/tree/data/article-benchmark-metadata-v1/metadata) | Review the branch separately. Export approved, portable metadata and verify counts against WordPress. |
| Posters, portraits, and media | WordPress Media Library and rights register | Obtain permitted originals, attachment mapping, checksums, rights evidence, and approved fallbacks. |
| Reviews, ratings, and box office | WordPress records and private source register 939; [data rules](../docs/plan/09-data-source-runbook.md) | Capture production records in the restricted backup and reconcile eligibility, approval, and provenance. |
| Articles and drafts | WordPress posts and pages; [article prototype](../design/round6/Article.html) | Export WordPress content to restricted storage and reconcile bodies, revisions, bylines, status, and media references. |
| Automation and QA | [Actions](../.github/workflows/) and [n8n sandbox](../orchestration/n8n/) | Inventory actual scheduled production jobs and owners. Run acceptance on a restored site. |

## Runtime and data flow

WordPress runs PHP 8.4. WordPress blocks, HTML, CSS, and JavaScript render and enhance the frontend. Custom PHP plugins register records, ingest approved data, and render film discovery, reviews, and box-office panels. The separate n8n sandbox uses Python/FastAPI, PostgreSQL, JSON workflow definitions, and Docker Compose.

Source discovery → permission and provenance check → editorial approval → WordPress records → eligibility filters and rendering → public pages. See the [source runbook](../docs/plan/09-data-source-runbook.md) for film matching, critic permissions, and box-office cutoffs.

## Storage and acceptance

Keep project-owned code, sanitized metadata, restore instructions, and a backup manifest in the private repository. Store the full database, WordPress content export, restricted media, and personal information in access-controlled backup storage. Put stable storage references and checksums in the manifest. Manage credentials in a secret store.

For each backup, record artifact type, capture time and timezone, storage reference, SHA-256, restore owner, source environment, and last verified restore result. Background backups are reported by WordPress.com. The current plan returned no self-service download or restore controls. The Atomic content export is available through [wp-admin Export](https://tfibuzzzone.com/wp-admin/export.php). Confirm its contents during staging import. A WordPress content export and a full database plus media backup serve different recovery needs.

The site is ready for a recovery handoff after an independent operator restores the release in private staging and verifies data counts, media availability, public visibility, and rollback. Production homepage page 7 is a draft. See the [homepage rollback note](../implementation/homepage/HOMEPAGE-SWITCH.md).
