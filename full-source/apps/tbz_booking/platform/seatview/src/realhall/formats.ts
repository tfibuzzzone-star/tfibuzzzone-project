// Gaussian Splat file formats and GPU packing (platform/docs/REAL-HALL-VIEW.md section 2).
//
// decodeSpz, decodeSplat, prepareSplats and sortByDistance are SELF-CONTAINED: they use nothing from the module
// scope (no imports, no helpers, no spread, classes or for…of), because the Web Worker is built from their source
// text (worker.ts). Keep it that way when editing them. Node unit tests call the same functions directly.
//
// .spz (Niantic, open format; versions 2 and 3): gzip of a 16-byte header + positions (24-bit fixed point),
//   alphas, colours (SH degree 0), log scales and rotations; higher spherical-harmonic bands are ignored.
// .splat (antimatter15): 32 bytes per splat: position f32×3, scale f32×3, RGBA u8×4, rotation u8×4 (w, x, y, z).

export interface SplatData {
  count: number;
  /** x, y, z per splat (capture coordinates). */
  positions: Float32Array;
  /** Linear scales (standard deviations, metres in capture units) per axis. */
  scales: Float32Array;
  /** Unit quaternions x, y, z, w. */
  rotations: Float32Array;
  /** sRGB colour and opacity, 0–255. */
  colors: Uint8Array;
}

export const SPZ_MAGIC = 0x5053474e; // "NGSP"
const SH_C0 = 0.28209479177387814;
const SPZ_COLOR_SCALE = 0.15;

/** Decodes the (already gunzipped) bytes of an .spz file. */
export function decodeSpz(bytes: Uint8Array): SplatData {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 16 || dv.getUint32(0, true) !== 0x5053474e) throw new Error('Not an SPZ file');
  const version = dv.getUint32(4, true);
  if (version !== 2 && version !== 3) throw new Error('Unsupported SPZ version ' + version);
  const n = dv.getUint32(8, true);
  const shDegree = bytes[12];
  const frac = bytes[13];
  const shDim = shDegree === 0 ? 0 : shDegree === 1 ? 3 : shDegree === 2 ? 8 : 15;
  const rotBytes = version === 3 ? 4 : 3;
  const need = 16 + n * (9 + 1 + 3 + 3 + rotBytes + shDim * 3);
  if (bytes.byteLength < need) throw new Error('SPZ file is truncated');
  const positions = new Float32Array(n * 3);
  const scales = new Float32Array(n * 3);
  const rotations = new Float32Array(n * 4);
  const colors = new Uint8Array(n * 4);
  const scale = 1 / (1 << frac);
  let o = 16;
  for (let i = 0; i < n * 3; i++) {
    let v = bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16);
    if (v & 0x800000) v |= ~0xffffff;
    positions[i] = v * scale;
    o += 3;
  }
  for (let i = 0; i < n; i++) colors[i * 4 + 3] = bytes[o + i];
  o += n;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) {
      const dc = (bytes[o + i * 3 + c] / 255 - 0.5) / 0.15;
      const v = (0.5 + 0.28209479177387814 * dc) * 255;
      colors[i * 4 + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
    }
  }
  o += n * 3;
  for (let i = 0; i < n * 3; i++) scales[i] = Math.exp(bytes[o + i] / 16 - 10);
  o += n * 3;
  if (version === 2) {
    for (let i = 0; i < n; i++) {
      const x = bytes[o + i * 3] / 127.5 - 1;
      const y = bytes[o + i * 3 + 1] / 127.5 - 1;
      const z = bytes[o + i * 3 + 2] / 127.5 - 1;
      rotations[i * 4] = x; rotations[i * 4 + 1] = y; rotations[i * 4 + 2] = z;
      rotations[i * 4 + 3] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
    }
  } else {
    const mask = (1 << 9) - 1;
    for (let i = 0; i < n; i++) {
      let comp = (bytes[o + i * 4] | (bytes[o + i * 4 + 1] << 8) | (bytes[o + i * 4 + 2] << 16) | (bytes[o + i * 4 + 3] << 24)) >>> 0;
      const largest = comp >>> 30;
      let sum = 0;
      for (let k = 3; k >= 0; k--) {
        if (k === largest) continue;
        const mag = comp & mask;
        const neg = (comp >>> 9) & 1;
        comp = comp >>> 10;
        let v = Math.SQRT1_2 * (mag / mask);
        if (neg) v = -v;
        rotations[i * 4 + k] = v;
        sum += v * v;
      }
      rotations[i * 4 + largest] = Math.sqrt(Math.max(0, 1 - sum));
    }
  }
  return { count: n, positions, scales, rotations, colors };
}

