# Team 01: Homepage

**Owns:** WordPress page 7 (Home): hero, breaking-news ticker, navigation, trending movies, featured stories, movie tiles, responsive behaviour.
**Goal:** Home page scores 10/10 at 375 px and 1440 px with evidence. Every number comes from the same internal records as the film pages. No placeholder artwork. Coming Soon stays ON.

## The agents and their individual goals

| Agent | Role | Individual goal | How they achieve it | Writes to site? |
|---|---|---|---|---|
| **Dev-01** | Homepage Developer (owner) | Deliver each home task to "Development complete" with self-test evidence | Holds the write lock on page 7; saves a private rollback copy before every edit; edits one section at a time; checkpoints after each step | Proposes changes; the Orchestrator applies them |
| **Dev-20** | Backup Developer (on demand) | Take over any home task within one cycle if Dev-01 fails | Gets the handoff packet + last checkpoint; ACKs ownership; resumes from the checkpoint and never starts over | Only after the lock is transferred |
| **QA-11** | Functional QA (shared) | Prove every link, CTA, tile and the ticker work | Clicks every link; checks that tiles open the right film; compares tile figures to film-page figures | No (read-only) |
| **QA-12** | UI/UX + Accessibility QA (shared) | Prove the page is polished, readable and accessible | Real browser screenshots at 375/1440; checks overflow, overlap, contrast (AA), keyboard, 44 px targets | No |
| **QA-13** | Regression QA (shared) | Prove nothing else broke | Re-runs checks on Movies, Box Office, Newsroom after each home release; diffs before/after screenshots | No |
| **Data-18** | Data integrity (shared) | Every figure on Home is sourced and matches its film page | Traces each tile to its Reporting Record; checks Pending states and thresholds (5 critics / 100 readers) | No |
| **Rev-14** | Visual reviewer (independent) | Score visual polish, usability and mobile | Scores against the 7-dimension rubric; 10/10 or a written list of what to fix | No |
| **Rev-15** | Functional + data reviewer (independent) | Score correctness, data, performance | Same rubric; both reviewers must agree for 10/10 | No |
| **Orch-16** | Orchestrator | Keep the team moving and the register true | Assigns tasks, holds locks, applies approved writes, relays handoffs | Yes (only writer) |
| **Rel-17** | Reliability + backup | No task is left without an owner | Watches every agent; restarts once; activates Dev-20 | No |
| **Rls-19** | Release engineer | Safe publish + rollback ready | Confirms the rollback copy exists; publishes within Coming Soon; runs post-publish check | Via Orchestrator |

## Tasks and timing (24-hour sprint)

| ID | Task | Acceptance | Window |
|---|---|---|---|
| H-01 | Baseline: screenshots 375/1440, raw markup, external images, defects | Baseline scores logged; rollback copy confirmed | Hours 0–2 |
| H-02 | Cinematic hero in the approved palette (Obsidian, Gold, Crimson, Ivory) | No uncleared art; CTAs work; no overflow | Hours 2–4 |
| H-03 | Navigation: 6 sections, mobile menu, keyboard focus | Works with keyboard and touch; shared header checked by Integration | Hours 4–5 |
| H-04 | Trending + movie tiles from the shared collections records | Tile = film page figure, or Pending; Data-18 signs off | Hours 5–8 |
| H-05 | Breaking ticker from published, approved posts only | No drafts or unapproved posts | Hours 8–9 |
| H-06 | Featured stories + Varanasi spotlight (date shown as unconfirmed) | Matches the Upcoming page wording | Hours 9–10 |
| H-07 | Loading and empty states | No false zeros; clear Pending text | Hours 10–11 |
| H-08 | Performance and accessibility pass | Core Web Vitals green; AA contrast; 44 px targets | Hours 11–12 |
| H-09 | Review loops and fixes | Both reviewers 10/10 | Hours 12–18 |
| H-10 | Cross-page regression and final acceptance | QA-13 passes; post-publish check passes | Hours 18–24 |

Only one task edits page 7 at a time (one write lock). While Dev-01 edits H-03, QA can still test H-02.

## How the agents communicate

1. **One register.** A private page on the site holds every task with its owner, status, lock, checkpoint, evidence and rollback ID. It is the single source of truth.
2. **Handoff packets.** Every handoff (Dev → QA → Reviewer → Release) is a packet in the register: Task ID, from, to, summary, page IDs changed, dependencies, test results, known defects, evidence, next action.
3. **ACK before ownership.** The receiver's first action is to write "ACK" on the packet. With no ACK, the Orchestrator resends twice, then Rel-17 treats the receiver as failed.
4. **Status flow:** BACKLOG → ASSIGNED → DEVELOPMENT → DEV COMPLETE → QA TESTING → QA PASSED → REVIEW → APPROVED → RELEASE READY → PUBLISHED → POST-PUBLISH VERIFIED → COMPLETED.

## How no agent is stopped without a backup

1. **Checkpoint after every step:** page revision ID, rollback copy ID and a progress note go in the register. A replacement can always resume.
2. **Watch:** Rel-17 tracks each running agent. An agent that errors or stops reporting is marked INTERRUPTED.
3. **Restart once** from the checkpoint. Before retrying a write, re-read the page to see if it already landed (no double edits).
4. **Backup:** if the restart fails, Dev-20 gets the packet + checkpoint + logs, ACKs, inherits the lock and resumes.
5. **Shared roles** (QA, reviewers, data) are backed by their twin: QA-12 covers QA-11 and vice versa; Rev-15 covers Rev-14 only for queueing. A 10/10 still needs both scores.
6. **The Orchestrator itself:** an hourly scheduled task starts a fresh Orchestrator that reads the register and resumes, in case this session ends.

**Honest limits in the current environment:** there is no live 15-second heartbeat, so failures are detected when an agent errors or stalls, not on an exact 60-second clock. About 10 agents can run at the same moment. Writes to WordPress may ask the owner for approval.
