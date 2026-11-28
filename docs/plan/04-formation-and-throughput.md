# 04 · Formation, scaling and throughput

## The honest limit, and how the plan meets it

The master prompt asks for 19 core agents and up to 10 backups. This environment runs **at most 10 worker agents at the same moment**, plus the Orchestrator session that launches them. As the master prompt allows, every one of the 19 **roles** and every gate is kept. Roles take turns in the 10 **slots**. This limitation is stated in the final report.

- **Orch-16 (Orchestrator) and Rel-17 (Reliability)** run inside the Orchestrator session itself. They use no worker slot.
- The other 17 roles run as worker agents, launched when they have work and released when they don't.

## Slot plan

| Phase | Hours | Slots used (max 10) | Who |
|---|---|---|---|
| Wave 0: audit | 0–2 | 8 | 5 read-only auditors (pages and templates; plugins and sync logs; data and Source Register; catalog duplicates; browser baseline screenshots), Data-18, Int-19 (creates the staging site, takes rollback copies), QA-12 (baseline token audit) |
| Build | 2–18 | 10 | 4 developers + QA-11 + QA-12 (QA-13 rotates into a QA slot for regression and lab-speed runs) + Rev-14 + Rev-15 + Data-18 + Int-19 |
| Integration | 18–22 | 8–10 | QA-11, QA-12, QA-13, Rev-14, Rev-15, Int-19, plus 2–4 developers fixing regressions |
| Final | 22–24 | 5 | Rev-14, Rev-15, Int-19, QA-13, Data-18 (final report evidence) |
| **Floor** (any time) | | **5** | 1 developer, 1 QA, Rev-14, Rev-15, Int-19. Two reviewers are always required, because 10/10 needs both |

**Which 4 developers run:** the Orchestrator picks the 4 teams with the highest-priority READY tasks, P0 first. A developer is released when its team has no READY task, and its slot goes to the next team.

## Scaling rules

**Up** (a slot is reassigned; capacity never exceeds 10):
1. A developer fails → its slot goes to a backup developer for the same task (`06-recovery-and-contingency.md`).
2. More than 4 tasks wait for QA, or one waits 30 minutes → the next free developer slot becomes a QA slot (QA-13) until the queue is under 2.
3. More than 3 tasks wait for review → no extra reviewers. Developers switch to the next task, because reviewers stay the same two for consistent scoring.
4. Data tasks pile up (more than 3 waiting for Data-18) → a developer slot becomes a second Data-18 verifier until the queue clears.

**Down:**
1. A team has no READY task → its developer is released.
2. A QA queue is empty for 15 minutes → the extra QA slot is released.
3. Rev-14, Rev-15 and Int-19 stay until the final report is signed.

## Throughput model (one model, used everywhere)

| Step | Time per task | Capacity |
|---|---|---|
| Build (one developer) | 30 min target, 45 min hard time box | 4 developers × ~1.5/h ≈ **6 tasks/h** |
| QA (functional + token/a11y) | ~20 min | 2 QA slots × 3/h ≈ **6 tasks/h** |
| Review (both reviewers, ~10 min each) | ~10 min per reviewer | **6 tasks/h** |
| Integration + release (Int-19) | ~8 min | ~7 tasks/h |

- **Bottleneck:** about 6 tasks per hour.
- **First-pass rejection:** an assumed 30% of tasks go round one extra loop. That makes the effective rate **about 3.5–4.5 tasks completed per hour**.
- **Productive hours:** about 16 (hours 2–18).
- **Expected completed:** about **55–70 tasks**.

**The register holds 82 tasks** (listed in `docs/teams/00`–`10`):

| Priority | Tasks |
|---|---|
| P0 | 13 |
| P1 | 37 |
| P2 | 26 |
| P3 | 6 |

**Expected outcome:**
- All P0 and P1 tasks (50) completed or honestly BLOCKED.
- Most P2 tasks done.
- P3 deferred.
- Wave 0 measures real times. The Orchestrator re-forecasts every hour and states the expected end state in the hourly log.

## WordPress write approvals (a real bottleneck)

A task makes about 6 WordPress writes:
1. Draft copy
2. 2–3 draft edits
3. Rollback copy
4. Release
5. Read-back (a read only)

If the WordPress connection asks the owner to approve each write, throughput is limited by how fast the owner approves.

**Options, the owner's choice:**
- Approve writes as they come.
- Allow WordPress writes for this site for the sprint's duration.

Coming Soon, the drafts and the rollback copies keep the public site unaffected either way. While approvals wait, developers move to their next task (WAITING-EXTERNAL).

## Scheduled tasks

| Task | Schedule | Purpose |
|---|---|---|
| Orchestrator check-in | Hourly (24 runs) | Read `register/orchestrator-lease.json`. If the lease is stale (over 45 minutes), resume from the register; otherwise exit |
| Data-sync evidence check | Hourly (24 runs) | Capture the 8 evidence fields of the Hourly Source Sync plugin's latest run (`05-data-rules.md`) |
