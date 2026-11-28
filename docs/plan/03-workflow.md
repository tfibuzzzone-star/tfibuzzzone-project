# 03 · Workflow, handoffs, drafts and the task register

## Canonical states and allowed transitions

| State | Next state on success | On failure |
|---|---|---|
| BACKLOG | READY (all dependencies COMPLETED) | n/a |
| READY | ASSIGNED (Orchestrator dispatches by priority into a free slot) | n/a |
| ASSIGNED (task card sent) | DEVELOPMENT (after ACK) | ASSIGNED again with a new agent if there's no ACK |
| DEVELOPMENT | DEV COMPLETE | INTERRUPTED (agent failure or 45-minute time box hit) · WAITING-EXTERNAL (API or source down) · SPLIT (Orchestrator splits an oversized task into new BACKLOG tasks; the original closes as SPLIT) |
| DEV COMPLETE | QA TESTING (after ACK) | n/a |
| QA TESTING | QA PASSED | QA FAILED → DEVELOPMENT · QA PARTIAL |
| QA PARTIAL (functional checks passed, visual checks waiting for the browser) | QA TESTING again when the browser returns | BLOCKED if the browser is unavailable until hour 22 |
| QA PASSED | INDEPENDENT REVIEW | n/a |
| INDEPENDENT REVIEW | REVIEW APPROVED (both 10/10) | REVIEW REJECTED → DEVELOPMENT; on the 3rd rejection → SPLIT or BLOCKED (Orchestrator decides) |
| REVIEW APPROVED | RELEASE READY (Int-19 integration check + rollback confirmed) | INTEGRATION FAILED → DEVELOPMENT |
| RELEASE READY | PUBLISHED (to the live page ID, still inside Coming Soon) | DEPLOYMENT FAILED → ROLLBACK → DEVELOPMENT |
| PUBLISHED | POST-PUBLISH VERIFIED | DEPLOYMENT FAILED → ROLLBACK → DEVELOPMENT |
| ROLLBACK (Int-19 restores the rollback copy and verifies its hash) | DEVELOPMENT | BLOCKED if the restore cannot be verified (owner alerted at once) |
| POST-PUBLISH VERIFIED | COMPLETED | Reopened if Phase 9 finds a regression |
| INTERRUPTED | DEVELOPMENT (restart or backup) | BLOCKED |
| WAITING-EXTERNAL | Back to the state it left once the dependency returns | BLOCKED after 3 hourly retries |
| BLOCKED | Reported in the final report with evidence | n/a |

No state may be skipped. No agent approves its own work.

**Evidence-only track.** Tasks that produce a report or set something up but publish nothing (H-01, M-01, X-01, X-02, X-04, B-02, R-01) follow DEV COMPLETE → QA TESTING → QA PASSED → INDEPENDENT REVIEW → REVIEW APPROVED → COMPLETED. The release states don't apply to them. X-03 is also evidence-only: its rollback snapshots are checked by Orch-16 and QA-12 rather than released.

**Team status** (per page team): IN PROGRESS → COMPLETE (all nine Phase 8 conditions below) → reopened to IN PROGRESS if Phase 9 finds a regression.

## Drafts: how "tested = released" is proven

1. **Page content:** the developer works only in a **private draft copy** of the page (title "DRAFT {task ID} · {page}"), never the live page.
2. **Templates, global styles, plugin settings:** the developer works on the **WordPress.com staging site** (created once in Wave 0 from production).
3. **QA and reviewers test only the draft or staging version.** They record its **revision ID** and a **content hash** (SHA-256 of the saved block markup).
4. **Release (Int-19):**
   - Make a rollback copy of the live item (private page, or a template/style backup page) and record its ID.
   - Copy the approved draft content to the live ID.
   - Read it back and recompute the hash.
