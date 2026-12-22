// Synthetic "capture" of a hall: Gaussian splats sampled on the seats, walls, floor, ceiling, curtains and screen
// of the drawn hall (scene.ts geometry), in the colours of a hall with the house lights on. Used as the test
// fixture until a real capture exists (RH-01/RH-08). Pure and deterministic: same layout → same splats.
import type { Layout, SeatTier } from '@tbz/shared';
import { aisleCentres, hallBox, rowFloor } from '../geometry.ts';
import type { SplatData } from './formats.ts';
import type { ManifestFile, Vec3Tuple } from './manifest.ts';
import { columnMajorToRowMajor, composeYRotation, invertSimilarity, matrixRotation, transformPoint } from './manifest.ts';

type RGB = [number, number, number];

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const TIER: Record<SeatTier, RGB> = { classic: [150, 38, 52], premium: [56, 76, 132], recliner: [96, 58, 120] };

export interface SyntheticOptions {
  /** Distance between neighbouring splats on large surfaces, metres (smaller = more splats). */
  spacing: number;
  /** Multiplies every splat's size (coarse previews use larger, fewer splats). */
  grow?: number;
  seed?: number;
}

/** The made-up capture frame: rotated 90° about Y and shifted, so the manifest transform is really exercised. */
/** Synthetic seat backs sit this far behind the layout's eye depth (so the eye is 0.10 m in front of the backrest). */
export const SEAT_BACK_OFFSET = 0.1;

export const SYNTHETIC_TRANSFORM = composeYRotation(Math.PI / 2, 1, [0.4, -0.05, 7.5]);

