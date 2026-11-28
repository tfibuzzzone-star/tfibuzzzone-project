# 04 · Formation, scaling and throughput

## The honest limit, and how the plan meets it

The master prompt asks for 19 core agents and up to 10 backups. This environment runs **at most 10 worker agents at the same moment**, plus the Orchestrator session that launches them. As the master prompt allows, every one of the 19 **roles** and every gate is kept. Roles take turns in the 10 **slots**. This limitation is stated in the final report.

- **Orch-16 (Orchestrator) and Rel-17 (Reliability)** run inside the Orchestrator session itself. They use no worker slot.
- The other 17 roles run as worker agents, launched when they have work and released when they don't.

## Slot plan

| Phase | Hours | Slots used (max 10) | Who |
|---|---|---|---|
| Wave 0: audit | 0–2 | 10 | 5 read-only auditors (pages and templates; plugins and sync logs; data and Source Register; catalog duplicates; browser baseline screenshots, which produce H-01), Data-18, Int-19 (X-02 staging site, X-03 rollback baselines), QA-12 (QA for H-01, X-02, X-03), Rev-14 + Rev-15 (review those three, so they can reach COMPLETED by about hour 2) |
| Build | 2–18 | 10 | 4 developers + QA-11 + QA-12 (QA-13 rotates into a QA slot for regression and lab-speed runs) + Rev-14 + Rev-15 + Data-18 + Int-19 |
| Integration | 18–22 | 8–10 | QA-11, QA-12, QA-13, Rev-14, Rev-15, Int-19, plus 2–4 developers fixing regressions |
| Final | 22–24 | 5 | Rev-14, Rev-15, Int-19, QA-13, Data-18 (final report evidence) |
| **Floor** (any time) | | **5** | 1 developer, 1 QA, Rev-14, Rev-15, Int-19. Two reviewers are always required, because 10/10 needs both |

**Support agents:** Archivist-30 (site export) and Scribe-31 (status reports) take a worker slot only when they run: before Wave 0 (now) or in a slot freed by a released developer, never displacing QA or a reviewer. During the sprint Scribe-31 runs for about 5 minutes each hour, in the slot of whichever developer was last released.

**Which 4 developers run:** the Orchestrator picks the 4 teams with the highest-priority READY tasks, P0 first. **Priority inheritance:** a task is dispatched at the highest priority of any task that depends on it, directly or indirectly. The team files show this as "P1 → P0". A developer is released when its team has no READY task, and its slot goes to the next team.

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

All times are estimates. Wave 0 measures the real ones and the Orchestrator re-forecasts hourly.

| Step | Minutes per task | Who | Capacity |
|---|---|---|---|
| Build | 30 target (45 hard time box) | 4 developer slots | about 6 tasks/h |
| QA-11 functional | 10 | QA slot A | |
| QA-12 token audit + accessibility (scripted, 5 widths) | 12 | QA slot B | |
| QA-13 regression + lab speed (about half of tasks: those touching shared components or templates) | 8 × 0.5 = 4 average | rotates into slot A or B | |
| **QA total** | **26 slot-minutes per task** | 2 QA slots = 120 slot-minutes/h | **about 4.6 tasks/h** |
| Review | 10 per reviewer, both reviewers | Rev-14 + Rev-15 | about 6 tasks/h |
| Integration + release | 8 | Int-19 | about 7 tasks/h |

- **Bottleneck:** QA, at about 4.6 tasks per hour.
- **Rework:** an assumed 30% of tasks go round one extra QA + review loop, so the effective rate is **about 3.5 completed tasks per hour**.
- **Ramp-up:** hours 2–4 run below full speed while the critical path clears (below).
- **Expected completed by hour 18:** about **45–55 of the 82 tasks**. Hours 18–22 add fixes from Phase 9.

**Expected outcome against the register** (82 tasks: P0 15, P1 36, P2 25, P3 6):
- All 20 effective-P0 tasks (15 P0 plus 5 inherited: H-01, H-02, X-02, X-03, E-03) completed or honestly BLOCKED.
- Most of the 36 P1 tasks completed. Any left are reported as PARTIALLY COMPLETE with their status.
- P2 only as capacity allows; P3 deferred.
- If the owner wants more done in 24 hours, the lever is QA capacity (a third QA slot instead of a fourth developer), which the Orchestrator applies automatically when more than 4 tasks wait for QA.

## If staging can't be created (X-02 BLOCKED)

About 17 tasks wait on H-02, which needs staging. If X-02 is BLOCKED (the staging feature is unavailable, or the owner declines), only the H-02-independent chains run (about 20 tasks). X-03 depends on X-02; a blocked X-02 therefore leaves X-03 and H-02 blocked. Do not substitute a live-site write for staging or count an untested snapshot as a rollback baseline. Private offline prototypes, read-only evidence tasks and independent content-only chains may continue subject to their own gates. If an alternate environment becomes available, Int-19 must propose an explicit dependency revision and verified backup/restore path for independent review and owner authorization before H-02 is dispatched. Until then report the reduced forecast and keep the affected chain blocked.

## Critical path

Most visual tasks depend on the design tokens, so this chain is fast-tracked:

| Order | Task | When |
|---|---|---|
| 1 | H-01 baseline (Wave 0 auditors) · X-02 staging site and X-03 rollback baselines (Int-19, checked by Orch-16) | Hours 0–2, reviewed in Wave 0 |
| 2 | H-02 apply design tokens on staging (depends on H-01, X-02 and X-03, so a style rollback snapshot always exists first) | Dispatched at about hour 2 (hour 3 if Wave 0 runs late); QA and both reviewers take it first |
| 3 | About 17 tasks that depend on H-02 become READY | About hour 3–4 |

Until H-02 is COMPLETED, the other 3 developer slots work only on tasks that don't need it: X-01, X-04, N-03, B-01 → B-02 / B-04, R-01 → R-02, T-05 → R-03, E-01 → E-02, M-01 → M-02, M-08.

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
| Orchestrator check-in | Hourly (24 runs) | Read `register/orchestrator-lease.json`. If the lease is over 75 minutes old, write a new token, push it and resume from the register; otherwise exit |
| Data-sync evidence check | Hourly (24 runs) | Capture the 8 evidence fields of the Hourly Source Sync plugin's latest run (`05-data-rules.md`) |