/** Decodes an antimatter15 .splat file. */
export function decodeSplat(bytes: Uint8Array): SplatData {
  if (bytes.byteLength % 32 !== 0) throw new Error('A .splat file is a multiple of 32 bytes');
  const n = bytes.byteLength / 32;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const positions = new Float32Array(n * 3);
  const scales = new Float32Array(n * 3);
  const rotations = new Float32Array(n * 4);
  const colors = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * 32;
    for (let k = 0; k < 3; k++) {
      positions[i * 3 + k] = dv.getFloat32(o + k * 4, true);
      scales[i * 3 + k] = dv.getFloat32(o + 12 + k * 4, true);
    }
    for (let k = 0; k < 4; k++) colors[i * 4 + k] = bytes[o + 24 + k];
    const w = (bytes[o + 28] - 128) / 128;
    const x = (bytes[o + 29] - 128) / 128;
    const y = (bytes[o + 30] - 128) / 128;
    const z = (bytes[o + 31] - 128) / 128;
    const l = Math.hypot(x, y, z, w) || 1;
    rotations[i * 4] = x / l; rotations[i * 4 + 1] = y / l; rotations[i * 4 + 2] = z / l; rotations[i * 4 + 3] = w / l;
  }
  return { count: n, positions, scales, rotations, colors };
}

/** Encodes splats as uncompressed SPZ bytes (gzip them to get the file). Version 3 rotations by default. */
export function encodeSpz(d: SplatData, opts: { version?: 2 | 3; fractionalBits?: number } = {}): Uint8Array {
  const version = opts.version ?? 3;
  const frac = opts.fractionalBits ?? 12;
  const n = d.count;
  const rotBytes = version === 3 ? 4 : 3;
  const out = new Uint8Array(16 + n * (9 + 1 + 3 + 3 + rotBytes));
  const dv = new DataView(out.buffer);
  dv.setUint32(0, SPZ_MAGIC, true);
  dv.setUint32(4, version, true);
  dv.setUint32(8, n, true);
  out[12] = 0; out[13] = frac; out[14] = 0; out[15] = 0;
  let o = 16;
  const limit = (1 << 23) - 1;
  for (let i = 0; i < n * 3; i++) {
    const v = Math.max(-limit, Math.min(limit, Math.round(d.positions[i] * (1 << frac))));
    out[o] = v & 0xff; out[o + 1] = (v >> 8) & 0xff; out[o + 2] = (v >> 16) & 0xff;
    o += 3;
  }
  for (let i = 0; i < n; i++) out[o + i] = d.colors[i * 4 + 3];
  o += n;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    const dc = (d.colors[i * 4 + c] / 255 - 0.5) / SH_C0;
    out[o + i * 3 + c] = Math.max(0, Math.min(255, Math.round((dc * SPZ_COLOR_SCALE + 0.5) * 255)));
  }
  o += n * 3;
  for (let i = 0; i < n * 3; i++) out[o + i] = Math.max(0, Math.min(255, Math.round((Math.log(Math.max(1e-6, d.scales[i])) + 10) * 16)));
  o += n * 3;
  for (let i = 0; i < n; i++) {
    let q = [d.rotations[i * 4], d.rotations[i * 4 + 1], d.rotations[i * 4 + 2], d.rotations[i * 4 + 3]];
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    q = q.map((v) => v / l);
    if (version === 2) {
      if (q[3] < 0) q = q.map((v) => -v);
      for (let k = 0; k < 3; k++) out[o + i * 3 + k] = Math.max(0, Math.min(255, Math.round((q[k] + 1) * 127.5)));
    } else {
      let largest = 0;
      for (let k = 1; k < 4; k++) if (Math.abs(q[k]) > Math.abs(q[largest])) largest = k;
      if (q[largest] < 0) q = q.map((v) => -v);
      const mask = (1 << 9) - 1;
      let comp = largest;
      for (let k = 0; k < 4; k++) {
        if (k === largest) continue;
        const neg = q[k] < 0 ? 1 : 0;
        const mag = Math.min(mask, Math.round(mask * (Math.abs(q[k]) / Math.SQRT1_2)));
        comp = (comp * 1024) + ((neg << 9) | mag); // shift left by 10 without 32-bit sign trouble
      }
      // comp now holds largest (2 bits) followed by three 10-bit fields, first written = highest.
      const u = comp >>> 0;
      out[o + i * 4] = u & 0xff; out[o + i * 4 + 1] = (u >>> 8) & 0xff; out[o + i * 4 + 2] = (u >>> 16) & 0xff; out[o + i * 4 + 3] = (u >>> 24) & 0xff;
    }
  }
  return out;
}