5. **DEPLOYMENT FAILED** means any of:
   - the live hash ≠ the approved hash
   - the live page returns an error
   - any post-publish smoke check fails at 375 or 1440 px: page renders, no console errors, token audit passes, links resolve
   - Then roll back to the rollback copy at once and send the task to DEVELOPMENT.
6. **Record changes** (films, people, box office, critic reviews, dedupe redirects) are never typed straight into live records. The developer writes a **change-set file** `changesets/{task}.json` listing each record ID, field, old value, new value and source. QA-11 and Data-18 verify the change-set; reviewers score it; Int-19 applies exactly that file at Release (its SHA-256 is recorded at approval and checked before applying). **Before applying, Int-19 reads every target field and compares it with the change-set's recorded old value.** Any mismatch (for example, the Hourly Source Sync or another task changed the record since) aborts the release as DEPLOYMENT FAILED, and the change-set goes back to the developer and Data-18 to be rebased on the current values. After applying, Int-19 reads every changed field back.
7. **Templates and global styles** move from staging to production **only** by copying the approved template markup or global-styles JSON through the template / global-styles update, then comparing hashes. A full staging → production sync is **forbidden**, because it would overwrite production records and other teams' drafts.
8. **Created records** (new film, person or box-office records) carry the task ID in a meta field (`tfbz_task_id`). Before creating, the agent searches for that task ID. If found, it updates rather than duplicates, which makes creation idempotent.

## Handoff packet (every handoff, no exceptions)

```
TASK ID:
SENDING AGENT:
RECEIVING AGENT:
IMPLEMENTATION SUMMARY:
FILES / PAGE IDS CHANGED:   (draft ID + revision ID + content hash)
DEPENDENCIES:
TEST RESULTS:
KNOWN DEFECTS:
EVIDENCE:                   (screenshot paths, logs, audit tables)
NEXT REQUIRED ACTION:
```

The receiver's first reply is an **ACK** that restates the goal (`00-goal-card.md`) and the task's acceptance criteria. Ownership passes only on ACK.

**ACK timing:** agents reply in their first action. If no ACK comes, the packet is re-sent at 5 and 10 minutes, then Rel-17 treats the receiver as failed at 15 minutes.

## Checkpoints (how the Orchestrator sees progress while an agent runs)

A running agent cannot message the Orchestrator until it finishes. So each worker writes its own checkpoint file, `register/checkpoints/{task}.json`, after every step (step done, draft revision ID, hash, next step, time). The Orchestrator polls these files every 10 minutes while it is active. A checkpoint file older than 15 minutes means the agent is stalled (`06-recovery-and-contingency.md`). The Orchestrator copies checkpoint data into the register; workers never write the register itself.

## The task register (single source of truth)

- **Where:** `register/tasks.json` in the private GitHub repository. Each task is its own entry with a `version` number. There's a human-readable mirror at `register/REGISTER.md`.
- **Who writes:** only the Orchestrator session. Agents send packets to the Orchestrator, and it records them. One writer means no lost updates. The register is not a WordPress page, so register writes need no WordPress approvals.
- **Updates:** compare-and-set. An update carries the version it read. A mismatch means re-read and re-apply.
- **Commits:** after every state change, and pushed to GitHub at least every 15 minutes, so a resumed Orchestrator loses at most 15 minutes of bookkeeping. Nothing on the site is lost, because the site holds the real changes.

## Locks with leases

- **The Orchestrator grants one lock per page ID or component** (from `02-ownership-map.md`). It's recorded in the register with an expiry 60 minutes ahead.
- **Renewal:** each new checkpoint file renews the lease (the Orchestrator records the renewal when it polls).
- **Expiry:** an expired lease is treated as INTERRUPTED (`06-recovery-and-contingency.md`).
- **Transfer:** a backup gets the lock only after the original agent is retired in the register. For shared resources and external writes, retirement in GitHub alone is insufficient: apply the external-write restriction below.

## Orchestrator lease (prevents two Orchestrators)

