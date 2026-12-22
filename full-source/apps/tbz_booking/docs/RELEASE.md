# TBZ Booking 0.1.0 release decision

## Decision, 4 December 2026

Agent 6 approved publishing this source and plugin package for an isolated, fictional-inventory staging trial. Use it to find out whether a new administrator can install the plugin and two customers can safely compete for the same seats. Production sales, live deployment, and the one-hour setup target are pending separate evidence.

| Responsibility | Assigned agent | Work or decision |
| --- | --- | --- |
| Scope, coordination, repository and ZIP | Agent 1, project lead | Owns the handoff, packages these source files, and records the repository commit. |
| Theatre data | Agent 2, next pilot assignment | Awaiting operator-supplied plan and inventory authorization. The sample screens are fictional. |
| Implementation | Agent 3, backend; Agent 4, frontend | Wrote the WordPress booking service and browser interface. |
| Documentation and product research | Documentation and benchmark agents | Wrote the installation, project operations and reference material. |
| Independent functional review | Agent 5, QA | See [test evidence and outstanding checks](QA.md). |
| Release decision | Agent 6, release review | Independently inspected source and installation instructions and reran the UI smoke test. Approved trial publication only. |

## Evidence and conditions

The UI smoke test ran the shipping JavaScript through selection, conflict recovery and confirmation, using a simulated browser and API in both WordPress URL formats. Inspection found server-side validation and a revision-checked write for the complete set of selected seats. Live tests must confirm this behavior in WordPress and MariaDB. Use the [deployment walkthrough](DEPLOY.md) to check setup duration, a competing hold, hold expiry, the actual mobile layout, keyboard access and rollback. Add the URL of any successful automated run to the next release record.

Before opening a real box office, obtain the cinema's permission and signed-off seating plan, reconcile the live inventory with the physical box office, and verify payment, refund and admission handling end to end. Record field or representative-device measurements for speed and task completion before promising an experience rating.

## Reviewed source files

Compare the unzipped plugin with these SHA-256 digests. A change to any file requires a new comparison and review.

    a2f20fe7c4338ae1e388cb542dc917b04a2e720d33e30047442a9746b41ca1f7  tbz-booking/tbz-booking.php
    0e97c7b1c19b5735fb459fb8221483985d3edb224073c285418c1d2cc6b04c1e  tbz-booking/assets/app.css
    36e870675df5cb74147e5489f5df13524a4df5b13b1c69cbd4e41d34a5e434ff  tbz-booking/assets/app.js
