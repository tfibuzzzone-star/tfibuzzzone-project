# 06 · Recovery and contingency (keep going, never stop)

The site stays in Coming Soon and every change goes through a draft first. So a failed agent or a parked task never affects visitors. Everything else keeps moving around it.

## Detection (real delays, stated honestly)

| Failure | How it's detected | Worst-case delay |
|---|---|---|
| Agent errors or crashes | The agent returns an error to the Orchestrator | Immediate |
| Agent stops making progress | Its checkpoint file (`register/checkpoints/{task}.json`) is older than 15 minutes; the Orchestrator polls every 10 minutes while active | 15–25 min |
| Agent runs too long | Hard time box of 45 minutes per task (1.5 × the 30-minute target) | 45 min |
| Lock lease expires | Lease not renewed within 60 minutes | 60 min (backstop only) |
| Orchestrator session ends | Hourly scheduled check-in finds the lease older than 75 minutes, writes a new token and resumes | about 75–135 min |

There is no live 15-second heartbeat in this environment, and the plan does not claim one.

## Recovery sequence (an agent failure)

1. The task is marked **INTERRUPTED**. The checkpoint and logs are kept in the register.
2. **Triage:** worker fault or task fault?
   - **Task fault:** it fails the same way twice, or the spec is impossible. The task goes back to the Orchestrator to split or fix. No backup is spawned.
3. **Restart once** from the last checkpoint. Before any write, the agent re-reads the draft and compares it to the checkpoint hash, so nothing is applied twice.
4. **Restart fails → backup:** a backup agent takes the same slot. It gets:
   - the task card
   - the goal card
   - the checkpoint
   - the draft ID and hash
   - the logs

   It ACKs. The Orchestrator transfers the lock only after retiring the original in the register. For shared staging or production resources, retirement in GitHub alone is insufficient: confirm the previous writer has stopped or lost write access, reconcile all in-flight calls and record the serialized handoff under `03`. If uncertain, freeze the resource; the backup may do read-only or isolated work only. Resume from the checkpoint after the applicable safeguards pass.
5. **Recovered work** goes through QA and review like any other.

**Expected delay (estimates, measured in Wave 0 and reported):** restart about 1–3 minutes after detection; backup about 2–5 minutes after the restart fails.
**Work lost:** at most one step (10 minutes or less). Site changes are never lost, because they sit in the draft.

## Role-specific backups

| Role down | Backup |
|---|---|
| Developer | Backup developer in the same slot (above) |
| QA-11 / QA-12 / QA-13 | Any free QA slot takes the other's checks. Same scripts, so results are the same |
| Rev-14 or Rev-15 | A fresh reviewer (Rev-14b or Rev-15b) gets the rubric plus a **calibration pack**: the last 5 scored tasks with their scores and reasons, so scoring stays consistent. Reviews pause only for the minutes this takes; development continues |
| Data-18 | Paused verifications queue. A developer slot becomes Data-18b with the Source Register and the dictionary |
| Int-19 | Orch-16 performs releases and rollbacks using the same steps, and logs that it did. A change to Int-19's own work is integration-checked by Orch-16 |
| Orchestrator session | The hourly scheduled check-in takes over from the register |

## Rollback coverage

| Item | Rollback copy | Taken by |
|---|---|---|
| Page content | Private backup page with the live content and revision ID | Int-19 before each release |
| Templates (film, post, person, header, footer) | Private backup page with the template markup | Int-19 before each release |
| Global styles | JSON snapshot saved to the register and a private page | Int-19 before each release |
| Plugin settings | Settings export saved to the register | Int-19 before each release |
| Records (film, person, box office, critic) | The change-set's old values (`changesets/{task}.json`) restore every changed field | Int-19 applies the change-set and keeps it |

## Stuck tasks: Plan A, Plan B, never

| Problem | Plan A | Plan B | Never |
|---|---|---|---|
| WordPress API error or timeout | Re-read to see if the write landed; retry after 1, 2 and 5 minutes | WAITING-EXTERNAL; the agent takes its next task; the Orchestrator retries hourly; BLOCKED after 3 hourly retries | Blind repeated writes |
| A write needs owner approval and the owner is away | The change waits in its draft; the agent takes its next task | Approved changes are released in a batch later | Bypassing approval |
| A source is down or not cleared (Wikidata, producer page, RSS) | The next approved source in the Source Register | The field shows Pending with the reason; the rest of the task is finished | Inventing or estimating |
| Browser offline (desktop app closed) | QA runs server-HTML checks and the token audit on the staging/preview HTML | QA PARTIAL; the visual check is re-queued for when the browser returns; no 10/10 without screenshots | Scoring visuals without screenshots |
| Staging site unavailable | Template and style work waits; page-content tasks continue in drafts | X-03 and H-02 remain BLOCKED while X-02 is blocked; continue independent private work. Alternate environment requires separately approved dependency revision and tested restore (`04`) | Editing live templates without the owner's yes |
| Agent loops or can't solve it | Time box → the Orchestrator splits the task or reassigns it with notes | After 3 rejected review loops: BLOCKED with evidence, move on | Retesting with no change |
| Claude usage limit reached | Work pauses; the register and drafts keep all state | Resumes when the limit resets; the hourly check-in restarts the Orchestrator | Losing work |

Every BLOCKED item appears in the final report with its evidence and what would unblock it.

## Proposed dual-platform coordination extension
See [15-cross-platform-orchestration.md](15-cross-platform-orchestration.md) and [16-cross-platform-drill.md](16-cross-platform-drill.md). Role ownership becomes transferable between Claude and ChatGPT only after independent pre-production review, owner authorization and successful isolated failover drills. Until that activation, the existing single-writer/operations rules remain binding. No automatic production takeover on lease expiry; external write fencing or confirmed manual serialization is required.
