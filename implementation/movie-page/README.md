# Movie page v2 (draft previews only)

- `rrr-v2-preview-5110.blocks.html`: first preview (self-contained), draft page 5110.
- Shared design: synced pattern **5114**, which holds the CSS + JS. It is used by:
  - draft 5116: Kalki 2898 AD (pending state, under 5 verified reviews)
  - draft 5117: Tillu Square (6.0 from 17)
  - draft 5118: Aakasamlo Oka Tara (6.3 from 34)
- Each film page holds only its own data (taken from `tfbz_movie` meta) plus `[tfbz_live_critics]` and `[tfbz_live_collections]`.
- Draft approval queue for the owner: page 5119 (`../approval-queue-5119.blocks.html`).

The shared `single-tfbz_movie` template has NOT been changed. Rolling out to every film page needs owner approval.

## Live rollout (29 Nov 2026, owner-approved in chat)
- Template `single-tfbz_movie` was updated by appending ONE block (`single-tfbz_movie-mv2-addon.blocks.html`) before the footer.
- Content hash before: `b98ad778d5ba3855b6f7b3eeac9c9be1003ac90e`. Saved copy: `single-tfbz_movie.before-mv2.html`. After: `48f371ab0a0acc3c3b2a75cf69771ab7e0f6c415`.
- **Rollback:** remove the `tfbz-mv2-tpl-css` / `tfbz-mv2-tpl-js` html block, or restore the saved copy.
- Data comes only from each film's REST content (verified Critic Meter list, collections shortcode output). Nothing is invented; under 5 reviews shows the pending state.
- Checked live at 375 px: RRR 6.8/15, Aakasamlo Oka Tara 6.3/34, Tillu Square 6.0/17, Kalki/Hanu-Man/Bhogi pending.