/** Encodes splats as an antimatter15 .splat file. */
export function encodeSplat(d: SplatData): Uint8Array {
  const out = new Uint8Array(d.count * 32);
  const dv = new DataView(out.buffer);
  for (let i = 0; i < d.count; i++) {
    const o = i * 32;
    for (let k = 0; k < 3; k++) {
      dv.setFloat32(o + k * 4, d.positions[i * 3 + k], true);
      dv.setFloat32(o + 12 + k * 4, d.scales[i * 3 + k], true);
    }
    for (let k = 0; k < 4; k++) out[o + 24 + k] = d.colors[i * 4 + k];
    const q = [d.rotations[i * 4 + 3], d.rotations[i * 4], d.rotations[i * 4 + 1], d.rotations[i * 4 + 2]];
    for (let k = 0; k < 4; k++) out[o + 28 + k] = Math.max(0, Math.min(255, Math.round(q[k] * 128 + 128)));
  }
  return out;
}

export interface PrepareOptions {
  /** Column-major capture → hall matrix (manifest.transform). */
  transform: number[];
  /** Captured screen to remove: centre, unit right/up/normal, width, height, margin (hall metres). */
  mask?: { centre: number[]; right: number[]; up: number[]; normal: number[]; width: number; height: number; margin: number } | null;
  /** Splats fainter than this opacity (0–255) are dropped. */
  minAlpha?: number;
}

export interface PreparedSplats {
  count: number;
  /** Hall-space centres x, y, z (for sorting). */
  centers: Float32Array;
  /** GPU data: 8 uint32 per splat = 2 RGBA32UI texels (see the vertex shader in splats.ts). */
  packed: Uint32Array;
  /** How many splats the screen mask removed. */
  masked: number;
}

/**
 * Applies the manifest transform, removes the captured screen, and packs every splat for the GPU:
 *   texel 0: centre x, y, z (float bits), colour RGBA8
 *   texel 1: 3D covariance × 64 as three half2 (xx,xy | xz,yy | yz,zz), and the surface normal (shortest axis)
 *            times flatness as 3 × 10-bit signed (for the screen-light facing term).
 */
