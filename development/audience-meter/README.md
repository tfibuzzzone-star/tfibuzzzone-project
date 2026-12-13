# Audience Meter integration candidate

This is a standalone eligibility and display adapter, not a deployed WordPress plugin. The installed TFIBuzzZone Reporting Records 1.0.6 already advertises moderated first-party votes; reuse that store. Its PHP source/schema was not retrievable from the repository during this audit. Do not introduce another vote database or enable public voting yet.

## Integration gates
- Obtain the existing plugin source, existing vote schema, moderation capability and consent/privacy mechanism. Verify source register page 939 and collect only first-party eligible votes.
- Derive account ID, published movie ID, nonce verification, consent and collection gate server-side. Require login; enforce unique (film, account) transactionally. A revision becomes pending. Moderator permissions must be enforced separately. Reject invalid requests; test CSRF, duplicate and concurrent submission, rate limits and withdrawal/deletion. Collection remains disabled until consent mechanism and independent QA are approved.
- Adapt canonical current vote rows to the pure aggregate function. Use the same aggregate on film details, Movie Meter, directory and home cards; never publish individual identifiers. Show Pending until 100 eligible moderated votes; use blue numeric score and count, explicit /5 on details, compact scale in lists. Never import uncleared provider counts. Invalidate cached aggregates after moderation or deletion.
- Test actual WordPress database and REST permission behavior, browser voting, source clearance, cross-page parity and rollback before release. Do not create fake votes in production. Use synthetic fixtures only in isolated test environment.

## Evidence
PHP lint and 18 local tests passed on a locally reproduced equivalent implementation on 1 Dec 2026 SGT. Run `php -l audience-meter.php` and `php test-audience-meter.php` on the exact candidate checkout before review. No live changes, no public vote submission or end-to-end acceptance claimed. Related issue #20.
