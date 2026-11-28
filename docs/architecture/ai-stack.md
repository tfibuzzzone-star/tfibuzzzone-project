# How TFIBuzzZone is being built: the AI and technology stack

This describes what is **actually used**, and what isn't, so nobody assumes tools that aren't running.

## The short version

| Layer | What we use | What it does here |
|---|---|---|
| **LLM** | Claude (Anthropic): the Orchestrator session and every sub-agent | Plans, writes, reviews, tests and reports. Every agent is a Claude instance with its own instructions |
| **Agentic framework** | Claude's built-in agent harness (sub-agents launched by the Orchestrator session) | Parallel agents (up to about 10 at once), each with one role, reporting back to the Orchestrator. Roles, gates and handoffs are defined in `docs/plan/` |
| **MCP (Model Context Protocol)** | MCP connectors: **WordPress.com** (read/write the site), **GitHub** (this repository), **Claude Docs / Design / Whiteboard** (blueprint, mockups, mind map), **Claude in Chrome** and the built-in browser (real screenshots and testing). **Atlassian** (Bitbucket) is pending the owner's connection | How agents reach real systems: reading pages and records, writing drafts, pushing commits. MCP is the integration layer |
| **Retrieval ("RAG")** | Agentic retrieval through MCP: agents look up the live site, the Source Register (page 939), the defect backlog and the repository at the moment they need them | Gives agents current, citable facts. There is **no vector database** and no embedding index |
| **Orchestration and state** | The task register (`register/tasks.json`), checkpoint files, change-sets and the Orchestrator lease, all in git (`docs/plan/03-workflow.md`) | Deterministic workflow state with an audit trail; any Orchestrator can resume from it |
| **Scheduling** | Claude scheduled tasks (hourly) | Orchestrator check-in and data-sync evidence check |
| **Website platform** | WordPress.com (Atomic plan), block theme, 13 custom TFIBuzzZone plugins, Jetpack | The actual product: film and people records, box office, ratings, newsroom, games |
| **Data pipelines on the site** | The site's own Hourly Source Sync, Reporting Records and Critic Coverage plugins | Import approved source batches and RSS. Their runs must be proven with evidence (`docs/plan/05-data-rules.md`) |
| **Quality tooling** | `tools/token_audit.py` (static design audit), the in-browser token audit, axe-core, Lighthouse (lab) | The gates every task passes |
| **Version control and reporting** | GitHub (private repo, `master`); Bitbucket mirror once connected | Plan, designs, site metadata export, agent reports |

## Why not LangGraph, LangChain, n8n or a vector database (for now)

| Tool | What it's good at | Why it isn't used now | When it would make sense |
|---|---|---|---|
| **LangGraph** | Explicit, persistent agent graphs with checkpoints, running on your own servers | Our workflow graph is already defined as states in `03-workflow.md` and run by Claude's harness. Adding LangGraph means hosting and maintaining a Python service | If the sprint workflow becomes a permanent 24/7 production system that runs without a chat session |
| **LangChain** | Wiring LLM calls, tools and retrievers in code | MCP connectors already give agents their tools; no custom application code is needed | If TFIBuzzZone later adds an on-site AI feature, such as "ask about any Telugu film" |
| **n8n** | No-code scheduled automations and webhooks | Hourly checks run as Claude scheduled tasks; site imports run in the site's own plugins | A strong fit **after launch** for routine automations without an LLM: posting approved articles to X/Instagram, Slack alerts when a sync fails, a nightly backup check |
| **Vector database / classic RAG** | Semantic search over large text collections | Agents need exact, current facts (a film's release date, a sourced figure), which direct lookups give more reliably than embeddings | For a reader-facing AI search or Q&A over 1,686 films and all articles, with citations back to the record |

## How a piece of work flows through the stack

1. The **Orchestrator** (Claude) picks a READY task from the register and launches a **developer agent** (Claude) with the goal card and task card.
2. The developer reads current facts through **MCP** (WordPress.com, Source Register) and writes a **draft or change-set**, never the live page.
3. **QA agents** test it with real browsers (Chrome / built-in browser via MCP) and the token audit.
4. **Two reviewer agents** score it on the 7-dimension rubric.
5. The **release agent** applies the approved revision through **MCP**, checks the hash and verifies it live.
6. Every step writes a **report** to `reports/` (`reports/README.md`), mirrored to Bitbucket when connected.

## Honest limits

- About 10 agents at the same moment.
- No live per-second heartbeat.
- Scheduled checks at most hourly.
- Writes to WordPress may need the owner's approval.
- Work pauses when the Claude usage limit is reached, and resumes from the register when it resets.
