# TBZ OTT WordPress pilot

The pilot is an [unpublished WordPress page](https://tfibuzzzone.com/?page_id=21617&preview=true) on Tfibuzzzone with a single free-to-watch film. [Edit the page in WordPress](https://tfibuzzzone.com/wp-admin/post.php?post=21617&action=edit). The language list describes the catalog planned for TBZ OTT. The test film plays with its original soundtrack and has no spoken dialogue. The page should not present any of the listed languages as a dub, caption track, or library that is currently available.

## Draft navigation

The `TBZ OTT · Free to Watch` entry jumps to the player. The `Languages` entry jumps to the WordPress Tabs block, with All, Telugu, Tamil, Hindi, English, Malayalam, and Kannada. Each language has its own panel with a catalog status and a link back to the film. Film information and credits are in an expandable section. The shared site header can link to `/tbz-ott/` when the page is ready for publication.

The page uses native WordPress blocks, one hosted film still, and the native browser player. Video preload is disabled to avoid downloading the film before someone presses play. The still serves as both the feature art and the player poster, and is covered by the film's attribution.

## Film and release

- **Film** — *Big Buck Bunny* (2008), directed by Sacha Goedegebure. The Blender Foundation made it using 3D computer animation. It plays as a standard flat video and needs no glasses. It is not a CinemaScope presentation.
- **WordPress playback copy** — The native video block streams the Wikimedia Commons WebM file. It contains VP9 video at 854 × 480 and 60 fps, with six-channel Opus audio. It plays in approximately 16:9 and runs about 10 minutes 35 seconds, including the end credits. WordPress returned `videopress_not_available` on Media Library import. The separate GitHub pilot uses a locally hosted H.264/AAC MP4.
- **Rights** — © 2008 Blender Foundation / www.bigbuckbunny.org. Creative Commons Attribution 3.0 Unported allows worldwide reuse and commercial streaming subject to the license. Keep the full end credits, link the license, and note the re-encoding. Avoid applying DRM or terms that restrict reuse of the film under its license. [Blender's project and attribution terms](https://peach.blender.org/about/) · [License](https://creativecommons.org/licenses/by/3.0/legalcode.en) · [Source file and attribution](https://commons.wikimedia.org/wiki/File:Big_Buck_Bunny_4K.webm)
- **Other formats** — The WordPress pilot uses WebM. An H.264/AAC MP4 can provide an alternate source when a browser cannot play VP9 or Opus. Evaluate HLS if adaptive streaming becomes necessary. A 3D animation production can be delivered as an ordinary 16:9 video. Preserve the source framing for future widescreen titles. Treat alternate audio, captions, and posters as separate assets with their own permissions and quality checks.

## Test the draft

| Check | Expected result |
| --- | --- |
| Open the preview while signed in to WordPress | The TBZ OTT draft loads, with one film and the credit visible. |
| Play on desktop and a phone | The film starts on request, shows its native controls, and plays inline on mobile where supported. |
| Pause, seek, and use fullscreen | Playback resumes at the chosen time. Both picture and soundtrack are present. |
| Check the full screen and end credits | The image keeps its 16:9 shape and the original credit roll remains intact. |
| Test the language tabs | The All tab is selected first. Each language opens its own panel, with an accurate catalog status and a link back to the film. No dub or caption is advertised. |
| Check keyboard access and displayed links | Use Tab to reach the navigation, language tabs, player, and expandable credits. Check that arrow keys move between language tabs. The license link opens CC BY 3.0. |

If the preview says the page is missing, check that you are signed in to the correct WordPress site and have draft editing access. If the video stalls or seeking fails, check the media URL, its `video/webm` content type, and whether the delivery host supports HTTP byte ranges. The current source returned HTTP 206 in a range test. If picture or audio is missing, confirm the browser supports VP9 and Opus, then try the Wikimedia Commons link below the player.

## Before opening the page to the public

For an Indian launch, review the applicable publisher, film classification, accessibility, complaint-handling, and disclosure requirements against the actual site and operating entity. Evaluate accessible playback, captioning for meaningful sounds, and audio description. Check what WordPress and the media delivery host collect before writing privacy disclosures. Review each future film, language track, subtitle, and poster for the intended territories and use. This draft contains no subscriptions or payments.
