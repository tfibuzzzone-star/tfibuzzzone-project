# Sample splat: source and licence

Development sample for Real Hall View ([plan](../../platform/docs/REAL-HALL-VIEW.md), section 8 step 1). It is **not a cinema**: it is an apartment living room with a virtual screen and seats.

| | |
|---|---|
| Title | SA3D_R&D_XP47 |
| Author | Stephane Agullo, <https://sa3d.fr> |
| Original page | <https://superspl.at/view?id=cdcec084> |
| Obtained from | PlayCanvas engine repository, `examples/assets/splats/apartment.sog`: <https://github.com/playcanvas/engine/blob/main/examples/assets/splats/apartment.sog> (added in commit `e2d82c0`, 21 January 2026) |
| Licence record | `apartment.txt` beside it: <https://github.com/playcanvas/engine/blob/main/examples/assets/splats/apartment.txt> |
| Licence | **CC BY 4.0**, <https://creativecommons.org/licenses/by/4.0/>: commercial use and redistribution allowed; the author must be credited and changes indicated |
| Date checked | 7 December 2026 |
| Downloaded file | `apartment.sog`, 8,379,050 bytes, 661,466 splats, SH degree 0 |

The licence record reads: "license type: CC-BY-4.0 … requirements: Author must be credited. Commercial use is allowed."

**Limitation:** superspl.at is not reachable from the agents' network, so the licence was read from the record PlayCanvas publishes with the file, not from the author's page. Open the original page once before any public (customer-facing) use.

## Required attribution

Show this wherever the sample is displayed (for example the viewer's info panel):

> "SA3D_R&D_XP47" by Stephane Agullo (sa3d.fr), licensed CC BY 4.0 (creativecommons.org/licenses/by/4.0). Cropped, re-encoded to SPZ and given a virtual screen and seats by TBZ.

## Changes made by TBZ

1. Cropped to the living room (file-axis box x −14.5…−4.6, y −3.7…0.4, z −8.7…−0.1), which removes the outdoor terrace.
2. Full detail: all 296,472 splats in the box, SH degree 0 (the source has no higher bands), SPZ v3.
3. Coarse preview: decimated (merged) to 70,000 splats, SPZ v3. Merged splats with opacity above 1 are clamped to 1 by the SPZ format.
4. Virtual cinema layout in [`manifest.json`](manifest.json): a 2.6 m × 1.09 m (2.39:1) screen centred on the room's wall TV, 0.70 m above the floor; rows A–C at 3.5, 4.5 and 5.5 m with five seats each (0.55 m pitch), placed where the seated eye position is clear of furniture; an exit sign over the door. The axes and transform were fitted by hand to the splat's floor (file y −0.01), TV wall (file z −8.06) and TV centre (file x −9.4). The source is close to metric: ceiling 3.3 m, door 2.0 m.

Command used (from the repository root):

```sh
node platform/scripts/splat/prepare-hall-splat.mjs --in <dir>/apartment.sog --out halls/sample/dist --name sample \
  --box=-14.5,-3.7,-8.7,-4.6,0.4,-0.1
```

## Built files (not in git)

The `.spz` files are larger than 2 MB (full) and are published as GitHub Release assets; `halls/sample/dist/` is git-ignored. The manifest's `fullUrl` and `coarseUrl` hold `<HALLS_RELEASE_TAG>` until the release exists.

| File | Bytes | Splats | SHA-256 |
|---|---|---|---|
| `sample-full.spz` | 4,511,265 | 296,472 | `e0ffbf48c36efedde6f8fa385700cc7457e12091da0d1605b073df3e5faa8fc5` |
| `sample-coarse.spz` | 1,150,426 | 70,000 | `2550b09229e4ad4bc8fe61d7061c91f765b04271ac0acba48da4d58a5071a4dc` |

Decimation is multi-threaded, so a rebuild can give a coarse file with a different hash; the published asset and the manifest hash are the reference.

## Why this sample

No free theatre or auditorium splat with a CC0/CC-BY licence was found from the agents' network (searches on 7 December 2026; Hugging Face, Sketchfab and superspl.at are blocked there). Candidates rejected:

- `knock-community-hall.sog` (same PlayCanvas folder, CC BY 4.0): an **outdoor** drone capture of a hall building, no interior.
- `saint-germain-villas.sog`: CC BY-**NC** 4.0, no commercial use.
- InteriorGS (manycore-research): own licence, commercial use not confirmed.
- SceneSplat-7K: inherits ScanNet / Matterport licences (non-commercial).
- 3DGS paper scenes (Mip-NeRF 360 "room" and others): research-only licence.