/** Synthetic splats in CAPTURE coordinates (apply SYNTHETIC_TRANSFORM to get hall metres). */
export function syntheticHall(layout: Layout, opts: SyntheticOptions): SplatData {
  const rand = rng(opts.seed ?? 7);
  const grow = opts.grow ?? 1;
  const h = opts.spacing;
  const box = hallBox(layout);
  const W = box.width;
  const pos: number[] = [];
  const scl: number[] = [];
  const rot: number[] = [];
  const col: number[] = [];
  const toCapture = invertSimilarity(SYNTHETIC_TRANSFORM);
  const capRot = matrixRotation(toCapture);
  const qmul = (a: number[], b: number[]) => [
    a[0] * b[3] + a[3] * b[0] + a[1] * b[2] - a[2] * b[1],
    a[1] * b[3] + a[3] * b[1] + a[2] * b[0] - a[0] * b[2],
    a[2] * b[3] + a[3] * b[2] + a[0] * b[1] - a[1] * b[0],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const jitter = (c: RGB, amount: number): RGB => c.map((v) => v * (1 + (rand() - 0.5) * amount)) as RGB;
  const add = (p: Vec3Tuple, s: Vec3Tuple, c: RGB, alpha = 235, q: number[] = [0, 0, 0, 1]) => {
    const cp = transformPoint(toCapture, p);
    pos.push(cp[0], cp[1], cp[2]);
    scl.push(s[0] * grow, s[1] * grow, s[2] * grow);
    const r = qmul(capRot, q);
    rot.push(r[0], r[1], r[2], r[3]);
    col.push(Math.max(0, Math.min(255, Math.round(c[0]))), Math.max(0, Math.min(255, Math.round(c[1]))), Math.max(0, Math.min(255, Math.round(c[2]))), alpha);
  };
  const thin = 0.006;
  const sigma = h * 0.62;
  /** Samples a rectangle: origin + u·a + v·b for u, v in [0, 1]; normal axis gets the thin scale. */
  const surface = (o: Vec3Tuple, a: Vec3Tuple, b: Vec3Tuple, normalAxis: 0 | 1 | 2, colour: (u: number, v: number) => RGB, step = h) => {
    const la = Math.hypot(...a), lb = Math.hypot(...b);
    const na = Math.max(1, Math.round(la / step)), nb = Math.max(1, Math.round(lb / step));
    const s: Vec3Tuple = [step * 0.62, step * 0.62, step * 0.62];
    s[normalAxis] = thin;
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
      const u = (i + 0.5 + (rand() - 0.5) * 0.4) / na;
      const v = (j + 0.5 + (rand() - 0.5) * 0.4) / nb;
      add([o[0] + a[0] * u + b[0] * v, o[1] + a[1] * u + b[1] * v, o[2] + a[2] * u + b[2] * v], s, colour(u, v));
    }
  };
  const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

  // Walls with light panels and darker skirting near the floor (soft ambient occlusion).
  const wall: RGB = [128, 116, 110];
  const panel: RGB = [92, 80, 96];
  for (const side of [-1, 1]) {
    surface([side * W / 2, 0, 0], [0, 0, box.depth], [0, box.height, 0], 0, (u, v) => {
      const z = u * box.depth;
      const inPanel = v > 0.22 && v < 0.82 && (z - 1.6 + 0.75) % 2.2 < 1.5;
      return jitter(shade(inPanel ? panel : wall, 0.7 + 0.3 * Math.min(1, v * 4)), 0.1);
    }, h * 1.1);
  }
  surface([-W / 2, 0, box.depth], [W, 0, 0], [0, box.height, 0], 2, (_u, v) => jitter(shade(wall, 0.65 + 0.35 * Math.min(1, v * 4)), 0.1), h * 1.1);
  // Ceiling: dark acoustic tiles with a few warm downlights.
  surface([-W / 2, box.height, 0], [W, 0, 0], [0, 0, box.depth], 1, (u, v) => {
    const lamp = Math.abs(((u * W) % 3) - 1.5) < 0.2 && Math.abs(((v * box.depth) % 3) - 1.5) < 0.2;
    return lamp ? [255, 236, 196] : jitter([52, 50, 58], 0.12);
  }, h * 1.6);
  // Front (masking) wall around the screen: black.
  surface([-W / 2, 0, 0.0], [W, 0, 0], [0, box.height, 0], 2, () => jitter([18, 18, 22], 0.2), h * 1.4);
  // Screen: matte white (masked out by the viewer, which draws the trailer there).
  const sw = layout.screen.width, sh = layout.screen.height, sb = layout.screen.bottom;
  surface([-sw / 2, sb, 0.04], [sw, 0, 0], [0, sh, 0], 2, () => jitter([226, 226, 222], 0.03), h * 1.2);
  // Curtains beside the screen (folds as a sine shade).
  const curtain = (W - sw) / 2 - 0.25;
  if (curtain > 0.3) for (const side of [-1, 1]) {
    const x0 = side < 0 ? -W / 2 : W / 2 - curtain;
    surface([x0, 0, 0.12], [curtain, 0, 0], [0, box.height, 0], 2, (u) => jitter(shade([128, 20, 34], 0.7 + 0.3 * Math.sin(u * curtain * 18)), 0.06), h * 0.8);
  }
  // Stepped floor: tread top and riser per row, carpet colour.
  const carpet: RGB = [104, 46, 52];
  const rows = layout.rows;
  const starts = rows.map((r) => r.distance - 0.62);
  surface([-W / 2, 0, 0], [W, 0, 0], [0, 0, Math.max(0.2, starts[0] ?? 2)], 1, () => jitter(carpet, 0.12), h);
  rows.forEach((row, i) => {
    const z0 = starts[i];
    const z1 = i + 1 < rows.length ? starts[i + 1] : box.depth;
    const f = rowFloor(row);
    surface([-W / 2, f, z0], [W, 0, 0], [0, 0, z1 - z0], 1, () => jitter(carpet, 0.12), h);
    const prev = i ? rowFloor(rows[i - 1]) : 0;
    if (f - prev > 0.03) surface([-W / 2, prev, z0], [W, 0, 0], [0, f - prev, 0], 2, () => jitter(shade(carpet, 0.6), 0.12), h);
  });
  // Seats: cushion and tilted backrest, coloured by tier. The backrest top is at the row's seat-back depth
  // (layout eye depth + 0.10 m, the manifest's `rows[].distance`) and 1.0 m above the row floor.
  const backTilt = [Math.sin(-0.09), 0, 0, Math.cos(-0.09)];
  for (const row of rows) {
    const f = rowFloor(row);
    const back = row.distance + SEAT_BACK_OFFSET;
    for (const p of row.positions) {
      if (p.kind !== 'seat') continue;
      const c = TIER[p.tier];
      for (const dx of [-0.13, 0.13]) for (const dz of [-0.42, -0.2]) add([p.x + dx, f + 0.46, back + dz], [0.11, 0.035, 0.1], jitter(shade(c, 0.9), 0.08), 245);
      for (const dx of [-0.15, 0, 0.15]) for (const dy of [0.5, 0.66, 0.82]) add([p.x + dx, f + dy, back + 0.06 - (dy - 0.5) * 0.12], [0.09, 0.08, 0.03], jitter(c, 0.08), 250, backTilt);
      add([p.x - 0.28, f + 0.64, back - 0.3], [0.03, 0.035, 0.22], [28, 28, 32], 250);
      // Backrest top (a surface facing up): what a customer behind sees of the seats in front.
      for (const dx of [-0.17, 0, 0.17]) for (const dz of [-0.04, 0.05]) add([p.x + dx, f + 0.97, back + dz], [0.09, 0.008, 0.06], jitter(shade(c, 1.1), 0.08), 250);
    }
  }
  // Aisle step lights and exit signs: small bright splats (re-emitted in the dark by the viewer).
  for (const p of syntheticLights(layout).steps) add(p, [0.12, 0.012, 0.012], [255, 190, 90], 255);
  for (const p of syntheticLights(layout).exits) add(p, [0.22, 0.08, 0.01], [60, 230, 120], 255);

  const n = col.length / 4;
  return { count: n, positions: Float32Array.from(pos), scales: Float32Array.from(scl), rotations: Float32Array.from(rot), colors: Uint8Array.from(col) };
}

