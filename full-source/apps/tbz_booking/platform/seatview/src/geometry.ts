// Pure geometry for the 3D view from a seat. No three.js and no DOM here, so it runs in Node tests and in the app.
//
// World coordinates, in metres (three.js convention, right-handed):
//   origin = floor at the screen base, on the hall centre line
//   x      = to the right when facing the screen (same as SeatPosition.x)
//   y      = up
//   z      = from the screen plane (z = 0) towards the back of the hall (same as Row.distance)
// A seated customer looks towards -z.
import { seats as layoutSeats, viewAngle, type Layout, type Row, type SeatPosition } from '@tbz/shared';

export type Vec3 = { x: number; y: number; z: number };

/** Height of a seated adult's eyes above the floor they sit on (anthropometric median, about 1.15 m). */
export const SEATED_EYE = 1.15;
/** Top of the head above the eye line. */
export const HEAD_ABOVE_EYE = 0.12;
/** Half the width of an adult head. */
export const HEAD_HALF_WIDTH = 0.08;
/** Horizontal field of view of the rendered picture on a landscape display, in degrees. */
export const HORIZONTAL_FOV = 75;
/** Limits for the vertical field of view, so portrait phones stay natural and landscape stays undistorted. */
export const MIN_VERTICAL_FOV = 40;
export const MAX_VERTICAL_FOV = 90;

const DEG = 180 / Math.PI;

export interface SeatRef { row: Row; rowIndex: number; seat: SeatPosition }

export function findSeat(layout: Layout, key: string): SeatRef | null {
  for (let rowIndex = 0; rowIndex < layout.rows.length; rowIndex++) {
    const row = layout.rows[rowIndex];
    for (const p of row.positions) if (p.kind === 'seat' && p.key === key) return { row, rowIndex, seat: p };
  }
  return null;
}

/** The seated eye position for a seat. */
export function eyePosition(row: Row, seat: SeatPosition): Vec3 {
  return { x: seat.x, y: row.eyeHeight, z: row.distance };
}

/** Height of the stepped floor (the tread) a row sits on. */
export function rowFloor(row: Row): number {
  return Math.max(0, row.eyeHeight - SEATED_EYE);
}

/** Centre of the projected picture. */
export function screenCentre(layout: Layout): Vec3 {
  return { x: 0, y: layout.screen.bottom + layout.screen.height / 2, z: 0 };
}

/**
 * Vertical field of view (degrees) for a canvas with this aspect ratio (width / height). Landscape screens show
 * HORIZONTAL_FOV across; portrait phones are clamped so the picture is not stretched at the edges.
 */
export function verticalFov(aspect: number): number {
  const h = (HORIZONTAL_FOV / DEG) / 2;
  const v = 2 * Math.atan(Math.tan(h) / Math.max(0.1, aspect)) * DEG;
  return Math.min(MAX_VERTICAL_FOV, Math.max(MIN_VERTICAL_FOV, v));
}

export function horizontalFov(verticalDeg: number, aspect: number): number {
  return 2 * Math.atan(Math.tan(verticalDeg / DEG / 2) * aspect) * DEG;
}

/** Yaw (left/right, degrees, positive = turn right) and pitch (up/down, positive = up) from the eye to a point. */
export function lookAngles(eye: Vec3, target: Vec3): { yaw: number; pitch: number } {
  const dx = target.x - eye.x;
  const dy = target.y - eye.y;
  const dz = eye.z - target.z; // forward distance (towards the screen)
  return { yaw: Math.atan2(dx, dz) * DEG, pitch: Math.atan2(dy, Math.hypot(dx, dz)) * DEG };
}

/**
 * Horizontal angle (degrees) between the left and right edges of the picture, measured at the eye from the
 * 3D edge points. Must equal shared `viewAngle` (the comfort score the seat picker uses).
 */
export function screenFillAngle(layout: Layout, eye: Vec3): number {
  const half = layout.screen.width / 2;
  const left = { x: -half - eye.x, z: -eye.z };
  const right = { x: half - eye.x, z: -eye.z };
  const dot = left.x * right.x + left.z * right.z;
  const cross = left.x * right.z - left.z * right.x;
  return Math.abs(Math.atan2(cross, dot)) * DEG;
}

/** Vertical angle (degrees) the picture fills from the eye (measured along the centre line). */
export function screenVerticalAngle(layout: Layout, eye: Vec3): number {
  const top = layout.screen.bottom + layout.screen.height;
  return (Math.atan2(top - eye.y, eye.z) - Math.atan2(layout.screen.bottom - eye.y, eye.z)) * DEG;
}

export interface Obstruction {
  /** Someone sits in front, between this seat and the picture. */
  headsInFront: boolean;
  /** How many taken seats are in that cone. */
  count: number;
  /** Worst-case share of the picture height hidden by a head (0 = heads stay below the picture). */
  blocked: number;
}

