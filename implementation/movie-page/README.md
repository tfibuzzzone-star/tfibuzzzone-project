# Movie page v2 (draft previews only)

- `rrr-v2-preview-5110.blocks.html`: first preview (self-contained), draft page 5110.
- Shared design: synced pattern **5114**, which holds the CSS + JS. It is used by:
  - draft 5116: Kalki 2898 AD (pending state, under 5 verified reviews)
  - draft 5117: Tillu Square (6.0 from 17)
  - draft 5118: Aakasamlo Oka Tara (6.3 from 34)
- Each film page holds only its own data (taken from `tfbz_movie` meta) plus `[tfbz_live_critics]` and `[tfbz_live_collections]`.
- Draft approval queue for the owner: page 5119 (`../approval-queue-5119.blocks.html`).

The shared `single-tfbz_movie` template has NOT been changed. Rolling out to every film page needs owner approval.
