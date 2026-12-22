// Dark-room relighting maths (platform/docs/REAL-HALL-VIEW.md section 3). The GPU shader in splats.ts implements
// the same formulas; these reference versions are unit tested and used by tests to check the shader's direction.
import type { Layout } from '@tbz/shared';
import type { ScreenQuad, Vec3Tuple } from './manifest.ts';
import { realRowFloor, rowBackDepth } from './ergonomics.ts';
import type { HallManifest } from './manifest.ts';

/** House-light factor during a show (section 3: 0.08) and with the lights up. */
export const HOUSE_DARK = 0.08;
export const HOUSE_UP = 1;
/** Screen light updates at this rate even when frames render faster. */
export const LIGHT_FPS = 24;
/** Height of a backrest's top above the row floor, metres. */
export const SEAT_BACK_TOP = 1.0;

export type Tier = 'high' | 'low';
export interface TierConfig {
  tier: Tier;
  grid: { cols: number; rows: number };
  occlusion: boolean;
  bloom: boolean;
  maxPixelRatio: number;
  /** Use the coarse preview only (skip the full-detail download). */
  coarseOnly: boolean;
}

export const TIERS: Record<Tier, TierConfig> = {
  high: { tier: 'high', grid: { cols: 8, rows: 4 }, occlusion: true, bloom: true, maxPixelRatio: 1.5, coarseOnly: false },
  low: { tier: 'low', grid: { cols: 4, rows: 2 }, occlusion: false, bloom: false, maxPixelRatio: 1, coarseOnly: false },
};

/**
 * Device tier from what the browser reports. Low-end = at most 4 CPU cores or at most 3 GB of memory on a phone,
 * or a WebGL renderer that is software (SwiftShader) or a known weak mobile GPU.
 */
export function detectTier(info: { cores?: number; memoryGb?: number; small: boolean; renderer?: string }): Tier {
  const r = (info.renderer ?? '').toLowerCase();
  if (/mali-4|adreno \(tm\) [34]\d\d|powervr sgx|swiftshader|llvmpipe/.test(r)) return 'low';
  if (info.small && ((info.cores ?? 8) <= 4 || (info.memoryGb ?? 8) <= 3)) return 'low';
  return 'high';
}

/** Average colour (0–1) of each cell of a cols × rows grid over an RGBA image; row 0 = top of the picture. */
export function gridColours(rgba: ArrayLike<number>, width: number, height: number, cols: number, rows: number): Float32Array {
  const out = new Float32Array(cols * rows * 3);
  const n = new Float32Array(cols * rows);
  for (let y = 0; y < height; y++) {
    const gy = Math.min(rows - 1, Math.floor((y / height) * rows));
    for (let x = 0; x < width; x++) {
      const gx = Math.min(cols - 1, Math.floor((x / width) * cols));
      const c = gy * cols + gx;
      const o = (y * width + x) * 4;
      out[c * 3] += rgba[o]; out[c * 3 + 1] += rgba[o + 1]; out[c * 3 + 2] += rgba[o + 2];
      n[c]++;
    }
  }
  for (let c = 0; c < cols * rows; c++) for (let k = 0; k < 3; k++) out[c * 3 + k] = n[c] ? out[c * 3 + k] / (255 * n[c]) : 0;
  return out;
}

/** Centre of each grid cell on the measured screen (row 0 = top), hall metres; and each cell's area (m²). */
export function lightPositions(q: ScreenQuad, cols: number, rows: number): { positions: Vec3Tuple[]; area: number } {
  const positions: Vec3Tuple[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const u = ((c + 0.5) / cols - 0.5) * q.width;
    const v = (0.5 - (r + 0.5) / rows) * q.height;
    positions.push([0, 1, 2].map((k) => q.centre[k] + q.right[k] * u + q.up[k] * v) as Vec3Tuple);
  }
  return { positions, area: (q.width * q.height) / (cols * rows) };
}

/** Seat-back barriers of every row: depth (z) and top height (y), for the occlusion term. */
export function rowBarriers(layout: Layout, manifest?: Pick<HallManifest, 'rows'> | null): { z: number; top: number }[] {
  // The backrest of each row: at the seat-back depth, about 1.0 m above the row floor.
  return layout.rows.map((row) => ({ z: rowBackDepth(row, manifest), top: realRowFloor(row, manifest) + SEAT_BACK_TOP }));
}

/**
 * Share of a light's path that gets through the seat backs between it and a point, in the side view (y, z).
 * Each barrier the straight line passes below the top of costs 85 % of the light, softened over 6 cm.
 */
export function transmittance(light: Vec3Tuple, p: Vec3Tuple, barriers: readonly { z: number; top: number }[]): number {
  let t = 1;
  const dz = p[2] - light[2];
  if (dz <= 0.2) return 1;
  for (const b of barriers) {
    if (b.z <= light[2] + 0.05 || b.z >= p[2] - 0.15) continue;
    const y = light[1] + ((p[1] - light[1]) * (b.z - light[2])) / dz;
    const below = Math.min(1, Math.max(0, (b.top - y) / 0.06 + 0.5));
    t *= 1 - 0.85 * below;
  }
  return t;
}

/**
 * Screen light (linear RGB, before the albedo) received at a point with an optional normal (length = flatness):
 * Σ colour × area × cos(emitter) × facing / (π d²) × transmittance. Inverse-square falloff per light. The facing term
 * lights one face of a flat splat: the one whose normal (times `side`) points back at the light.
 */
export function receivedLight(
  p: Vec3Tuple, normal: Vec3Tuple | null, q: ScreenQuad, lights: Vec3Tuple[], colours: ArrayLike<number>, area: number,
  barriers: readonly { z: number; top: number }[] | null,
  /** Which face of a flat splat: +1 the side the normal points to, −1 the other side (the shader stores both). */
  side: 1 | -1 = 1,
): Vec3Tuple {
  const out: Vec3Tuple = [0, 0, 0];
  const len = normal ? Math.hypot(normal[0], normal[1], normal[2]) : 0;
  const flat = Math.min(1, len * 1.0); // splats.ts FLAT_GAIN
  for (let i = 0; i < lights.length; i++) {
    const L = lights[i];
    const d: Vec3Tuple = [p[0] - L[0], p[1] - L[1], p[2] - L[2]];
    const d2 = Math.max(0.25, d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
    const dl = Math.sqrt(d2);
    const dir: Vec3Tuple = [d[0] / dl, d[1] / dl, d[2] / dl];
    const emit = Math.max(0, dir[0] * q.normal[0] + dir[1] * q.normal[1] + dir[2] * q.normal[2]);
    let facing = 1;
    if (normal && len > 0) facing = (1 - flat) + flat * Math.max(0, (-side * (normal[0] * dir[0] + normal[1] * dir[1] + normal[2] * dir[2])) / len);
    const t = barriers ? transmittance(L, p, barriers) : 1;
    const w = (area * emit * facing * t) / (Math.PI * d2);
    out[0] += colours[i * 3] * w; out[1] += colours[i * 3 + 1] * w; out[2] += colours[i * 3 + 2] * w;
  }
  return out;
}
