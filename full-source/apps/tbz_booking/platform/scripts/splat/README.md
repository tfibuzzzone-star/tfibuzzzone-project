# Splat scripts (Real Hall View)

Turn a hall capture into the three `.spz` files the viewer loads, and check them. Plan: [platform/docs/REAL-HALL-VIEW.md](../../docs/REAL-HALL-VIEW.md), section 2. Capture steps: [docs/CAPTURE-GUIDE.md](../../../docs/CAPTURE-GUIDE.md).

| Script | What it does | Needs |
|---|---|---|
| `prepare-hall-splat.mjs` | Strip higher-order SH, crop and prune against the calibrated seating frusta, then decimate and check Tier 0 (≤ 400 KB, ~25k), Tier 1 (≤ 2 MB, ~120k) and Tier 2 (≤ 6 MB, ~350k) | Node ≥ 22.18 and npm network access (`@playcanvas/splat-transform@3.13.1`, CPU mode) |
| `spz-inspect.mjs` | Reads any `.spz` (v1–3 gzip; v4 zstd on Node ≥ 22.15) with no dependencies, prints count, SH degree, bounds, SHA-256 and checks budgets | Node ≥ 20 |

## Steps for a new hall

1. Get the capture file (Scaniverse PLY is best; SPZ, SOG, SPLAT and KSPLAT are also read).
2. Find the crop box: open the file in a splat editor (for example SuperSplat in a browser) and note the auditorium's min and max corners **in the file's own axes**, plus a margin of about 0.3 m. Or run once without `--box` and look at `boundsFile` from `spz-inspect.mjs`.
3. Build:

   ```sh
   node platform/scripts/splat/prepare-hall-splat.mjs --in capture.ply --out halls/<screen-id>/dist \
     --name <screen-id> --box=x0,y0,z0,x1,y1,z1 --manifest halls/<screen-id>/manifest.json
   ```

   Use `--box=...` (with `=`) because the numbers usually start with a minus sign.
4. Set the calibrated `seatingBlocks` (ordered rows and seat keys, with front-left, front-right, back-left and back-right floor anchors) before using `--manifest`. The script retains splats that intersect at least one padded seat-view cone, accounting for look-around, lean and Gaussian extent. It automatically lowers the point count if a tier exceeds its compressed-byte budget. The CLI reports the reduction for an SPZ source.
5. Fill `halls/<screen-id>/manifest.json` from `halls/TEMPLATE/manifest.json`, including `files.*.bytes`, `sha256` and `splats` from the output. Fit `transform.fileToHall` to the reference points, then check it:

   ```sh
   node platform/scripts/splat/spz-inspect.mjs halls/<screen-id>/dist/<screen-id>-full.spz \
     --manifest halls/<screen-id>/manifest.json --max-bytes 6000000 --max-sh 0
   ```

   In `boundsHall`, the floor should sit near Y = 0 (`p1` of Y about 0), and the screen wall near Z = 0.
6. Never commit the `.spz` files (`halls/.gitignore`). The Lead publishes them as GitHub Release assets and replaces `<HALLS_RELEASE_TAG>` in `fullUrl` and `coarseUrl`, and sets `files.detail.url` for the middle tier.

## Axes, in one place

- **File axes:** whatever the capture app wrote. For PLY that is RDF: X right, Y **down**, Z forward. `prepare-hall-splat.mjs` writes SPZ **without** converting axes (splat-transform's documented behaviour), so the PLY and all three SPZ files share one frame and one transform. Note: the SPZ specification's default is RUB; a loader that converts SPZ from RUB would need an extra 180° turn about X. Load the files raw.
- **Inside splat-transform:** filters run in the file axes turned 180° about Z (`x → −x`, `y → −y`). The script converts `--box` for you; only matters if you call splat-transform directly.
- **Hall axes (manifest):** X right when facing the screen, Y up, Z from the screen towards the seats; origin on the floor at the screen base, on the centre line. `hall = fileToHall × [x, y, z, 1]` (row-major).

## Formats

- SPZ **v3** (gzip) is written by default: most web loaders read it. `--spz-version 4` (zstd) is smaller but needs a newer loader.
- The coarse file comes from decimation (neighbouring splats merged), which keeps surfaces closed at low counts. Merged splats can exceed opacity 1; SPZ stores 0–1, so they are clamped.
