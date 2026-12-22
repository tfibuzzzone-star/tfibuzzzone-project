# TBZ OTT

A standalone streaming app. The first film is *Big Buck Bunny*, available in the free catalog with its original soundtrack and end credits.

## Run locally

Use Node.js 22.13 or later and FFmpeg with libx264 and AAC support.

```sh
npm ci
npm run build
npm run media:prepare
npm start
```

Open `http://localhost:3000/ott`. Set `PORT` to use another port. The first media build creates HLS playlists and segments at 360p and 480p from the bundled MP4. Generated media and the browser bundle stay outside Git. Progressive MP4 playback remains available if HLS assets are missing or HLS playback fails. Run `npm test` for the account and language opt-in regression checks.

## Routes and playback

- `/ott` shows the featured film, free films, language collections, and recent additions. Watching part of a film adds a Continue Watching row.
- `/ott/movies` collects free films. Search and poster cards open the theater.
- `/ott/language/[lang]` lists only films tagged with that language. Empty collections offer an email opt-in.
- `/ott/watch/[slug]` provides adaptive playback, quality, seeking, speed, volume, and fullscreen. On a suitable keyboard, press Space or K to play and pause, Left and Right to skip ten seconds, F for fullscreen, and M to mute.
- `/ott/my-list` stores guest saves in the browser. Signed-in users sync their list and watch progress through SQLite.

The local service creates its database at `data/tbz.sqlite`. Set `TBZ_DB_PATH` to use a different persistent volume. The language opt-in records preferences in the database. Email delivery still requires a mail service and a release workflow. The pilot's audiovisual source has no alternate audio or caption tracks. The theater shows track selectors when HLS supplies those tracks.

## WordPress deployment

Run `scripts/package-wordpress.sh /tmp/tbz-ott.zip` to build the standalone WordPress plugin. Upload and activate `TBZ OTT` to serve the app on `/ott/` and its child routes. The plugin renders its own document so it needs no theme, menu, or global style edits. Deactivating the plugin restores WordPress’s original route handling and preserves the editorial page.

The WordPress ZIP includes a progressive MP4 using the same custom theater controls as the standalone app. For the larger adaptive package, the standalone server continues to serve the generated 360p and 480p HLS renditions. Guests use browser storage. Signed-in WordPress visitors sync saves and playback to WordPress user metadata, and Notify Me records language preferences through the WordPress REST API.

## Source and launch scope

*Big Buck Bunny* is © 2008 Blender Foundation / www.bigbuckbunny.org under [CC BY 3.0 Unported](https://creativecommons.org/licenses/by/3.0/). See [Blender’s attribution terms](https://peach.blender.org/about/) and the [Wikimedia Commons source](https://commons.wikimedia.org/wiki/File:Big_Buck_Bunny_4K.webm). The poster is cropped from the film, and the copies were re-encoded for playback.

The former WordPress drafts remain available for reference. Review the launch territory and account-data retention as releases are added. See the [design and architecture package](docs/README.md) and [WordPress pilot notes](docs/wordpress-pilot.md).
