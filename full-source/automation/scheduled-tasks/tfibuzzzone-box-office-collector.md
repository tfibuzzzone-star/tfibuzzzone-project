# TFIBuzzZone box office collector

- Schedule: `CRON_TZ=Asia/Singapore 11 13 * * *`
- Enabled on 22 Dec 2026: no
- Connectors: Claude_Docs, WordPress, Claude_Code_Remote

## Prompt

Task: collect new theatrical box office figures for recently released Telugu films on the TFIBuzzZone WordPress.com site (blog ID 258869191) and prepare them for approval. Do not publish anything yourself.

1. With the WordPress connector, list tfbz_movie posts and pick films released in the last 21 days (read the release date from each film). If none, finish with a one-line summary.
2. For each such film, web search for figures announced by the producer or distributor (their official social posts or press notes as quoted by news outlets) and by reputable published trade reports. Prefer figures that name their source. Do not copy tables from Sacnilk or any site whose terms are not cleared in the private page 'Source register' (id 939); read that page first and obey its 'Allowed use now' column.
3. For each new figure not already recorded for the film, create a REVIEW DRAFT: a tfbz_source_batch post with status 'draft' (never 'private' or 'publish', which would apply it) whose content is one JSON array in the same format as batch post 751, for example [{"kind":"collection","film":<film post id>,"source_film":"<title>","source_year":<year>,"checked":"<today>","source":"<url of the report>","period":"<what the figure covers>","worldwide_gross":<crore>,"india_gross":<crore>,"india_net":<crore>,"overseas_gross":<crore>}] using only the fields the source actually states and omitting the rest. Title it '<Film> · <source name> · <day or date>'.
4. Never invent or estimate a figure, and never add two sources together.
5. Send one push notification listing which films have new drafts waiting for approval, or finish silently if there are none. Do not change anything else on the site.
