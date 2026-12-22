# Where booking tests run

| Stage | Address | Data and connections | Owner and exit check |
| --- | --- | --- | --- |
| Each code change | Temporary WordPress on the GitHub runner at 127.0.0.1:18765 | Disposable database and fictional screens. Booking requests stay on the runner. | Agent 5 checks activation, concurrent seat holds and confirmation. |
| Shared rehearsal | Proposed: booking-staging.tfibuzzzone.com | Separate access-controlled WordPress installation, separate database, test credentials and sample inventory. Route test email to a test inbox. | Agents 4 and 5 test on phones, check keyboard access and weak connectivity, and time a first installation. |
| First live pilot | Production address selected by owner before launch | One operator-approved screen, reconciled inventory, approved payment account and gate scanner. | Agent 6 records the go-live decision after a paid order, refund, gate scan and rollback rehearsal have evidence. |

The staging address is a proposal. No DNS record or Hostinger installation was created by this delivery. A single staging site can hold several fictional theatres and cities. Create short-lived previews only when teams need to test conflicting changes side by side. Never point a test at another seller’s live booking service.

AMC documents a [sandbox website and API](https://developers.amctheatres.com/GettingStarted/Sandbox) with test theatres. Razorpay documents [separate payment test keys and simulated outcomes](https://razorpay.com/blog/accept-international-payments-webflow/). These are examples of isolated test services. They do not disclose the companies’ entire internal release processes. Use the sandbox of the provider actually contracted for TBZ when testing an integration.
