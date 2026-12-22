// Seated ergonomics for the Real Hall view (platform/docs/REAL-HALL-VIEW.md section 5). Pure maths, unit tested.
import type { Layout, Row, SeatPosition } from '@tbz/shared';
import { findSeat, HEAD_ABOVE_EYE, HEAD_HALF_WIDTH, rowFloor, screenFillAngle, type Vec3 } from '../geometry.ts';
import { SEATED_EYE_HEIGHT, screenQuad, type HallManifest } from './manifest.ts';

/** The head sits this far in front of the seat back (manifest row distance), metres. */
export const HEAD_FORWARD = 0.1;
/** Customers can lean, but not walk: at most this far from the seated eye on each axis, metres. */
export const MAX_LEAN = 0.15;
/** What a seated person can turn their head to (degrees, relative to facing straight ahead). */
export const YAW_LIMIT = 100;
export const PITCH_MIN = -35;
export const PITCH_MAX = 50;

const DEG = 180 / Math.PI;

type ManifestRows = (Pick<HallManifest, 'rows' | 'seatedEyeHeight' | 'seatingBlocks'> & Partial<Pick<HallManifest, 'screen'>>) | null | undefined;

/** Floor height of a row: the manifest's measured value when present, else the layout's stepped floor. */
export function realRowFloor(row: Row, manifest?: Pick<HallManifest, 'rows'> | null): number {
  const measured = manifest?.rows?.[row.label]?.floor;
  return typeof measured === 'number' && Number.isFinite(measured) ? measured : rowFloor(row);
}

/**
 * Depth of the seated eye from the screen plane. Two conventions meet here (plan section 5):
 *   - layout.ts `Row.distance` is already screen → eye, so a row the manifest does not measure uses it as is;
 *   - a manifest row's `distance` is screen → seat back (top of the backrest), and the head sits 0.10 m in front.
 */
export function rowEyeDepth(row: Row, manifest?: Pick<HallManifest, 'rows'> | null): number {
  const back = manifest?.rows?.[row.label]?.back;
  return typeof back === 'number' && Number.isFinite(back) ? back - HEAD_FORWARD : row.distance;
}

/** Depth of the seat back (top centre of the backrest): the manifest's value, else 0.10 m behind the layout's eye. */
export function rowBackDepth(row: Row, manifest?: Pick<HallManifest, 'rows'> | null): number {
  return rowEyeDepth(row, manifest) + HEAD_FORWARD;
}

/** Seated eye: row floor + seated eye height (1.12 m), seat centre x, eye depth (see rowEyeDepth). */
export function seatedEye(row: Row, seat: SeatPosition, manifest?: ManifestRows): Vec3 {
  const x = manifest?.rows?.[row.label]?.seats?.[seat.key];
  const block = manifest?.seatingBlocks?.find((b) => {
    const at = b.rows.indexOf(row.label);
    return at >= 0 && b.seats[at].includes(seat.key);
  });
  const eyeHeight = seat.tier === 'recliner' || block?.kind === 'recliner'
    ? 1.18 : manifest?.seatedEyeHeight ?? SEATED_EYE_HEIGHT;
  if (block) {
    const rowIndex = block.rows.indexOf(row.label);
    const keys = block.seats[rowIndex];
    const u = keys.length === 1 ? 0.5 : keys.indexOf(seat.key) / (keys.length - 1);
    const v = block.rows.length === 1 ? 0.5 : rowIndex / (block.rows.length - 1);
    const [a, b, c, d] = block.corners;
    const at = (i: number) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (c[i] * (1 - u) + d[i] * u) * v;
    return { x: at(0), y: at(1) + eyeHeight, z: at(2) - HEAD_FORWARD };
  }
  return {
    x: typeof x === 'number' ? x : seat.x,
    y: realRowFloor(row, manifest) + eyeHeight,
    z: rowEyeDepth(row, manifest),
  };
}

export function seatedEyeFor(layout: Layout, key: string, manifest?: ManifestRows): Vec3 | null {
  const ref = findSeat(layout, key);
  return ref ? seatedEye(ref.row, ref.seat, manifest) : null;
}

