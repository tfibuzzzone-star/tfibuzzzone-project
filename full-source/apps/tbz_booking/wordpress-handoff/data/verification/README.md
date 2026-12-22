# Theatre directory verification progress

The initial directory snapshot has 1,492 existing records across Andhra Pradesh and Telangana. The district evidence sheets record public lookups and retain the original IDs. To recalculate coverage from the repository root, run:

```sh
python3 wordpress-handoff/data/verification/summarize.py
```

## Rollup · 5 December 2026

| Measure | Result |
| --- | ---: |
| District evidence sheets | 6 |
| Evidence rows across those sheets | 291 |
| Unique existing directory records reviewed | 231 |
| Additional leads | 16 |
| IDs appearing in multiple sheets | 44 |
| Andhra Pradesh snapshot records covered | 231 of 1,033 |
| Telangana snapshot records covered by these six sheets | 0 of 459 |
| Distinct primary public booking listing references | 103 |
| Unique records with unresolved district | 10 |
| Records with operator-confirmed operating status | 0 |
| Records with an operator-verified layout | 0 |

The numerator counts record IDs with any row in these evidence sheets. It includes unresolved records and rows that still need a public listing. The denominator is the current repository snapshot. The coverage does not measure all operating venues in either state or the percentage of the application ready to launch. Older public lookups embedded in the original app snapshot are outside this rollup.

The report counts a public booking listing by its provider and provider ID where present. For public pages without an ID, it uses the provider, path and displayed venue name. Providers can list the same cinema, and some listings represent rooms within a shared venue. For operating status the report looks for `Operator confirmed`. For layouts it counts records with a positive operator-verified layout count. Use the approved operator charts to establish the separate number of verified physical screens. [Operator intake](../../TBZ-Operator-Pilot-Intake.md)

The script retains conflicting district assignments for review. When one sheet leaves a district empty and another supplies it, the sourced assignment counts. Do not choose among multiple distinct district assignments without resolving the evidence. The rollup reads the repository files and prints its result.

[YSR Kadapa](ysr-kadapa-2026-12-05.md) · [Annamayya](annamayya-2026-12-05.md) · [Tirupati](tirupati-2026-12-05.md) · [SPSR Nellore](spsr-nellore-2026-12-05.md) · [Prakasam](prakasam-2026-12-05.md) · [Markapuram](markapuram-2026-12-05.md)
