# From a demo seat to a real cinema booking

## How a booking works

A customer chooses a performance, sees the screen's seat plan and selects seats. The browser asks WordPress to hold the selection. The server checks the most recent inventory and grants a time-limited hold if all requested seats are available. Confirming a valid demo hold returns a reference. Once the hold expires another visitor can request the seats. The staged WordPress plugin uses sample inventory.

## Regional theatre catalogue

For real deployments, build the catalogue in this order. The table lists the proposed operator data model. The demo schema and fixtures provide a smaller starting point.

| Record | Required information | Why it matters |
| --- | --- | --- |
| State, district and town or city | Stable ID, local and English names when verified, parent location | Customers can distinguish venues in similarly named places. Start with Andhra Pradesh and Telangana. |
| Theatre | Operator identifier, venue name, full address, six-digit PIN, town, contact for verification | Confirms the actual venue and resolves conflicting listings. Keep private contact details outside public views. |
| Screen and layout version | Screen ID, operator screen name, capacity, effective date and source | A renovation or seat renumbering can change the plan. Existing performances retain their original layout version. |
| Row and physical seat | Row label, display order, actual seat label, physical position, section, type and operator-confirmed accessible features | Numbering may skip labels. Represent aisle breaks and gaps explicitly as empty positions. |
| Performance | Movie, language, format, local start time, venue timezone, screen and layout version | A seat belongs to a specific performance. Persist a timestamp with its timezone meaning. |
| Inventory, hold and booking | Performance and seat key, price tier, hold expiry, confirmation status, and booking reference | Supports conflict checks and allows settlement to be audited when payments are added. |

Agent 2 collects each operator's plan and effective date, records provenance, transcribes all rows and compares the number of physical seats in every row with the screen total. Independently check aisle positions, skipped labels and accessible positions against the diagram. Agent 5 records the review, and Agent 6 records the approved scope before the operator inventory can be published. Keep unresolved claims in the research backlog. Five candidate theatres were mentioned during planning; exact seating plans are awaiting confirmation.

## Responsibility at runtime

The browser owns selection and feedback. WordPress owns prices, availability, holds and confirmation. The database serializes competing claims to the same seats. Production payment events must be authenticated, processed idempotently and reconciled with inventory before a ticket can be issued. The staging demo has no payment processor or real admissions integration.

## Delivery milestones

| Milestone | Owner and handoff | Evidence of completion |
| --- | --- | --- |
| Reproducible staging demo | Agents 3 and 4 → 5 → 6 | Fresh install, completed sample booking, two-session contention and expiry checks, mobile and keyboard walkthrough; record actual results. |
| First verified pilot screen | Agent 2 → 5 → 6 | Operator-supported address, PIN, exact seat map, sums and layout version; compare a rendered map with the operator plan. |
| Real show management | Agent 3 with Agent 2 | Authorized operator can publish, reschedule and cancel performances; reconciled prices and inventories, audit trail and restoration test. |
| Payment and admission | Agent 3 with Agent 4 | Sandbox payment success, failure, duplicate callback, late payment, refund and ticket validation are exercised before any live sale. |
| Pilot and regional expansion | Agents 1 and 6 | Operator agreement, monitored deployment, accessible support, incident procedure, reconciliation and staged venue onboarding. |

## Experience and performance targets

On a production-like staging system, measure the booking page on a representative mobile device and network. Proposed field targets at the 75th percentile are largest contentful paint within 2.5 seconds, interaction to next paint within 200 milliseconds and cumulative layout shift at most 0.1. Track availability and hold response times separately at p50 and p95 with the request rate, server location and test data size. Load-test concurrent selections for one popular show and reconcile confirmed seats against capacity. Keep live inventory responses uncached. Cache versioned static assets.

Smart features to evaluate after accurate inventory works include Telugu and English navigation, accessible-seat filters, seat grouping for families, alternatives when a desired show is full and digital ticket retrieval. Confirm venue support, user value and accessibility before scheduling them. Use measured outcomes such as time to find adjacent seats, successful task completion, and recovery after a conflict.