export function prepareSplats(d: SplatData, opts: PrepareOptions): PreparedSplats {
  const m = opts.transform;
  const s = Math.hypot(m[0], m[1], m[2]) || 1;
  // Rotation part of the matrix (column-major), without scale.
  const r00 = m[0] / s, r10 = m[1] / s, r20 = m[2] / s;
  const r01 = m[4] / s, r11 = m[5] / s, r21 = m[6] / s;
  const r02 = m[8] / s, r12 = m[9] / s, r22 = m[10] / s;
  const mask = opts.mask || null;
  const minAlpha = opts.minAlpha === undefined ? 4 : opts.minAlpha;
  const centers = new Float32Array(d.count * 3);
  const packed = new Uint32Array(d.count * 8);
  const f32 = new Float32Array(1);
  const u32 = new Uint32Array(f32.buffer);
  const half = function (v: number): number {
    f32[0] = v;
    const x = u32[0];
    const sign = (x >>> 16) & 0x8000;
    let e = ((x >>> 23) & 0xff) - 127 + 15;
    let mant = x & 0x7fffff;
    if (e >= 31) return sign | 0x7bff;
    if (e <= 0) {
      if (e < -10) return sign;
      mant = (mant | 0x800000) >>> (1 - e);
      return sign | ((mant + 0x1000) >>> 13);
    }
    const h = sign | (e << 10) | ((mant + 0x1000) >>> 13);
    return h;
  };
  const snorm10 = function (v: number): number {
    const c = Math.max(-1, Math.min(1, v));
    return Math.round(c * 511) & 0x3ff;
  };
  let n = 0;
  let masked = 0;
  for (let i = 0; i < d.count; i++) {
    const a = d.colors[i * 4 + 3];
    if (a < minAlpha) continue;
    const px = d.positions[i * 3], py = d.positions[i * 3 + 1], pz = d.positions[i * 3 + 2];
    const x = m[0] * px + m[4] * py + m[8] * pz + m[12];
    const y = m[1] * px + m[5] * py + m[9] * pz + m[13];
    const z = m[2] * px + m[6] * py + m[10] * pz + m[14];
    if (mask) {
      const dx = x - mask.centre[0], dy = y - mask.centre[1], dz = z - mask.centre[2];
      const dn = dx * mask.normal[0] + dy * mask.normal[1] + dz * mask.normal[2];
      const dr = dx * mask.right[0] + dy * mask.right[1] + dz * mask.right[2];
      const du = dx * mask.up[0] + dy * mask.up[1] + dz * mask.up[2];
      if (Math.abs(dn) <= mask.margin && Math.abs(dr) <= mask.width / 2 + mask.margin && Math.abs(du) <= mask.height / 2 + mask.margin) { masked++; continue; }
    }
    // Splat rotation (x, y, z, w) as a matrix, then world rotation = R_m × R_q.
    const qx = d.rotations[i * 4], qy = d.rotations[i * 4 + 1], qz = d.rotations[i * 4 + 2], qw = d.rotations[i * 4 + 3];
    const q00 = 1 - 2 * (qy * qy + qz * qz), q01 = 2 * (qx * qy - qw * qz), q02 = 2 * (qx * qz + qw * qy);
    const q10 = 2 * (qx * qy + qw * qz), q11 = 1 - 2 * (qx * qx + qz * qz), q12 = 2 * (qy * qz - qw * qx);
    const q20 = 2 * (qx * qz - qw * qy), q21 = 2 * (qy * qz + qw * qx), q22 = 1 - 2 * (qx * qx + qy * qy);
    const w00 = r00 * q00 + r01 * q10 + r02 * q20, w01 = r00 * q01 + r01 * q11 + r02 * q21, w02 = r00 * q02 + r01 * q12 + r02 * q22;
    const w10 = r10 * q00 + r11 * q10 + r12 * q20, w11 = r10 * q01 + r11 * q11 + r12 * q21, w12 = r10 * q02 + r11 * q12 + r12 * q22;
    const w20 = r20 * q00 + r21 * q10 + r22 * q20, w21 = r20 * q01 + r21 * q11 + r22 * q21, w22 = r20 * q02 + r21 * q12 + r22 * q22;
    const sx = d.scales[i * 3] * s, sy = d.scales[i * 3 + 1] * s, sz = d.scales[i * 3 + 2] * s;
    // M = W × S; Σ = M Mᵀ.
    const m00 = w00 * sx, m01 = w01 * sy, m02 = w02 * sz;
    const m10 = w10 * sx, m11 = w11 * sy, m12 = w12 * sz;
    const m20 = w20 * sx, m21 = w21 * sy, m22 = w22 * sz;
    const c00 = m00 * m00 + m01 * m01 + m02 * m02;
    const c01 = m00 * m10 + m01 * m11 + m02 * m12;
    const c02 = m00 * m20 + m01 * m21 + m02 * m22;
    const c11 = m10 * m10 + m11 * m11 + m12 * m12;
    const c12 = m10 * m20 + m11 * m21 + m12 * m22;
    const c22 = m20 * m20 + m21 * m21 + m22 * m22;
    // Normal = axis of the smallest scale; flatness = how much smaller it is than the middle one.
    let nx = w00, ny = w10, nz = w20, smin = sx, smid = Math.min(sy, sz);
    if (sy <= sx && sy <= sz) { nx = w01; ny = w11; nz = w21; smin = sy; smid = Math.min(sx, sz); }
    else if (sz <= sx && sz <= sy) { nx = w02; ny = w12; nz = w22; smin = sz; smid = Math.min(sx, sy); }
    const flat = smid > 0 ? Math.max(0, Math.min(1, 1 - smin / smid)) : 0;
    centers[n * 3] = x; centers[n * 3 + 1] = y; centers[n * 3 + 2] = z;
    const o = n * 8;
    f32[0] = x; packed[o] = u32[0];
    f32[0] = y; packed[o + 1] = u32[0];
    f32[0] = z; packed[o + 2] = u32[0];
    packed[o + 3] = (d.colors[i * 4] | (d.colors[i * 4 + 1] << 8) | (d.colors[i * 4 + 2] << 16) | (a << 24)) >>> 0;
    packed[o + 4] = (half(c00 * 64) | (half(c01 * 64) << 16)) >>> 0;
    packed[o + 5] = (half(c02 * 64) | (half(c11 * 64) << 16)) >>> 0;
    packed[o + 6] = (half(c12 * 64) | (half(c22 * 64) << 16)) >>> 0;
    packed[o + 7] = (snorm10(nx * flat) | (snorm10(ny * flat) << 10) | (snorm10(nz * flat) << 20)) >>> 0;
    n++;
  }
  return { count: n, centers: centers.subarray(0, n * 3), packed: packed.subarray(0, n * 8), masked };
}