- `register/orchestrator-lease.json` holds `{token, session, heartbeat_at}`. The active Orchestrator updates and **pushes it to GitHub every 15 minutes** and with every register commit.
- The hourly scheduled Orchestrator first pulls and reads the lease:
  - **Under 75 minutes old** (longest 45-minute time box + 30 minutes): another Orchestrator is alive, so it writes nothing and exits.
  - **Older:** it writes a **new token**, pushes it, and resumes from the register.
- **Fencing:** before every register write or release, an Orchestrator pulls the lease and checks the token is still its own. If not, it stops at once and writes nothing more. Git rejects a push based on a stale lease commit, which is a second guard.
- **Standby:** Int-19's duties (release) and Orch-16's duties (dispatch) can each be done by the other if one is down, subject to role independence and the external-write restriction. The register records who acted.

**External-write restriction (applies to the original scope too):** A GitHub lease or CAS protects Git state, not WordPress requests. Lease expiry alone never authorizes another writer to touch a shared resource. Before each external mutation, record intent, target, expected old state, approved revision/hash, attempt ID and in-flight status in the release journal. Require an enforced external fencing/idempotency gateway, or a serialized handoff with positive confirmation that the old writer has stopped and every outstanding request is reconciled. If a response is lost, read back and compare the expected old/new state and available logs; a matching old state alone does not prove an in-flight request cannot later land. Freeze the resource if uncertainty remains. Never blindly retry, transfer shared writes or roll back while a prior request may still land. A backup may prepare an isolated new draft or changeset without touching the old attempt. Only the authorized release owner closes the journal after verified readback. These restrictions do not claim a gateway is implemented; until evidence exists, shared writes remain single-writer and automatic takeover is prohibited.

## Gates per task

| Gate | Who | What |
|---|---|---|
| A · Self-test | Owner developer | (Wave 0 first checks that a test `data-token` attribute survives a save on staging; if WordPress strips it, roles move to class names `t-{role}` and the audit reads those.) `python3 tools/token_audit.py` reports 0 issues for any changed template or mockup markup; acceptance criteria checked at 375 and 1440 px; evidence attached |
| B · QA | QA-11, QA-12, QA-13 (each where applicable) | Functional, token audit + a11y, regression + lab performance; any critical failure means QA FAILED |
| C · Review | Rev-14 **and** Rev-15 | Each scores all 7 dimensions (weights below); 10/10 needs both at 10 |
| Integration | Int-19 (or Orch-16 if the change is Int-19's own) | Shared components still work on every page that uses them; rollback copy exists |

**Rubric weights:**

| Dimension | Weight |
|---|---|
| Visual polish | 20% |
| Functional correctness | 20% |
| Usability and navigation | 15% |
| Mobile and accessibility | 15% |
| Content and data integrity | 15% |
| Performance and stability | 10% |
| Integration and automation | 5% |

Dimensions that don't apply are dropped and the remaining weights renormalised.

- **Below 10:** reviewer → developer → QA → reviewer, with a change required before every retest.
- **After 3 rejected loops:** the Orchestrator splits the task or marks it BLOCKED with evidence.

## Page team completion (Phase 8)

A page team is COMPLETE only when all nine hold:
1. All its tasks are COMPLETED.
2. QA-11 signs off.
3. QA-12 signs off.
4. Both reviewers sign off.
5. Orch-16 reviews the evidence.
6. Int-19 checks the shared components.
7. Int-19 confirms rollback readiness.
8. The release is published within Coming Soon.
9. Post-publish verification passes.

## Proposed dual-platform coordination extension
See [15-cross-platform-orchestration.md](15-cross-platform-orchestration.md) and [16-cross-platform-drill.md](16-cross-platform-drill.md). Role ownership becomes transferable between Claude and ChatGPT only after independent pre-production review, owner authorization and successful isolated failover drills. Until that activation, the existing single-writer/operations rules remain binding. No automatic production takeover on lease expiry; external write fencing or confirmed manual serialization is required.
