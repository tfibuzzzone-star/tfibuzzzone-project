# TFIBuzzZone pipeline watchdog

- Schedule: `CRON_TZ=Asia/Singapore 17 9 * * *`
- Enabled on 22 Dec 2026: no
- Connectors: Claude_Docs, WordPress, Claude_Code_Remote

## Prompt

Check that the TFIBuzzZone WordPress.com site (blog ID 258869191, tfibuzzzone.com) pipelines are alive. Using the WordPress connector, read private pages 627 (Reporting sync status), 693 (Film reporting health) and 859 (Critic source directory). Report: (1) when each hourly job last ran and whether any is more than 3 hours overdue, (2) any error or non-ok status, (3) whether any film with a release date in the last 7 days has no box office entry, (4) any film missing a trailer. Do not change anything on the site. Send a short push notification only if something is overdue, failing or missing; otherwise finish silently with a one-line OK summary.
