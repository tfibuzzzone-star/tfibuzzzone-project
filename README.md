# TFIBuzzZone project

**Start here: [GOAL.md — Ultimate project goal and success criteria](GOAL.md).** Every agent must read and acknowledge it alongside the original goal card.

Planning and design repository for [tfibuzzzone.com](https://tfibuzzzone.com), a Telugu-first global cinema platform (WordPress.com, site ID 258869191). Coming Soon stays ON until the owner approves launch.

## The 24-hour sprint plan (read in this order)

| File | What it is |
| --- | --- |
| `docs/plan/00-goal-card.md` | The goal, the meaning of 10/10, non-negotiable rules, task card fields. Every agent reads it first |
| `docs/plan/01-design-system.md` | Binding design tokens: colours, fonts (incl. Telugu), type scale, images, states, nav labels, accessibility, token audit |
| `docs/plan/02-ownership-map.md` | One owner per page, template, component and record type; shared roles |
| `docs/plan/03-workflow.md` | States, drafts and staging, handoff packets, ACKs, register, locks, gates |
| `docs/plan/04-formation-and-throughput.md` | 10-slot formation, scaling rules, throughput model, scheduled tasks |
| `docs/plan/05-data-rules.md` | Box-office dictionary, conflicting sources, rating rules and formulas, sync evidence |
| `docs/plan/06-recovery-and-contingency.md` | Detection, restart, backups per role, rollback coverage, stuck-task plans |
| `docs/plan/07-integration-and-final-report.md` | Phase 9 cross-page review and Phase 11 final report template |
| `docs/teams/00`–`10` | 11 team plans with 82 tasks (P0 15 · P1 36 · P2 25 · P3 6) |
| `docs/reviews/` | Independent review reports of this plan |

## Full source package

[full-source/](full-source/README.md) holds the 22 December 2026 capture of source, design, configuration, content and automation, with the [lift-and-shift steps](full-source/LIFT-AND-SHIFT.md) and the [list of plugins still missing](full-source/PLUGIN-COVERAGE.md).

## Other material

| Path | What it is |
| --- | --- |
| `docs/blueprint.md` | Project blueprint: positioning, audiences, architecture, roadmap, revenue, KPIs |
| `design/` | Screen mockups on the design tokens (desktop home, film dossier, 375 px mobile home) |
| `mindmap/master-mind-map.md` | Project mind map outline |
| `prompts/24h-multi-agent-master-prompt.md` | Owner's master prompt (the standard this plan must meet) |

Live versions: [blueprint doc](https://claude.ai/artifact/TGkDYFWn1T2BYGGP57aBcj) · [screen designs](https://claude.ai/artifact/CKyCjXNyNhANThL9C47geq) · [mind map](https://claude.ai/artifact/Ho8cV5VYeZbRmARfTFd4XB). The repository is the source of truth for the sprint plan.

The exact production theme and plugin packages are maintained on WordPress.com. GitHub tracks selected component source and implementation snapshots. See the [site handoff](site/README.md) for the verified inventory, recovery gaps, and 100-step runbook.

## Expanded master project (28 Nov 2026 — review required)
Read [execution charter](docs/plan/08-master-execution-charter.md), [data/source runbook](docs/plan/09-data-source-runbook.md), [global newsroom and article design](docs/plan/10-newsroom-editorial-design.md), [operations and acceptance](docs/plan/11-operations-acceptance.md), and [ChatGPT desk review](docs/reviews/chatgpt-predevelopment-review.md). These supplement the original Round 5 plan; fresh independent review and owner approval required before new development. See [operations charter issue #1](https://github.com/tfibuzzzone-star/tfibuzzzone-project/issues/1). No changes to production or Coming Soon.

## Visual content requirements
[Movie posters, cast & crew portraits and media operations](docs/plan/12-artwork-and-media.md) — rights clearance, image standards, ownership, acquisition, testing and coverage metrics.

## Round 6 — corrected pre-production candidate
[Pre-production gates and scope reconciliation](docs/plan/13-preproduction-gates.md) · [Validation cases](docs/plan/14-validation-cases.md) · [82-task baseline manifest](docs/tasks/baseline-82.json) · [Round 6 ChatGPT desk review](docs/reviews/round-6-chatgpt-desk-review.md). These are documentation corrections; independent Rev-14/15 approval and design/environment evidence remain pending. No new development authorized.

## Claude + ChatGPT dual-team coordination (proposed)
[Cross-platform orchestration and takeover](docs/plan/15-cross-platform-orchestration.md) · [Failover drill](docs/plan/16-cross-platform-drill.md) · [Message example](docs/templates/agent-message.example.json). Planning only; no independent sign-off or runtime activation yet. Existing operations charter remains active until approved migration.

## Round 6 design candidates (private, review required)
[Responsive design source index](design/round6/README.md) · [Benchmark access evidence](docs/reviews/round-6-benchmark-evidence.md) · [Design candidate status](docs/reviews/round-6-design-candidate-status.md). These are 10 responsive prototype sources targeting 20 additional views, not validated screenshots or approvals. Existing four mockups retained.
