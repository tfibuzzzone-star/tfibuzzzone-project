# TFIBuzzZone n8n orchestration — isolated implementation candidate

This package is a sandbox, not an activated workflow system. No n8n instance or credentials are connected from the authoring chat. All 15 workflow exports are inactive, manual-triggered and use an authenticated internal API. The control service cannot write WordPress, GitHub, publish social content, approve an owner decision or invoke either provider. No live register migration. Existing master governance, source register 939 and Coming Soon remain binding. No autonomous agents or real failover claimed.

## Contents
- manifest.json: WF-01–15, purpose and implementation level.
- workflows/: 15 JSON import candidates (n8n HTTP Request v4.2; validate against installed version).
- control/: FastAPI, PostgreSQL transactional state, synthetic fixtures, authenticated endpoints.
- compose.yaml: local n8n + separate PostgreSQL databases + isolated control service.
- tests/: static definition check, deterministic rules, live sandbox integration exercise.
- GitHub Actions: static/unit checks on this branch/PR; no deployment.

Eleven workflows exercise synthetic coordination or deterministic validation; four (development provider invocation, visual QA, deployment, editorial publication) explicitly return BLOCKED_ADAPTER. None is a production pipeline. Review and approval fixtures are not actual signoffs. A model API request is not an existing ChatGPT or Claude session; future adapters need real scoped credentials and execution capability. The sandbox simulates owner names; it does not authenticate actual agent identities.

## Local setup after selecting a tested n8n release
1. Clone the private feature branch, cd orchestration/n8n. Copy .env.example to .env; generate unique strong secrets locally; set N8N_VERSION to a validated release and matching database URL. Do not share secrets in chats or commits. Docker images and dependencies need lock/digest and security review before deployment.
2. Run docker compose config --quiet, then docker compose up -d --build. Open http://localhost:5678, create local owner account. Local-only insecure cookie setting is for loopback development; for hosted use TLS, secure cookies, access controls, private network and change secrets.
3. Import JSONs from workflows/ via n8n UI, or use docker compose exec -u node n8n n8n import:workflow --separate --input=/import (confirm CLI flags for selected version). Create an HTTP Header Auth credential named TFBZ Sandbox Control, header X-Control-Token, value from local CONTROL_TOKEN. Select it on each HTTP Request node. Do not activate/publish schedules.
4. Run WF-01, WF-02, WF-04 manually and inspect actual outputs. All fixture outputs are labeled sandbox. See manifest for blocked adapters. Do not connect live WordPress credentials.
5. Run python tests/validate_workflows.py and python -m unittest discover -s tests -p 'test_*.py'. Run integration test in the control container by copying tests/integration.py into a temporary container path and executing it with Python there. Record real evidence; do not infer n8n import compatibility from static checks.

## Production architecture decision (proposed)
n8n dispatch and retry, PostgreSQL transactions/leases and outbox, scoped OpenAI/Anthropic execution adapters, isolated tool runners, GitHub source/evidence, OpenTelemetry metrics/traces, secret manager and authenticated WordPress write gateway. PostgreSQL must become the sole runtime coordinator only after a planned migration with both teams paused, reconciled GitHub checkpoint state, authorized cutover and rollback; until then this database is sandbox-only. Never maintain two canonical queues. Atomic task/resource locks, identity/role authorization, validated task transition API, idempotent outbox, retry budgets, worker checkpoints, external-write fencing and owner approval records are required before real tasks. Reviewers must be non-authors. The sandbox does not implement those production adapters, real RBAC, actual cross-platform ACKs, external writes, scheduled executions, observability dashboards or high availability. Production failover must pass CF01–15 plus concurrent claims, secret handling, API budget, backup restore, source restrictions and negative authorization tests. Owner conditional sign-off is recorded explicitly, not manufactured by a workflow.

## References
https://docs.n8n.io/hosting/installation/docker/
https://docs.n8n.io/hosting/cli-commands/
https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/
https://docs.n8n.io/source-control-environments/
Native Git environments may require paid features; JSON exports in GitHub do not depend on them.
