#!/usr/bin/env node
// Generates the synthetic sample hall (Real Hall View test fixture, RH-02) from the demo IMAX screen's layout:
// coarse.spz (preview), detail.spz and full.spz, coarse.splat (fallback when the browser cannot gunzip SPZ) and
// manifest.json, written to platform/app/public/halls/<screen-id>/ where the app serves them.
// Stills (still-<row>.webp) are rendered from the viewer by render-stills.mjs and listed in the manifest if present.
//
//   cd platform && node seatview/test-fixtures/make-synthetic-hall.ts
//
// Budget: everything in the folder ≤ 1.5 MB (checked here).
import { mkdirSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { illustrativeLayout } from '@tbz/shared';
import { encodeSplat, encodeSpz } from '../src/realhall/formats.ts';
import { syntheticHall, syntheticManifest } from '../src/realhall/synthetic.ts';
import { referenceSeats } from '../src/geometry.ts';

export const SCREEN_ID = 'demo-tbz-imax-hyderabad-s1';
const SEATS = 486; // api/src/seed.ts: TBZ IMAX Hyderabad (demo)
const BUDGET = 1.5 * 1024 * 1024;

const out = fileURLToPath(new URL(`../../app/public/halls/${SCREEN_ID}/`, import.meta.url));
mkdirSync(out, { recursive: true });
const layout = illustrativeLayout(`${SCREEN_ID}-v1`, SEATS);

const full = syntheticHall(layout, { spacing: 0.13, seed: 11 });
const detail = syntheticHall(layout, { spacing: 0.19, seed: 7 });
const coarse = syntheticHall(layout, { spacing: 0.34, grow: 1.15, seed: 5 });
const fullSpz = gzipSync(encodeSpz(full), { level: 9 });
const detailSpz = gzipSync(encodeSpz(detail), { level: 9 });
const coarseSpz = gzipSync(encodeSpz(coarse), { level: 9 });
const coarseSplat = encodeSplat(coarse);
writeFileSync(join(out, 'full.spz'), fullSpz);
writeFileSync(join(out, 'detail.spz'), detailSpz);
writeFileSync(join(out, 'coarse.spz'), coarseSpz);
const withSplat = coarseSplat.byteLength < 400_000;
if (withSplat) writeFileSync(join(out, 'coarse.splat'), coarseSplat);

const refs = referenceSeats(layout);
const stills = (['front', 'middle', 'back'] as const).flatMap((k) => {
  const seat = refs[k];
  if (!seat) return [];
  const row = seat.replace(/\d+$/, '');
  const file = `still-${row}.webp`;
  return existsSync(join(out, file)) ? [{ row, seat, url: file, bytes: statSync(join(out, file)).size }] : [];
});
const manifest = syntheticManifest(layout, SCREEN_ID, {
  coarse: { bytes: coarseSpz.byteLength, count: coarse.count },
  detail: { bytes: detailSpz.byteLength, count: detail.count },
  full: { bytes: fullSpz.byteLength, count: full.count },
  stills,
  ...(withSplat ? { coarseSplat: { bytes: coarseSplat.byteLength } } : {}),
});
writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);

const total = readdirSync(out).reduce((s, f) => s + statSync(join(out, f)).size, 0);
console.log(`Detail ${detail.count} splats ${detailSpz.byteLength} B`);
console.log(`Synthetic hall ${SCREEN_ID}: full ${full.count} splats ${fullSpz.byteLength} B, coarse ${coarse.count} splats ${coarseSpz.byteLength} B` +
  `${withSplat ? `, coarse.splat ${coarseSplat.byteLength} B` : ''}, stills ${stills.length}; folder ${total} B (budget ${BUDGET}) → ${out}`);
if (total > BUDGET) { console.error('Fixture is over the 1.5 MB budget'); process.exit(1); }