/** Exit-sign and step-light positions of the synthetic hall (hall metres). */
export function syntheticLights(layout: Layout): { exits: Vec3Tuple[]; steps: Vec3Tuple[] } {
  const box = hallBox(layout);
  const W = box.width;
  const steps: Vec3Tuple[] = [];
  const aisles = aisleCentres(layout);
  layout.rows.forEach((row, i) => {
    if (i % 2) return;
    const y = Math.max(0.03, rowFloor(row) - 0.05);
    for (const x of aisles) steps.push([x, y, row.distance - 0.6]);
  });
  const exits: Vec3Tuple[] = [-1, 1].map((side) => [side * (W / 2 - 0.6), Math.min(box.height - 0.4, 2.6), 0.1] as Vec3Tuple);
  exits.push([-W / 2 + 0.05, 2.3, box.depth - 1.2], [W / 2 - 0.05, 2.3, box.depth - 1.2]);
  return { exits, steps };
}

/** Manifest file (RH-01 schema, halls/TEMPLATE/manifest.json) for the synthetic hall; URLs relative to the manifest. */
export function syntheticManifest(layout: Layout, screenId: string, files: { coarse: { bytes: number; count: number }; detail?: { bytes: number; count: number }; full: { bytes: number; count: number }; stills: { row: string; seat?: string; url: string; bytes?: number }[]; coarseSplat?: { bytes: number } }): ManifestFile {
  const sw = layout.screen.width / 2;
  const sb = layout.screen.bottom;
  const st = sb + layout.screen.height;
  const box = hallBox(layout);
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const lights = syntheticLights(layout);
  return {
    schemaVersion: 1,
    hallId: screenId,
    name: 'TBZ IMAX Hyderabad (demo): synthetic sample hall',
    status: 'synthetic',
    layoutId: layout.id,
    illustrative: true,
    notes: 'Generated from the demo screen\'s seat layout (Gaussians sampled on seats, walls, floor, ceiling, curtains and screen of the drawn hall). Not a capture: a test fixture for the Real Hall View until a real hall is filmed (RH-08).',
    units: 'metres',
    axes: {
      hall: 'X right when facing the screen, Y up, Z from the screen plane towards the seats. Origin: floor at the screen base, on the hall centre line. Same frame as platform/shared/src/layout.ts.',
      file: 'A made-up capture frame (the hall turned 90 degrees about Y and shifted), so the transform is exercised.',
    },
    capture: { date: '2026-12-07', method: 'synthetic: platform/seatview/test-fixtures/make-synthetic-hall.ts', synthetic: true },
    source: { license: 'Generated by TBZ; no third-party content', attribution: 'Synthetic hall generated by TBZ' },
    fullUrl: 'full.spz',
    coarseUrl: 'coarse.spz',
    stillUrlPattern: null,
    stills: files.stills,
    files: {
      ...(files.detail ? { detail: { name: 'detail.spz', format: 'spz', bytes: files.detail.bytes, splats: files.detail.count } } : {}),
      full: { name: 'full.spz', format: 'spz', bytes: files.full.bytes, splats: files.full.count },
      coarse: {
        name: 'coarse.spz', format: 'spz', bytes: files.coarse.bytes, splats: files.coarse.count,
        ...(files.coarseSplat ? { fallback: { name: 'coarse.splat', format: 'splat', bytes: files.coarseSplat.bytes } } : {}),
      },
    },
    transform: {
      fileToHall: { rowMajor: columnMajorToRowMajor(SYNTHETIC_TRANSFORM).map((v) => Math.round(v * 1e6) / 1e6), note: 'hall = M x [file x, y, z, 1], row-major.' },
      method: 'Exact by construction (synthetic).',
      fitResidualMetres: 0,
    },
    screen: {
      width: layout.screen.width, height: layout.screen.height, bottom: sb, aspect: r3(layout.screen.width / layout.screen.height),
      corners: { bottomLeft: [-sw, sb, 0.04], bottomRight: [sw, sb, 0.04], topRight: [sw, st, 0.04], topLeft: [-sw, st, 0.04] },
      maskCapturedScreen: true, maskMargin: 0.12, virtual: false,
    },
    seatedEyeHeight: 1.12,
    rows: layout.rows.map((r) => ({
      label: r.label,
      distance: r3(r.distance + SEAT_BACK_OFFSET),
      floorHeight: r3(rowFloor(r)),
    })),
    rowsNote: 'distance = metres from the screen plane to the seat back; the eye is at distance - 0.10 and floorHeight + seatedEyeHeight. Seats come from the layout.',
    emitters: [
      ...lights.exits.map((p) => ({ kind: 'exit-sign', position: p, color: '#18c050' })),
      ...lights.steps.map((p) => ({ kind: 'step-light', position: p, color: '#ffb54a' })),
    ],
    room: { boundsHall: { min: [-box.width / 2, 0, 0], max: [box.width / 2, r3(box.height), r3(box.depth)] } },
    accuracy: { badge: 'approximate', screenAngleErrorPct: null, checkedAt: null, notes: 'Synthetic fixture: geometry equals the layout by construction.' },
  };
}