/**
 * Projects the head of every taken seat in front onto the screen plane, as seen from this seat.
 * A head counts as "in front" when its projection lands within the width of the picture.
 */
export function obstruction(layout: Layout, rowIndex: number, seat: SeatPosition, isTaken: (key: string) => boolean): Obstruction {
  const row = layout.rows[rowIndex];
  const eye = eyePosition(row, seat);
  const half = layout.screen.width / 2;
  let count = 0;
  let blocked = 0;
  for (let r = 0; r < rowIndex; r++) {
    const front = layout.rows[r];
    const depth = eye.z - front.distance;
    if (depth <= 0.05) continue;
    const scale = eye.z / depth; // ray from the eye through the head, extended to the screen plane
    for (const p of front.positions) {
      if (p.kind !== 'seat' || !isTaken(p.key)) continue;
      const left = eye.x + (p.x - HEAD_HALF_WIDTH - eye.x) * scale;
      const right = eye.x + (p.x + HEAD_HALF_WIDTH - eye.x) * scale;
      if (right < -half || left > half) continue;
      count++;
      const top = eye.y + (front.eyeHeight + HEAD_ABOVE_EYE - eye.y) * scale;
      blocked = Math.max(blocked, Math.min(1, (top - layout.screen.bottom) / layout.screen.height));
    }
  }
  return { headsInFront: count > 0, count, blocked: Math.max(0, blocked) };
}

export interface SeatFacts {
  key: string;
  row: string;
  seat: string;
  distance: number; // metres, eye to screen plane
  fill: number; // degrees, horizontal (equals shared viewAngle)
  vertical: number; // degrees
  lookUp: number; // degrees the eyes tilt up to the picture centre
  obstruction: Obstruction;
}

export function seatFacts(layout: Layout, key: string, isTaken: (key: string) => boolean): SeatFacts | null {
  const ref = findSeat(layout, key);
  if (!ref) return null;
  const eye = eyePosition(ref.row, ref.seat);
  return {
    key,
    row: ref.row.label,
    seat: ref.seat.label,
    distance: ref.row.distance,
    fill: viewAngle(layout, ref.row.distance, ref.seat.x),
    vertical: screenVerticalAngle(layout, eye),
    lookUp: lookAngles(eye, screenCentre(layout)).pitch,
    obstruction: obstruction(layout, ref.rowIndex, ref.seat, isTaken),
  };
}

/** Centre of every aisle (between seat blocks and along the walls), for the step lights. */
export function aisleCentres(layout: Layout): number[] {
  const out: number[] = [];
  const add = (x: number) => { if (!out.some((o) => Math.abs(o - x) < 0.4)) out.push(x); };
  const halfHall = layout.hallWidth / 2;
  for (const row of layout.rows) {
    const ps = row.positions;
    for (let i = 0; i < ps.length; i++) {
      if (ps[i].kind === 'seat') continue;
      const before = [...ps.slice(0, i)].reverse().find((p): p is SeatPosition => p.kind === 'seat');
      const after = ps.slice(i + 1).find((p): p is SeatPosition => p.kind === 'seat');
      if (before && after) add((before.x + after.x) / 2);
    }
  }
  const all = layoutSeats(layout);
  if (all.length) {
    const minX = Math.min(...all.map((s) => s.x));
    const maxX = Math.max(...all.map((s) => s.x));
    if (minX - 0.3 > -halfHall + 0.5) add((minX - 0.3 - halfHall) / 2);
    if (maxX + 0.3 < halfHall - 0.5) add((maxX + 0.3 + halfHall) / 2);
  }
  return out.sort((a, b) => a - b);
}

export interface HallBox { width: number; depth: number; height: number; backFloor: number }

/** Interior size of the hall: side walls at ±width/2, back wall at z = depth, ceiling at y = height. */
export function hallBox(layout: Layout): HallBox {
  const last = layout.rows[layout.rows.length - 1];
  const top = layout.screen.bottom + layout.screen.height;
  return {
    width: Math.max(layout.hallWidth, layout.screen.width + 1),
    depth: (last?.distance ?? 6) + 1.4,
    height: Math.max(top + 1.4, (last?.eyeHeight ?? 1.15) + 2.4),
    backFloor: last ? rowFloor(last) : 0,
  };
}

/** Centre seats of the front, middle and back rows: quick comparison references. */
export function referenceSeats(layout: Layout): { front?: string; middle?: string; back?: string } {
  const centre = (row: Row | undefined) => {
    if (!row) return undefined;
    const ss = row.positions.filter((p): p is SeatPosition => p.kind === 'seat');
    if (!ss.length) return undefined;
    return ss.reduce((a, b) => (Math.abs(b.x) < Math.abs(a.x) ? b : a)).key;
  };
  const rows = layout.rows;
  return { front: centre(rows[0]), middle: centre(rows[Math.floor((rows.length - 1) / 2)]), back: centre(rows[rows.length - 1]) };
}
