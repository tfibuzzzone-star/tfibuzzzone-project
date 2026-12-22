#!/usr/bin/env node
// Turns a trained Gaussian Splat (PLY, SPZ, SOG, SPLAT ...) into three zero-order SPZ tiers for Real Hall View:
//   <name>-full.spz   full detail, <= 6 MB, about 350k splats
//   <name>-coarse.spz coarse preview, <= 400 KB, about 25k splats
//   <name>-detail.spz detail, <= 2 MB, about 120k splats
// Plan: platform/docs/REAL-HALL-VIEW.md, section 2. Usage notes: platform/scripts/splat/README.md.
//
// Usage:
//   node platform/scripts/splat/prepare-hall-splat.mjs --in <capture.ply> --out <dir> --name <hall-id>
//        [--box x0,y0,z0,x1,y1,z1] [--full 350000] [--detail 120000] [--coarse 25000] [--manifest <calibration.json>] [--spz-version 3]
//
// --box is the crop box in the INPUT FILE's own axes (what a PLY viewer shows; PLY convention X right,
// Y down, Z forward). splat-transform filters in its internal axes, which are the file axes turned 180°
// about Z (x -> -x, y -> -y); this script converts the box for you.
// Output SPZ files keep the input file's axes (splat-transform writes SPZ with no axis conversion), so the
// hall manifest's transform.fileToHall works the same for the PLY and for both SPZ files.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, openSync, readSync, closeSync, rmSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { decodeSpz, encodeSpz } from '../../seatview/src/realhall/formats.ts';
import { parseManifest, screenQuad } from '../../seatview/src/realhall/manifest.ts';
import { pruneSeatFrusta } from './prune-seat-frusta.ts';

const SPLAT_TRANSFORM = '@playcanvas/splat-transform@3.13.1'; // MIT, https://github.com/playcanvas/splat-transform
const tiers = [
  { label: 'coarse', count: 25_000, bytes: 400_000 },
  { label: 'detail', count: 120_000, bytes: 2_000_000 },
  { label: 'full', count: 350_000, bytes: 6_000_000 },
];

const args = process.argv.slice(2);
// Accepts "--name value" and "--name=value" (use the second form for values that start with "-").
const opt = (name, fallback) => {
  const eq = args.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const input = opt('in');
const outDir = opt('out');
const name = opt('name');
if (!input || !outDir || !name) {
  console.error('Usage: prepare-hall-splat.mjs --in <file> --out <dir> --name <hall-id> [--box x0,y0,z0,x1,y1,z1]'
    + ' [--full 350000] [--detail 120000] [--coarse 25000] [--manifest <calibration.json>] [--spz-version 3]');
  process.exit(1);
}
const calibration = opt('manifest');
const spzVersion = opt('spz-version', '3'); // v3 (gzip) is read by more web loaders than v4 (zstd)
const box = opt('box');

function st(...stArgs) {
  console.log(`> splat-transform ${stArgs.join(' ')}`);
  execFileSync('npx', ['-y', SPLAT_TRANSFORM, '--no-tty', '-w', '-g', 'cpu', ...stArgs], { stdio: 'inherit' });
}

function plyCount(path) {
  const fd = openSync(path, 'r');
  const buf = Buffer.alloc(4096);
  readSync(fd, buf, 0, 4096, 0);
  closeSync(fd);
  const m = /element vertex (\d+)/.exec(buf.toString('latin1'));
  if (!m) throw new Error(`No vertex count in ${path}`);
  return Number(m[1]);
}

mkdirSync(outDir, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'hall-splat-'));
try {
  // 1. Clean and crop: drop NaN splats, keep the auditorium box, cap spherical harmonics.
  const cropArgs = ['--filter-nan'];
  if (box) {
    const [x0, y0, z0, x1, y1, z1] = box.split(',').map(Number);
    if ([x0, y0, z0, x1, y1, z1].some((v) => !Number.isFinite(v))) throw new Error('--box needs 6 numbers');
    // File axes -> splat-transform internal axes: (x, y, z) -> (-x, -y, z).
    cropArgs.push(`--filter-box=${-x1},${-y1},${z0},${-x0},${-y0},${z1}`);
  }
  cropArgs.push('--filter-harmonics', '0');
  const cropped = join(work, 'cropped.ply');
  st(input, ...cropArgs, cropped);
  let source = cropped;
  let count = plyCount(cropped);
  if (calibration) {
    const raw = JSON.parse(readFileSync(calibration));
    const manifest = parseManifest({ ...raw, coarseUrl: './coarse.spz' });
    const eyes = [];
    for (const block of manifest.seatingBlocks ?? []) {
      const [a, b, c, d] = block.corners;
      for (let r = 0; r < block.rows.length; r++) {
        const v = block.rows.length === 1 ? 0.5 : r / (block.rows.length - 1);
        const row = block.seats[r];
        for (let i = 0; i < row.length; i++) {
          const u = row.length === 1 ? 0.5 : i / (row.length - 1);
          const sample = (k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (c[k] * (1 - u) + d[k] * u) * v;
          eyes.push([sample(0), sample(1) + (block.kind === 'recliner' ? 1.18 : 1.12), sample(2) - 0.1]);
        }
      }
    }
    if (!eyes.length) throw new Error('Frustum pruning requires calibrated seating blocks');
    const intermediate = join(work, 'aligned-input.spz');
    st(cropped, '--spz-version', '3', intermediate);
    const original = decodeSpz(gunzipSync(readFileSync(intermediate)));
    const pruned = pruneSeatFrusta(original, manifest.transform, eyes, screenQuad(manifest.screen.corners).centre);
    if (!pruned.count) throw new Error('Frustum pruning removed the entire capture. Check calibration.');
    console.log(`Seat frusta retained ${pruned.count} of ${original.count} splats`);
    source = join(work, 'visible.spz');
    writeFileSync(source, gzipSync(encodeSpz(pruned)));
    count = pruned.count;
  }

  const inspect = join(dirname(fileURLToPath(import.meta.url)), 'spz-inspect.mjs');
  for (const tier of tiers) {
    const target = Number(opt(tier.label, tier.count));
    if (!Number.isSafeInteger(target) || target <= 0 || target > tier.count) throw new Error(`Invalid --${tier.label} count`);
    const file = join(outDir, `${name}-${tier.label}.spz`);
    // For smaller captures, keep distinct LODs instead of downloading the same quality twice.
    const lodLimit = tier.label === 'detail' ? Math.max(1, Math.ceil(count * 0.6)) : count;
    let current = Math.min(lodLimit, target);
    for (;;) {
      let levelSource = source;
      if (current < count) {
        levelSource = join(work, `${tier.label}.ply`);
        st(source, levelSource, '--decimate', String(current));
      }
      st(levelSource, '--spz-version', spzVersion, file);
      const size = statSync(file).size;
      if (size <= tier.bytes) break;
      if (current === 1) throw new Error(`Unable to fit the ${tier.label} byte budget`);
      current = Math.max(1, Math.min(current - 1, Math.floor(current * tier.bytes / size * 0.95)));
    }
    execFileSync(process.execPath, [inspect, file, '--max-bytes', String(tier.bytes), '--max-points', String(target), '--max-sh', '0'], { stdio: 'inherit' });
    if (input.endsWith('.spz') && tier.label === 'full') {
      console.log(`Full SPZ reduction vs source: ${(100 * (1 - statSync(file).size / statSync(input).size)).toFixed(1)}%`);
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
