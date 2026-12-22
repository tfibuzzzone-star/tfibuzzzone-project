# TFIBuzzZone site audit

[Read the baseline audit](baseline-audit.md).

WordPress.com starts the Chromium browser suite through GitHub Actions, then collects the report and emails it to the configured TFIBuzzZone address. The workflow accepts a WordPress-supplied audit ID, with no GitHub timer configured.

## Local test

Use Node.js 22 or newer.

```sh
npm ci
npx playwright install chromium
npm run audit
```

The script writes the report, JSON observations and screenshots under `artifacts/`. A failed site journey appears in the report. Failure to generate the report fails the workflow. Browser access limitations are reported alongside site findings.

Scores in each automated report refer to the reviewed baseline. Live checks capture current page response, responsive overflow, feature failures and benchmark availability. Qualitative design and editorial scores need a fresh review.

## WordPress.com setup

1. Install and activate the plugin in `wordpress/tfibuzzzone-audit.php` as `tfibuzzzone-audit`.
2. Save a fine-grained GitHub token in **WordPress admin → Tools → TFIBuzzZone Audit**. Limit it to this repository and grant **Actions read and write**. WordPress stores the token as an administrator setting and the form never displays it after saving.
3. Add a server cron job for `wp tfbz-audit tick` in the WordPress.com Hosting Dashboard. Use **Custom**, **12 times per hour**. The command handles one active run at a time, dispatches when six hours have elapsed, and polls for the report between dispatches. The hosting service can jitter individual ticks.
4. Verify the first WordPress-initiated workflow under GitHub Actions and confirm that the report reaches the inbox. Find detailed observations and screenshots in the private workflow artifacts. The WordPress status page reports SMTP acceptance, which is separate from inbox receipt.
