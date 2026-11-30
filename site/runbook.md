# TFIBuzzZone build, launch, and recovery runbook

Use the [handoff index](README.md) and [production inventory](production-inventory.json). This procedure has not been executed end to end. Record date, owner, result, and evidence for each phase. Complete staging acceptance before requesting a production cutover.

## Baseline

1. Record audit time and site ID.
2. Pin GitHub commit and branch.
3. Identify production and recovery owners.
4. Map production, staging, and local environments.
5. Record WordPress and PHP versions.
6. Record active theme and parent.
7. Inventory installed and must-use plugins.
8. Record homepage, posts page, and permalinks.
9. Inventory critical routes and integrations.
10. Agree recovery time and data-loss objectives.

## Code and configuration

11. Obtain the deployed theme package.
12. Obtain all deployed project plugin packages.
13. Hash and compare packages with Git.
14. Review and version project-owned source.
15. Record dependencies and shortcode owners.
16. Capture templates, template parts, and patterns.
17. Capture menus, global styles, CSS, and embedded scripts.
18. Pin sources and versions for managed dependencies.
19. List configuration keys and secret-store references.
20. Build a release manifest with install order and hashes.

## Database and editorial backup

21. Confirm hosting-supported backup access.
22. Capture a full database backup in restricted storage.
23. Export WordPress content separately via wp-admin.
24. Verify custom post types and taxonomy coverage.
25. Count pages and posts by status.
26. Count movie, person, critic, and box-office records.
27. Verify revisions, redirects, and plugin options.
28. Locate reader ratings and moderation records.
29. Verify foreign IDs and attachment links.
30. Record timestamps, checksums, and storage references.

## Media and rights

31. Inventory originals and derivatives.
32. List external artwork and trailer references.
33. Map assets to posts and attachment IDs.
34. Archive permitted media originals.
35. Document credit, scope, and expiry for each asset.
36. Prepare approved fallback artwork.
37. Measure poster and portrait coverage.
38. Verify official trailer embeds.
39. Check image descriptions and mobile loading.
40. Hash the archive and reconcile it with the inventory.

## Data and editorial verification

41. Check private source register 939.
42. Confirm canonical metadata fields.
43. Resolve ambiguous movie matches.
44. Verify releases, credits, and reciprocal person links.
45. Verify critic attribution, scale, and reuse permissions.
46. Test minimum critic sample and duplicate handling.
47. Verify reader consent, moderation, and vote thresholds.
48. Verify market, currency, cutoff, and gross/net definitions.
49. Reconcile article bodies, bylines, dates, media, and revisions.
50. Record outstanding approvals by launch item.

## Private staging restore

51. Confirm a compatible private staging target.
52. Verify access controls and indexing settings.
53. Disable outbound email, social, and scheduled integrations.
54. Install pinned runtime, theme, and plugins.
55. Restore the database.
56. Restore uploads and generate any missing derivatives.
57. Use a serialization-aware environment URL rewrite.
58. Restore templates, homepage, menus, and permalinks.
59. Clear caches and compare counts and sample records.
60. Record commands, artifact hashes, elapsed time, and outcome.

## Acceptance tests

61. Run relevant CI checks at the pinned commit.
62. Check signed-out homepage on desktop and mobile.
63. Check Newsroom, archives, and article dates.
64. Test Telugu and alias search, including zero results.
65. Test filters, paging, person links, and watchlist.
66. Test ratings boundaries and review visibility.
67. Compare shared box-office figures and cutoff labels.
68. Check keyboard access, focus, contrast, and reduced motion.
69. Measure representative mobile pages.
70. Check draft and private visibility across direct URLs, REST, feeds, and search.

## Release and rollback rehearsal

71. Name release operator and independent verifier.
72. List exactly what the owner is approving.
73. Verify deployable package hashes.
74. Confirm former homepage 7 remains draft or reverify its state.
75. Rehearse a published fallback for homepage 5094.
76. Rehearse theme and plugin rollback using the prior package.
77. Rehearse database rollback and reconcile later writes.
78. Rehearse recovery from partial release failure.
79. Record actual recovery time and remaining defects.
80. Obtain editorial, rights, QA, and owner sign-off.

## Approved launch

81. Confirm the launch time and timezone.
82. Take and verify the final backup.
83. Reconcile staging and production manifests.
84. Apply approved changes in rehearsed order.
85. Verify homepage, Newsroom, and sampled film URLs.
86. Switch off Coming Soon after explicit approval.
87. Test public HTTPS paths signed out.
88. Verify canonicals, robots directives, and sitemap.
89. Retest public search and private-record visibility.
90. Log release results or invoke the rehearsed rollback.

## Operate and prove recovery

91. Review uptime, errors, and broken links.
92. Check production job execution records.
93. Reconcile first content, ratings, and box-office changes.
94. Record analytics and indexing baselines.
95. Track stale data, unavailable media, and rights expiry.
96. Update Git and inventory when deployed versions change.
97. Maintain backup catalogue and operator access.
98. Repeat a clean staging restore.
99. Have another operator follow the runbook and record gaps.
100. Close recovery acceptance after independent verification.
