# How the agent team works

TBZ is an **agent-driven project**. All work (planning, coding, testing, review, deployment and documentation) is done by the agents below. The owner gives goals and decisions; the owner does not write code or run manual steps.

**Any AI starts here** (Claude Code, ChatGPT, Codex, Gemini or a person): read `docs/GOAL.md` (the goal), this file, then `PLATFORM-HANDOVER.md` → "Next action", then `docs/TASKS.md`, then `docs/RUNBOOK.md`.

## Agents

Each agent has a definition file in `.claude/agents/`. Claude Code loads these as subagents automatically. Other AI tools can paste the file into their prompt to act as that agent.

| # | Agent | File | Owns | Does not |
| --- | --- | --- | --- | --- |
| 1 | Lead (orchestrator) | `.claude/agents/lead.md` | Plan, task board, delegation, handover, pull requests | Write product code or tests |
| 2 | Data researcher | `.claude/agents/data-researcher.md` | Theatre directory, venue evidence, seat-layout data | Invent layouts |
| 3 | Backend developer | `.claude/agents/backend-dev.md` | `platform/api`, `platform/shared`, database | Approve own work |
| 4 | App developer | `.claude/agents/app-dev.md` | `platform/app` (web, iOS, Android), 3D seat view, Telugu/English | Approve own work |
| 5 | QA tester | `.claude/agents/qa-tester.md` | Unit, integration, end-to-end, accessibility, load tests; bug reports | Fix product code |
| 6 | Reviewer / approver | `.claude/agents/reviewer.md` | Independent review and release approval | Edit code |
| 7 | DevOps | `.claude/agents/devops.md` | CI, Main gate, Docker, deployment, app builds, releases | Store secrets in Git |
| 8 | Docs writer | `.claude/agents/docs-writer.md` | Runbook, debugging guide, tech stack, handover | Leave a step untested |

## How a task flows

1. **Lead** adds the task to `docs/TASKS.md` with an acceptance check and an owner agent.
2. The **owner agent** works on its own branch and opens a pull request into `main`. Independent agents run in parallel (for example, App developer and QA tester at the same time).
3. **QA tester** runs `npm run test:all` in `platform/` and files any failure back on the task.
4. **Reviewer** checks the pull request; the **Main gate** merges it when all tests pass.
5. **Docs writer** updates the runbook if commands or behaviour changed; **Lead** marks the task done with evidence and updates the handover.

The task board shows which agent did each task. Commit messages and pull request titles start with the agent, for example `[app-dev] T-012 Add 3D seat view`.

## Always ready to hand over

- The repository must be ready for another session at any moment: update `docs/TASKS.md` and `PLATFORM-HANDOVER.md` after **every** finished task and push.
- **Budget rule:** when the session shows a usage or context warning, or about 80% of the planned work budget is used, stop new work. Spend the rest on documentation: task board, handover "Next action", runbook. Then push.
- An AI session cannot read the owner's account credit balance. The "update after every task" rule is what guarantees nothing is lost if credits end without warning.

## Branch and merge rule (owner decision, 6 December 2026)

`main` is the single source of truth and must always hold everything. Nothing may live only in a feature or development branch.

1. Work on a short-lived branch, then open a pull request into `main` straight away (REST: `gh api repos/tfibuzzzone-star/tbz_booking/pulls -f head=<branch> -f base=main -f title=... -f body=...`).
2. The **Main gate** workflow (`.github/workflows/main-gate.yml`) runs Booking QA and Platform tests on the pull request. When both pass it merges the pull request into `main` automatically (merge commit, only the tested commit).
3. If a test fails or the branch conflicts with `main`, nothing merges: fix it on the branch and push again. Merge `main` into the branch to resolve conflicts.
4. A draft pull request is never merged automatically. Use a draft only when the owner asks to hold a change.
5. Large binaries (APKs, release ZIPs) go to GitHub Releases, not into `main`.

## Change record (copy into each pull request)

1. Agent 1 opens a work item with the customer-facing outcome, intended environment, dependencies and assigned roles. A Markdown work log is sufficient when Issues are unavailable.
2. The assigned implementer records the implementation, changed paths, fixtures and checks. Agent 2 supplies verified data before Agents 3 and 4 expose real inventory.
3. Agent 5 repeats the acceptance checks on the proposed revision and records findings. Any fix affecting the result goes back to review.
4. Agent 6 records the revision, scope, approval decision and remaining blockers. Approval to merge a demo change covers that change only.
5. Agent 1 updates the handoff. The next session begins with its first unfinished action.

Copy this record into the pull request or project log:

```text
Outcome and scope:
Owner (role + session/account):
Work completed / evidence:
Revision or artifact reviewed:
Reviewer (role + session/account), decision and evidence:
Approver (role + session/account), decision and date:
Deployment environment, result and rollback reference:
Blockers and next action:
```