export function neutralSeatLook(layout: Layout, key: string, eye: Vec3, centre: Vec3, manifest: HallManifest) {
  const look = directionTo(eye, centre);
  const ref = findSeat(layout, key);
  if (!ref) return look;
  const label = ref.row.label;
  const row = layout.rows.indexOf(ref.row);
  const kind = manifest.seatingBlocks?.find((b) => b.seats.some((seats) => seats.includes(key)))?.kind;
  if (kind === 'balcony' || kind === 'recliner' || ref.seat.tier === 'recliner') {
    return { ...look, pitch: -8 - 4 * row / Math.max(1, layout.rows.length - 1) };
  }
  if (/^[A-D]$/.test(label)) return { ...look, pitch: 18 - 2 * (label.charCodeAt(0) - 65) };
  if (/^[M-P]$/.test(label)) return { ...look, pitch: 0 };
  return look;
}

/** Clamps a lean offset (metres) to ±MAX_LEAN on each axis. */
export function clampLean(lean: Vec3): Vec3 {
  const c = (v: number) => Math.max(-MAX_LEAN, Math.min(MAX_LEAN, v));
  return { x: c(lean.x), y: c(lean.y), z: c(lean.z) };
}

/** Clamps an absolute head direction (degrees; yaw positive = right, pitch positive = up). */
export function clampLook(yaw: number, pitch: number): { yaw: number; pitch: number } {
  return { yaw: Math.max(-YAW_LIMIT, Math.min(YAW_LIMIT, yaw)), pitch: Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch)) };
}

/** Direction from the eye to a point: yaw (positive = right of straight ahead) and pitch (positive = up), degrees. */
export function directionTo(eye: Vec3, p: Vec3): { yaw: number; pitch: number } {
  const dx = p.x - eye.x;
  const dy = p.y - eye.y;
  const dz = eye.z - p.z;
  return { yaw: Math.atan2(dx, dz) * DEG, pitch: Math.atan2(dy, Math.hypot(dx, dz)) * DEG };
}

/** Unit forward vector (three.js world) for a head direction; straight ahead is −z. */
export function forwardVector(yaw: number, pitch: number): Vec3 {
  const y = yaw / DEG;
  const p = pitch / DEG;
  return { x: Math.sin(y) * Math.cos(p), y: Math.sin(p), z: -Math.cos(y) * Math.cos(p) };
}

/** Up vector that goes with forwardVector (no roll). */
export function upVector(yaw: number, pitch: number): Vec3 {
  const y = yaw / DEG;
  const p = pitch / DEG;
  return { x: -Math.sin(y) * Math.sin(p), y: Math.cos(p), z: Math.cos(y) * Math.sin(p) };
}

export interface Comfort {
  /** Horizontal angle the picture fills, degrees. */
  fill: number;
  /** Eyes up to the picture centre, degrees (negative = looking down). */
  lookUp: number;
  /** Head turn to face the picture centre, degrees (always ≥ 0). */
  turn: number;
  /** Turn direction: 'left' | 'right' | 'none' (under 2°). */
  turnSide: 'left' | 'right' | 'none';
  /** Share of the picture area hidden by heads of taken seats in front, 0–100. */
  obstruction: number;
  /** Distance from the eye to the screen plane, metres. */
  distance: number;
  notes: ComfortNote[];
}

export type ComfortNote =
  | { key: 'noteLookUpHigh' | 'noteLookUpMedium' | 'noteLookUpLow'; deg: number }
  | { key: 'noteTurn'; deg: number }
  | { key: 'noteFillWide' | 'noteFillSmall' | 'noteFillIdeal'; deg: number }
  | { key: 'noteHeads'; pct: number }
  | { key: 'noteClear' };

/**
 * Share (0–100) of the picture hidden by the heads of taken seats in front. Each head (an ellipse 16 cm wide,
 * from the shoulders to the top of the head) is projected onto the screen plane from the eye; the picture is
 * sampled on a 48 × 27 grid.
 */
