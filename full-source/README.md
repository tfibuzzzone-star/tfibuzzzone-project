# TFIBuzzZone full source package

This folder collects the source, design, configuration, published content and automation that could be read for tfibuzzzone.com on 22 December 2026. It is **not yet enough to rebuild the live site**: the PHP code of most custom plugins, the full database and the media files still have to be copied from the host. [STEP-BY-STEP.md](STEP-BY-STEP.md) gives the full steps, and [PLUGIN-COVERAGE.md](PLUGIN-COVERAGE.md) lists every custom plugin.

The rest of the branch is the same as `master`: plans, agent roles, design prototypes, component candidates, tests, CI workflows and the n8n sandbox.

## What is where

| Path | Contents |
| --- | --- |
| `wordpress/plugins/` | Installable plugins that match the live version |
| `wordpress/plugins-older-than-live/` | Newest source found in GitHub for three plugins. The live versions are newer, so do not install these over them |
| `wordpress/plugins-public-assets/` | CSS, JavaScript and fonts the live plugins serve to visitors. No PHP |
| `wordpress/theme/` | The active theme's served files: `style.css`, `theme.json`, `navigation.js`, fonts. `functions.php` and other PHP are missing |
| `wordpress/design/` | Current templates, header and footer, shared patterns, global styles and custom CSS |
| `wordpress/content/` | Block markup of all published pages and posts, with `index.json` for titles, links and dates |
| `wordpress/catalog/` | Published movies, people, film terms and media references |
| `wordpress/config/` | Site settings, plugin list with versions, Jetpack modules, content types, PHP and WordPress versions |
| `apps/tbz_booking/` | Booking platform, mobile app, plugin source and tests, from commit `b76a7c1` (`dev/rh-mobile-splat-upgrade`), the version now live. Old release ZIPs are left out |
| `apps/tbz_ott/` | OTT app, from commit `f4637fc` |
| `apps/tfibuzzzone-site-audit/` | Browser audit, from commit `3957c0c` |
| `from-branches/` | Files that exist only on side branches of this repository, one folder per branch. Files a branch merely changed are not copied |
| `automation/` | [Scheduled tasks, alerts](automation/README.md) and open GitHub issues |
| `tools/build_manifest.py` | Rebuilds `manifest.json` and the coverage table. `--check` verifies every file |

The home page is page 22267. The older `site/snapshot/` folder on this branch shows the site on 1 December, when the home page was 5094.

## Not included

- PHP for the plugins marked older or missing in the coverage table, and the theme's PHP
- The database: drafts, private pages, box-office and critic records, comments, users, form responses, plugin options
- Uploaded images and video
- Keys, tokens and passwords
- Third-party plugins such as Jetpack. Reinstall them using the versions in `wordpress/config/plugins.json`
