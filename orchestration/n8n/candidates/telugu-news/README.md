# English Telugu entertainment news publisher

Import [workflow.json](workflow.json) into n8n as a separate workflow. It starts inactive with `dryRun = true`.

The schedule uses `0 7-22 * * *` in `Asia/Kolkata`. It runs on the hour every day, with the first run at 7 AM IST and the last at 10 PM IST. Each of the 16 runs selects the longest-waiting approved posts, ordered by their last modification. The default batch is three posts if three are ready, or two if two are ready. If fewer than two qualify, the execution records the shortfall and publishes zero. Set `articlesPerRun` to 2 for a fixed target of two articles. Keep 32–48 approved posts ready per day to fill the schedule.

## Editorial approval in WordPress

1. Reserve a WordPress author account for the English Telugu entertainment release queue and a dedicated approval tag, such as `publish-approved-telugu-news-en`. Keep the release account under editorial control. Confirm that untrusted writers cannot edit its posts or assign articles to it.
2. Editors review original English-language articles covering Telugu films, trailers, theatrical releases, box office, OTT, glimpses, posters, muhurats, and entertainment celebrity news. Verify sources against the site's Source Register, fact-check the copy, and clear media rights under the [editorial rules](../../../../docs/plan/10-newsroom-editorial-design.md).
3. After approval, the editor routes the post to the release account, sets its status to **Pending Review**, and applies the approval tag. Other editors should remove the approval tag before editing or withdrawing a queued post, then reapply it after reviewing the final version. The workflow uses the release account and tag together as the approval signal, including editorial confirmation of the language and topic.

Authors or editors provide the drafts. This workflow handles scheduling and publication of existing WordPress posts.

## Configure and test on staging

1. Import the JSON and open the **Settings** code node. Set `wpBaseUrl` to the staging site's canonical HTTPS base URL, `releaseAuthorId` to the release account's numeric user ID, and `approvalTagId` to the numeric tag ID.
2. Create an n8n **Basic Auth** credential with the WordPress integration user's username and a [WordPress Application Password](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/#basic-authentication-with-application-passwords). Bind that credential to **Read approval queue**, **Recheck WordPress post**, and **Publish existing WordPress post**. The integration user needs permission to read and publish the release account's posts on the target site. Verify that the host accepts authenticated calls to its `/wp-json/wp/v2/posts` endpoint.
3. Keep `dryRun = true` and run manually with approved and unapproved sample posts. Inspect **Select approved articles** for `would_publish` or `insufficient_approved_posts`. On staging, set `dryRun = false` and test again. Verify the returned post IDs and links and confirm that WordPress displays the expected articles. Test batches of one, two, and three approved articles, and confirm that removing approval excludes a post.
4. Before production activation, obtain the project release owner's approval, configure the production URL and separate credentials, and repeat a production dry run. Activate a single publishing workflow and avoid overlapping manual writes. Pause the workflow in n8n when the queue needs maintenance.

The workflow rechecks status, author, approval tag, and last modification before issuing updates. It updates existing post IDs and skips published posts on future runs. WordPress updates posts individually. If a request fails mid-batch, check the execution and WordPress for the actual statuses before any manual retry. The two-article minimum applies to eligibility before writing. A partial WordPress failure can leave fewer than two newly published articles.
