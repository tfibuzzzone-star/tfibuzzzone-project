#!/usr/bin/env node
// Reads a .spz Gaussian Splat file with no dependencies, prints its facts as JSON and checks size budgets.
//
// Usage:
//   node platform/scripts/splat/spz-inspect.mjs <file.spz> [--max-bytes N] [--max-points N] [--max-sh N]
//                                                [--manifest halls/<id>/manifest.json]
//
// --manifest applies the manifest's `transform.fileToHall` matrix and also reports the splat bounds in hall
// metres, so you can check the alignment (floor near Y = 0, screen wall near Z = 0).
// Exit code 1 when a budget is exceeded or the file cannot be read.
//
// Format reference: https://github.com/nianticlabs/spz (README, "File format").
// Versions 1-3 are one gzip stream; version 4 ("NGSP" magic, zstd streams) needs Node with zlib zstd support.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import zlib from 'node:zlib';

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!file) {
  console.error('Usage: spz-inspect.mjs <file.spz> [--max-bytes N] [--max-points N] [--max-sh N] [--manifest path]');
  process.exit(1);
}
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const raw = readFileSync(file);
const sha256 = createHash('sha256').update(raw).digest('hex');
const MAGIC = 0x5053474e; // "NGSP"

function decodeLegacy(buf) {
  const h = {
    magic: buf.readUInt32LE(0),
    version: buf.readUInt32LE(4),
    numPoints: buf.readUInt32LE(8),
    shDegree: buf.readUInt8(12),
    fractionalBits: buf.readUInt8(13),
    flags: buf.readUInt8(14),
  };
  if (h.magic !== MAGIC) throw new Error('Not an SPZ file (bad magic after gunzip).');
  const n = h.numPoints;
  const rotBytes = h.version >= 3 ? 4 : 3;
  const shCoeffs = [0, 3, 8, 15, 24][h.shDegree] * 3;
  let o = 16;
  const take = (len) => {
    const s = buf.subarray(o, o + len);
    o += len;
    if (s.length !== len) throw new Error('File is truncated.');
    return s;
  };
  return {
    header: h,
    positions: take(n * 9),
    alphas: take(n),
    colors: take(n * 3),
    scales: take(n * 3),
    rotations: take(n * rotBytes),
    sh: take(n * shCoeffs),
    trailingBytes: buf.length - o,
  };
}

function decodeV4(buf) {
  if (typeof zlib.zstdDecompressSync !== 'function') {
    throw new Error('SPZ version 4 uses zstd; this Node version has no zlib.zstdDecompressSync. Use Node >= 22.15.');
  }
  const h = {
    magic: buf.readUInt32LE(0),
    version: buf.readUInt32LE(4),
    numPoints: buf.readUInt32LE(8),
    shDegree: buf.readUInt8(12),
    fractionalBits: buf.readUInt8(13),
    flags: buf.readUInt8(14),
  };
  const numStreams = buf.readUInt8(15);
  let toc = buf.readUInt32LE(16);
  let o = toc + numStreams * 16;
  const streams = [];
  for (let i = 0; i < numStreams; i++) {
    const compressed = Number(buf.readBigUInt64LE(toc + i * 16));
    streams.push(zlib.zstdDecompressSync(buf.subarray(o, o + compressed)));
    o += compressed;
  }
  const [positions, alphas, colors, scales, rotations, sh = Buffer.alloc(0)] = streams;
  return { header: h, positions, alphas, colors, scales, rotations, sh, trailingBytes: 0 };
}

let d;
if (raw[0] === 0x1f && raw[1] === 0x8b) d = decodeLegacy(zlib.gunzipSync(raw));
else if (raw.readUInt32LE(0) === MAGIC) d = decodeV4(raw);
else {
  console.error(`${file}: not a gzip or NGSP file.`);
  process.exit(1);
}

const { header, positions } = d;
const n = header.numPoints;
const scale = 1 / (1 << header.fractionalBits);
const xyz = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
for (let i = 0; i < n; i++) {
  for (let a = 0; a < 3; a++) {
    const b = (i * 3 + a) * 3;
    let v = positions[b] | (positions[b + 1] << 8) | (positions[b + 2] << 16);
    if (v & 0x800000) v |= ~0xffffff; // sign-extend 24-bit
    xyz[a][i] = v * scale;
  }
}

function bounds(arrays) {
  const out = { min: [], max: [], p1: [], p99: [] };
  for (const arr of arrays) {
    const sorted = Float32Array.from(arr).sort();
    const at = (q) => round(sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))]);
    out.min.push(at(0));
    out.max.push(at(1));
    out.p1.push(at(0.01));
    out.p99.push(at(0.99));
  }
  return out;
}
const round = (v) => Math.round(v * 1000) / 1000;

let alphaSum = 0;
for (let i = 0; i < n; i++) alphaSum += d.alphas[i] / 255;

const report = {
  file,
  bytes: raw.length,
  sha256,
  version: header.version,
  numPoints: n,
  shDegree: header.shDegree,
  fractionalBits: header.fractionalBits,
  antialiased: Boolean(header.flags & 1),
  meanAlpha: round(alphaSum / Math.max(1, n)),
  boundsFile: bounds(xyz),
};

const manifestPath = opt('manifest');
if (manifestPath) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const m = manifest.transform?.fileToHall?.rowMajor;
  if (!Array.isArray(m) || m.length !== 16) throw new Error('manifest.transform.fileToHall.rowMajor must be 16 numbers.');
  const hall = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    const x = xyz[0][i], y = xyz[1][i], z = xyz[2][i];
    for (let r = 0; r < 3; r++) hall[r][i] = m[r * 4] * x + m[r * 4 + 1] * y + m[r * 4 + 2] * z + m[r * 4 + 3];
  }
  report.boundsHall = bounds(hall);
}

const failures = [];
const maxBytes = opt('max-bytes');
const maxPoints = opt('max-points');
const maxSh = opt('max-sh');
if (maxBytes && raw.length > Number(maxBytes)) failures.push(`size ${raw.length} B > budget ${maxBytes} B`);
if (maxPoints && n > Number(maxPoints)) failures.push(`${n} splats > budget ${maxPoints}`);
if (maxSh && header.shDegree > Number(maxSh)) failures.push(`SH degree ${header.shDegree} > ${maxSh}`);
if (d.trailingBytes) failures.push(`${d.trailingBytes} unexpected trailing bytes`);
report.budget = failures.length ? { ok: false, failures } : { ok: true };

console.log(JSON.stringify(report, null, 2));
process.exit(failures.length ? 1 : 0);
