# 03 · Workflow, handoffs, drafts and the task register

## Canonical states and allowed transitions

| State | Next state on success | On failure |
|---|---|---|
| BACKLOG | ASSIGNED | n/a |
| ASSIGNED (task card sent) | DEVELOPMENT (after ACK) | ASSIGNED again with a new agent if there's no ACK |
| DEVELOPMENT | DEV COMPLETE | INTERRUPTED (agent failure) · WAITING-EXTERNAL (API or source down) |
| DEV COMPLETE | QA TESTING (after ACK) | n/a |
| QA TESTING | QA PASSED | QA FAILED → DEVELOPMENT · QA PARTIAL (browser offline; visual part re-queued) |
| QA PASSED | INDEPENDENT REVIEW | n/a |
| INDEPENDENT REVIEW | REVIEW APPROVED (both 10/10) | REVIEW REJECTED → DEVELOPMENT |
| REVIEW APPROVED | RELEASE READY (Int-19 integration check + rollback confirmed) | INTEGRATION FAILED → DEVELOPMENT |
| RELEASE READY | PUBLISHED (to the live page ID, still inside Coming Soon) | DEPLOYMENT FAILED → ROLLBACK → DEVELOPMENT |
| PUBLISHED | POST-PUBLISH VERIFIED | DEPLOYMENT FAILED → ROLLBACK → DEVELOPMENT |
| POST-PUBLISH VERIFIED | COMPLETED | Reopened if Phase 9 finds a regression |
| INTERRUPTED | DEVELOPMENT (restart or backup) | BLOCKED |
| WAITING-EXTERNAL | Back to the state it left once the dependency returns | BLOCKED after 3 hourly retries |
| BLOCKED | Reported in the final report with evidence | n/a |

No state may be skipped. No agent approves its own work.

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
6. **Created records** (new film, person or box-office records) carry the task ID in a meta field (`tfbz_task_id`). Before creating, the agent searches for that task ID. If found, it updates rather than duplicates, which makes creation idempotent.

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

## The task register (single source of truth)

- **Where:** `register/tasks.json` in the private GitHub repository. Each task is its own entry with a `version` number. There's a human-readable mirror at `register/REGISTER.md`.
- **Who writes:** only the Orchestrator session. Agents send packets to the Orchestrator, and it records them. One writer means no lost updates. The register is not a WordPress page, so register writes need no WordPress approvals.
- **Updates:** compare-and-set. An update carries the version it read. A mismatch means re-read and re-apply.
- **Commits:** after every state change, and pushed to GitHub at least every 15 minutes, so a resumed Orchestrator loses at most 15 minutes of bookkeeping. Nothing on the site is lost, because the site holds the real changes.

## Locks with leases

- **The Orchestrator grants one lock per page ID or component** (from `02-ownership-map.md`). It's recorded in the register with an expiry 60 minutes ahead.
- **Renewal:** each checkpoint renews the lease.
- **Expiry:** an expired lease is treated as INTERRUPTED (`06-recovery-and-contingency.md`).
- **Transfer:** a backup gets the lock only after the original agent is retired in the register.

## Orchestrator lease (prevents two Orchestrators)

- `register/orchestrator-lease.json` holds `{session, heartbeat_at}`. The active Orchestrator updates it at least every 15 minutes.
- The hourly scheduled Orchestrator first reads the lease:
  - **Under 45 minutes old:** another Orchestrator is alive, so it writes nothing and exits.
  - **Older:** it takes the lease and resumes from the register.
- **Standby:** Int-19's duties (release) and Orch-16's duties (dispatch) can each be done by the other if one is down. The register records who acted.

## Gates per task

| Gate | Who | What |
|---|---|---|
| A · Self-test | Owner developer | Acceptance criteria checked at 375 and 1440 px; evidence attached |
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