/** Stable back-to-front float radix sort. Without a view direction, retain radial ordering for fixture tools. */
export function sortByDistance(centers: Float32Array, count: number, eye: number[], direction?: number[]): Float32Array {
  const depths = new Float32Array(count);
  const keys = new Uint32Array(depths.buffer);
  let order = new Uint32Array(count);
  let scratch = new Uint32Array(count);
  const buckets = new Uint32Array(256);
  for (let i = 0; i < count; i++) {
    const dx = centers[i * 3] - eye[0], dy = centers[i * 3 + 1] - eye[1], dz = centers[i * 3 + 2] - eye[2];
    depths[i] = direction ? dx * direction[0] + dy * direction[1] + dz * direction[2] : dx * dx + dy * dy + dz * dz;
    // Transform IEEE 754 bits into unsigned keys with descending numerical order.
    const bits = keys[i];
    keys[i] = bits ^ (bits >>> 31 ? 0 : 0x7fffffff);
    order[i] = i;
  }
  for (let shift = 0; shift < 32; shift += 8) {
    buckets.fill(0);
    for (let i = 0; i < count; i++) buckets[(keys[i] >>> shift) & 255]++;
    let from = 0;
    for (let b = 0; b < buckets.length; b++) {
      const next = from + buckets[b];
      buckets[b] = from;
      from = next;
    }
    for (let i = 0; i < count; i++) {
      const index = order[i];
      scratch[buckets[(keys[index] >>> shift) & 255]++] = index;
    }
    const swap = order;
    order = scratch;
    scratch = swap;
  }
  return new Float32Array(order);
}
