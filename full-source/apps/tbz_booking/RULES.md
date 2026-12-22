# Project rules

1. **Keep one source of truth for seats.** The server decides availability for each show and seat. Check every selected seat together when holding or confirming. A conflict must leave the whole selection consistent.
2. **Separate examples from operator inventory.** Label sample venues, layouts and demo confirmations. Record a venue-authorized layout and its date before enabling real seat selection. Track unknown values explicitly.
3. **Preserve the meaning of a seat label.** The same label may exist in different screens or shows. Keep a stable identifier per screen seat and reserve it per show. Keep aisle gaps out of seat capacity.
4. **Keep credentials and customer records outside Git.** Store deployment secrets in the host or approved secret store. Use synthetic fixtures in documentation, screenshots and tests. Never put a customer's active hold token into a work log.
5. **Design for recovery.** Show a clear path after a timeout, an expired hold or another visitor taking a seat. Preserve confirmed bookings on retry. Verify migrations and recoverability before changing a deployed database.
6. **Describe measured results precisely.** Report environment, test date, device, number of runs and result. Record untested claims explicitly; zero latency and subjective quality ratings are not release measurements.
7. **Use independent review.** The implementation owner, reviewer and final approver must be identifiable. Tie the approval to the reviewed revision and environment. Return open critical issues to the owner before release.
8. **Keep installation reproducible.** When a route, shortcode, platform requirement, schema or package layout changes, update its guide and repeat the fresh-install checks.
