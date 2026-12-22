# Article benchmark metadata v1

Source: 500-parameter audit, latest private article prototypes (5105 and 5122). The three CSVs preserve the full decision matrix, the 10-source observation matrix, and research evidence. **282/500 draft-code flags; 33 provisional feature-level ratings; 0 independent 10/10 approvals** as of 29 November 2026, 15:01 SGT. The current source of truth is the CSV, not this historical count.

- `decisions.csv`: parameter IDs, chosen source or standards-led target, provisional example score (blank = unknown), rationale, target, evidence, implementation, testing, independent review, acceptance and remarks.
- `competitor-comparison.csv`: 500 x 10 observations; NV means not verified. These are not 5,000 completed measurements.
- `research-sources.csv`: sample URLs, limits, policy and release evidence.
- `schema.sql` and `load_metadata.py`: normalized SQLite metadata import, with foreign keys, rating constraints, immutable content-hash snapshots, and a joined tracker view. Re-importing identical content is idempotent. Source suitability ratings remain provisional; competitor comparison ratings and unverified values remain NULL. QA table starts empty because no individual independent QA submissions are present.
- Run `python metadata/article-benchmark/v1/load_metadata.py --db article-benchmark.sqlite` from the repository root. Read `uiux_parameter_tracker` filtered by snapshot_id. A changed CSV creates a new snapshot, preserving history.

This is a local/CI staging database, not a WordPress production migration. Deployment into the actual metadata database requires confirming its engine, schema, access and backup/rollback. No production changes or site launch are authorized by this PR. Coming Soon stays ON. Independent review is required under GOAL.md.