export function obstructionPercent(layout: Layout, eye: Vec3, isTaken: (key: string) => boolean, manifest?: ManifestRows): number {
  const heads: { cx: number; cy: number; rx: number; ry: number }[] = [];
  for (const row of layout.rows) {
    const hz = rowEyeDepth(row, manifest);
    if (hz >= eye.z - 0.05) continue;
    const headEyeY = realRowFloor(row, manifest) + (manifest?.seatedEyeHeight ?? SEATED_EYE_HEIGHT);
    const depth = eye.z - hz;
    const scale = eye.z / depth;
    for (const p of row.positions) {
      if (p.kind !== 'seat' || !isTaken(p.key)) continue;
      // Head: from 0.20 m below the eye (chin and shoulders) to the top of the head.
      const top = headEyeY + HEAD_ABOVE_EYE;
      const bottom = headEyeY - 0.2;
      const cy = eye.y + ((top + bottom) / 2 - eye.y) * scale;
      const cx = eye.x + (p.x - eye.x) * scale;
      heads.push({ cx, cy, rx: HEAD_HALF_WIDTH * scale, ry: ((top - bottom) / 2) * scale });
    }
  }
  if (!heads.length) return 0;
  const W = layout.screen.width;
  const H = layout.screen.height;
  const nx = 48, ny = 27;
  let hidden = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = -W / 2 + ((i + 0.5) / nx) * W;
    const y = layout.screen.bottom + ((j + 0.5) / ny) * H;
    for (const h of heads) {
      const dx = (x - h.cx) / h.rx;
      const dy = (y - h.cy) / h.ry;
      if (dx * dx + dy * dy <= 1) { hidden++; break; }
    }
  }
  return (hidden / (nx * ny)) * 100;
}

/** Comfort readouts and plain-language notes for a seat (section 5). */
export function comfort(layout: Layout, key: string, isTaken: (key: string) => boolean, manifest?: ManifestRows): Comfort | null {
  const eye = seatedEyeFor(layout, key, manifest);
  if (!eye) return null;
  const quad = manifest?.screen && screenQuad(manifest.screen.corners);
  const centre = quad ? { x: quad.centre[0], y: quad.centre[1], z: quad.centre[2] }
    : { x: 0, y: layout.screen.bottom + layout.screen.height / 2, z: 0 };
  const dir = directionTo(eye, centre);
  const fill = quad ? Math.abs(directionTo(eye, {
    x: centre.x + quad.right[0] * quad.width / 2, y: centre.y, z: centre.z + quad.right[2] * quad.width / 2,
  }).yaw - directionTo(eye, {
    x: centre.x - quad.right[0] * quad.width / 2, y: centre.y, z: centre.z - quad.right[2] * quad.width / 2,
  }).yaw) : screenFillAngle(layout, eye);
  const obstruction = obstructionPercent(layout, eye, isTaken, manifest);
  const lookUp = dir.pitch;
  const turn = Math.abs(dir.yaw);
  const notes: ComfortNote[] = [];
  const up = Math.round(lookUp);
  if (lookUp >= 15) notes.push({ key: 'noteLookUpHigh', deg: up });
  else if (lookUp >= 8) notes.push({ key: 'noteLookUpMedium', deg: up });
  else notes.push({ key: 'noteLookUpLow', deg: up });
  if (turn >= 10) notes.push({ key: 'noteTurn', deg: Math.round(turn) });
  if (fill > 55) notes.push({ key: 'noteFillWide', deg: Math.round(fill) });
  else if (fill < 26) notes.push({ key: 'noteFillSmall', deg: Math.round(fill) });
  else notes.push({ key: 'noteFillIdeal', deg: Math.round(fill) });
  if (obstruction >= 1) notes.push({ key: 'noteHeads', pct: Math.round(obstruction) });
  else notes.push({ key: 'noteClear' });
  return {
    fill,
    lookUp,
    turn,
    turnSide: turn < 2 ? 'none' : dir.yaw > 0 ? 'right' : 'left',
    obstruction,
    distance: eye.z,
    notes,
  };
}
