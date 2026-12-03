# Editorial automation replay

The ChatGPT publisher remains the production schedule until a separately verified cutover. Its manual trigger returned `NOT_FOUND` from a different conversation even though a scheduled run completed. This package provides a conversation-independent operator entry point for articles, reviews, ratings and box-office jobs. It needs a persistent operations host and real per-action adapters. The current [n8n sandbox](../n8n/README.md) supplies neither production credentials nor these adapters.

## Operator flow

Use the same host, database and adapter config for manual and scheduled execution. Restrict host access and the adapter configuration to trusted operators. Put the SQLite database in a private persistent directory on a local filesystem, back it up with the SQLite backup API, and retain it across deployments. A multi-host deployment needs a shared transactional store before enabling this flow on multiple machines.

```sh
python3 orchestration/replay/replay.py --db /srv/tfibz/replay.sqlite run articles 2026-12-03T07:00+05:30 --adapters /etc/tfibz/adapters.json
python3 orchestration/replay/replay.py --db /srv/tfibz/replay.sqlite history articles 2026-12-03T07:00+05:30
```

The adapter file maps each allowed action to a fixed argument list beginning with an absolute executable path. The runner adds the action, original slot normalized to UTC and a unique attempt ID. The adapter must print one JSON object with boolean `verified`, integer `count`, a matching list of unique record IDs or URLs in `records`, and a reason when the count is zero. Only count records that match the original slot and pass verification in WordPress. Article slots require two verified stories by default. Other workflows can set a minimum based on the task.

A verified slot returns its stored result without dispatching the adapter. A timeout, invalid adapter result or short batch becomes uncertain. Inspect the live WordPress records, withhold replay while a worker may still be running, then record what you found:

```sh
python3 orchestration/replay/replay.py --db /srv/tfibz/replay.sqlite reconcile ATTEMPT_ID retry-safe --evidence 'WordPress read-back reference and what remains'
```

Use `verified` instead of `retry-safe` if read-back confirms completion. A process crash can leave a running claim. Confirm that the old worker and any downstream writers have stopped before using `--worker-stopped`. A new attempt must skip already applied records and complete the missing work. Never backdate published stories to make a missed slot look successful.

## Authoring and testing production adapters

- **Articles and reviews** match canonical film or event, source and stable record identity before writing. Reuse a draft or previously published record when replay finds one. Apply editorial and artwork permissions before publishing.
- **Ratings** reconcile against eligible underlying records and the applicable formula revision. Preserve the distinction between critic and audience ratings. Verify the published result and input counts.
- **Box office** reconcile using canonical film ID, reporting period, territory, currency and metric. Preserve source provenance and existing approved values when a retry has no new evidence.
- Every adapter must support record-level idempotency, including concurrent attempts for different slots and upstream writes that succeeded but lost their responses. Do not use the attempt ID as a record deduplication key. Record the exact before and after state and verify the outcome through a separate read. Route both scheduled and manual launches through the same coordinator.
- Rehearse one real staging run per action, a repeat of a completed slot, overlapping dispatches, and a partial write followed by reconciliation and replay. Confirm the prior publisher is paused at cutover before activating a replacement schedule.

The CLI does not repair the ChatGPT service's manual trigger. Until adapters are deployed and staging has verified replay, use the current publisher as the production writer and keep this runner isolated.
