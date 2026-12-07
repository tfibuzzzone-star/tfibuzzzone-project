# TFIBuzzZone n8n hosting package

WordPress stays on WordPress.com. This package runs n8n and its PostgreSQL database on a separate Docker host. The initial workflow checks the public homepage and movie API every 15 minutes. It makes read-only requests over HTTPS, retries transient failures once and records results in n8n. The existing 15 [orchestration workflows](../../orchestration/n8n/README.md) are sandbox candidates. They need separate validation and, where applicable, production adapters and approval before activation.

## Install on a Docker server

Use Docker Engine and the Compose v2 plugin on a server that can pull the pinned n8n and PostgreSQL images and reach `tfibuzzzone.com` over HTTPS. Budget disk space for both unpacked images, upgrades and retained database backups. On a shared host, choose an unused loopback port. The database uses an internal network. n8n uses a host loopback listener for administration and has outbound access for the checks.

Clone the private repository and check out the reviewed commit. At the repository root, run:

```sh
cd deploy/n8n
umask 077
install -m 600 .env.example .env
```

Set `POSTGRES_PASSWORD` and `N8N_ENCRYPTION_KEY` to independent random values, for example from two invocations of `openssl rand -hex 32`. Keep the encryption key in the host's secret storage. Preserve it for restores. Changing the PostgreSQL password in the environment file requires rotating the database role password too.

```sh
docker compose config --quiet
docker compose pull
docker compose up -d --wait
docker compose ps
docker compose logs --tail=100 n8n
```

First start imports and publishes the monitor. The run marker lives with the persistent n8n files. Later restarts preserve the workflow and its activation state. For remote administration, forward the loopback port over SSH. Use the same port on both sides if you changed it.

```sh
ssh -N -L 5678:127.0.0.1:5678 user@your-server
```

Open `http://localhost:5678` and create the owner account. In **Executions**, confirm that the scheduled workflow succeeds within one 15-minute interval and that both HTTP nodes ran. A failure is visible in the execution log. This package does not configure external alert delivery. Keep the port private until a TLS proxy and appropriate access controls are configured. If adding webhooks later, document the public URL and proxy trust settings before exposing a listener.

## Runtime and operations

`Schedule Trigger → homepage HEAD and movie API GET → n8n execution history (PostgreSQL)`. The WordPress requests use no credentials. The site continues to own its data and any native scheduled jobs. This stack does not duplicate a WordPress publishing or ingest job.

- **Pause and resume** in the n8n editor by unpublishing and publishing the monitor. Verify the next expected run before closing an incident.
- **Back up** the PostgreSQL database and the n8n state volume as a pair. Save the encryption key separately in the secret store. For a consistent backup, stop n8n while taking both snapshots. A logical database backup can be created with `docker compose exec -T database pg_dump -U n8n -d n8n -Fc > n8n.dump`. Store the dump and state-volume archive in restricted backup storage and verify their hashes. Resume n8n with `docker compose up -d --wait`.
- **Restore** to an isolated Compose project with the same image digests and encryption key. Start only the database, then load the dump into its fresh database with `docker compose exec -T database pg_restore -U n8n -d n8n --exit-on-error < n8n.dump`. Restore the companion state volume before starting n8n. If rehearsing separately, use a different loopback port and avoid running two active copies of the same schedule beyond the test. Confirm workflow settings, run history and the next execution.
- **Upgrade** by backing up both volumes, testing new digests against a copy and comparing the workflow result before promoting. Roll back an incompatible upgrade by restoring the paired backups and prior digests. Avoid starting an older image against a database already migrated by a newer one.

## Adding a production job

Document the source, trigger, target and owner in the workflow change. Confirm source permissions and whether WordPress already runs the job. Test with a dedicated least-privilege credential against staging. For writes, validate inputs, make retries idempotent, and verify the result by reading the record back. Attach the execution and rollback evidence to the change. Use the [site deployment guide](../../site/deployment.md) for the WordPress release path.
