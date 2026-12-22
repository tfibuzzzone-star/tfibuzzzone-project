// Hall manifest (platform/docs/REAL-HALL-VIEW.md section 1): everything the Real Hall view needs to place a captured
// Gaussian Splat in the hall's layout coordinates. Pure: no DOM, no three.js, so it runs in Node tests and workers.
//
// Coordinates: hall metres, the same frame as platform/shared/src/layout.ts and geometry.ts
// (origin = floor at the screen base on the centre line, x right, y up, z from the screen towards the back).

export type SplatFormat = 'spz' | 'splat';
export type Vec3Tuple = [number, number, number];

export interface SplatFile {
  /** URL of the file, absolute or relative to the manifest. */
  url: string;
  format: SplatFormat;
  /** File size in bytes (for progress and the size budget). */
  bytes?: number;
  /** Number of splats. */
  count?: number;
  /** Same level in another format, used when this one cannot be decoded (no DecompressionStream for SPZ). */
  fallback?: { url: string; format: SplatFormat; bytes?: number };
}

export interface HallStill {
  /** Row label the still was rendered from (its centre seat); the viewer shows the still of the nearest row. */
  row: string;
  seat?: string;
  url: string;
  bytes?: number;
}

/** Per-row measurements from the manifest (RH-01 schema `rows[]`). */
export interface ManifestRow {
  /** Metres from the screen plane to the seat back (top centre of the backrest). The eye is 0.10 m in front of it. */
  back?: number;
  /** Floor height the row stands on, metres. */
  floor?: number;
  /** Seat centre x by seat key, when the manifest lists seats. */
  seats?: Record<string, number>;
}

/**
 * Normalised hall manifest used by the viewer. Files on disk use the RH-01 schema (halls/TEMPLATE/manifest.json,
 * `schemaVersion: 1`); parseManifest() converts them to this shape.
 */
export interface HallManifest {
  screenId: string;
  name?: string;
  /** Layout the alignment was measured against (layouts.id). */
  layoutId?: string;
  /** 'synthetic' (generated test hall), 'sample' (licensed, not a cinema), 'draft', … */
  status: string;
  capture: { date: string | null; method: string; source?: string; licence?: string; synthetic?: boolean };
  attribution?: string;
  /** 4×4 column-major matrix (three.js Matrix4.elements order): file coordinates → hall metres. */
  transform: number[];
  splats: { coarse: SplatFile; detail?: SplatFile; full?: SplatFile };
  /** Floor anchors in front-left, front-right, back-left and back-right order. */
  seatingBlocks?: SeatingBlock[];
  projector?: Vec3Tuple;
  stills?: HallStill[];
  /** Measured screen picture corners in hall metres: top-left, top-right, bottom-right, bottom-left (seen from the seats). */
  screen: { corners: [Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple]; maskMargin?: number; mask?: boolean };
  /** Seated eye height above the row floor, metres (section 5: 1.12 m). */
  seatedEyeHeight?: number;
  /** Rows the manifest measured (label → seat-back distance and floor). Rows it does not list use the layout. */
  rows?: Record<string, ManifestRow>;
  /** Light sources that stay lit in a dark show: exit signs (green) and aisle step lights (amber). */
  lights?: { exits?: Vec3Tuple[]; steps?: Vec3Tuple[] };
  /** Interior volume in cubic metres (room reverb). */
  hallVolume?: number;
  accuracy?: { checkedAt?: string | null; screenAngleError?: number | null; verified?: boolean; badge?: string; notes?: string | null };
}

export interface SeatingBlock {
  rows: string[];
  /** Ordered seat keys for each row, including wheelchair spaces where applicable. */
  seats: string[][];
  corners: [Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple];
  kind?: 'standard' | 'recliner' | 'balcony';
}

export const SEATED_EYE_HEIGHT = 1.12;
export const IDENTITY: number[] = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export class ManifestError extends Error {}

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isVec = (v: unknown): v is Vec3Tuple => Array.isArray(v) && v.length === 3 && v.every(isNum);
const isFormat = (f: unknown): f is SplatFormat => f === 'spz' || f === 'splat';

/** Row-major 4×4 (as written in manifests) → column-major (three.js elements). */
export function rowMajorToColumnMajor(m: readonly number[]): number[] {
  const out = new Array<number>(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out[c * 4 + r] = m[r * 4 + c];
  return out;
}

/** Column-major → row-major (for writing manifests). */
export function columnMajorToRowMajor(m: readonly number[]): number[] {
  return rowMajorToColumnMajor(m); // a transpose is its own inverse
}

interface Rh01File { name?: string; url?: string; format?: string; bytes?: number | null; splats?: number | null; fallback?: { name?: string; url?: string; format?: string; bytes?: number | null } }
type Corners = { topLeft?: unknown; topRight?: unknown; bottomRight?: unknown; bottomLeft?: unknown } | unknown[] | undefined;
/** The on-disk manifest (RH-01 schema: halls/TEMPLATE/manifest.json), plus the optional `layoutId`, `stills`, `files.*.fallback` and `screen.maskMargin`. */
export interface ManifestFile {
  schemaVersion: 1; hallId: string; name?: string; status?: string; layoutId?: string; illustrative?: boolean; notes?: string;
  units?: string; axes?: Record<string, string>;
  capture?: { date?: string | null; method?: string | null; synthetic?: boolean; [k: string]: unknown } | null;
  source?: { license?: string; attribution?: string; url?: string; [k: string]: unknown } | null;
  fullUrl?: string | null; coarseUrl?: string | null; stillUrlPattern?: string | null;
  stills?: HallStill[];
  files?: { full?: Rh01File; coarse?: Rh01File; detail?: Rh01File };
  seatingBlocks?: SeatingBlock[];
  projector?: Vec3Tuple;
  transform?: { fileToHall?: { rowMajor?: number[]; note?: string }; method?: string; fitResidualMetres?: number | null };
  screen?: { width?: number | null; height?: number | null; bottom?: number | null; aspect?: number | null; corners?: Corners; maskCapturedScreen?: boolean; maskMargin?: number; virtual?: boolean };
  seatedEyeHeight?: number;
  rows?: { label: string; distance?: number | null; floorHeight?: number | null; seats?: { key: string; label?: string; x?: number | null }[] }[];
  rowsNote?: string;
  emitters?: { kind?: string; position?: unknown; size?: unknown; color?: string; note?: string | null }[];
  room?: { boundsHall?: { min: number[]; max: number[] }; note?: string } | null;
  hallVolume?: number;
  accuracy?: { badge?: string; screenAngleErrorPct?: number | null; checkedAt?: string | null; notes?: string | null };
}

/** A URL that is still a template placeholder (file not hosted yet). */
const placeholder = (u: string | null | undefined) => !u || /<[^>]+>/.test(u);

function fileOf(f: Rh01File | undefined, url: string | null | undefined, where: string, required: boolean): SplatFile | undefined {
  const u = url ?? f?.url ?? f?.name;
  if (placeholder(u)) {
    if (required) throw new ManifestError(`${where} is not hosted yet (${u ?? 'no URL'})`);
    return undefined;
  }
  const format = f?.format ?? (u!.endsWith('.splat') ? 'splat' : 'spz');
  if (!isFormat(format)) throw new ManifestError(`${where} format must be "spz" or "splat"`);
  const fb = f?.fallback;
  const fbUrl = fb?.url ?? fb?.name;
  return {
    url: u!, format, bytes: f?.bytes ?? undefined, count: f?.splats ?? undefined,
    ...(fb && !placeholder(fbUrl) && isFormat(fb.format) ? { fallback: { url: fbUrl!, format: fb.format, bytes: fb.bytes ?? undefined } } : {}),
  };
}

function cornersOf(c: Corners): [Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple] {
  if (Array.isArray(c) && c.length === 4 && c.every(isVec)) return c as [Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple];
  const o = (Array.isArray(c) ? {} : c ?? {}) as { topLeft?: unknown; topRight?: unknown; bottomRight?: unknown; bottomLeft?: unknown };
  const list = [o.topLeft, o.topRight, o.bottomRight, o.bottomLeft];
  if (!list.every(isVec)) throw new ManifestError('screen.corners must give topLeft, topRight, bottomRight and bottomLeft as [x, y, z]');
  return list as [Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple];
}

/** Validates a parsed manifest file (RH-01 schema) and returns it normalised. Throws ManifestError with a plain reason. */
export function parseManifest(json: unknown): HallManifest {
  const j = json as ManifestFile;
  if (!j || typeof j !== 'object') throw new ManifestError('manifest is not an object');
  if (j.schemaVersion !== 1) throw new ManifestError('unsupported manifest schemaVersion');
  if (typeof j.hallId !== 'string' || !j.hallId) throw new ManifestError('hallId is missing');
  const rm = j.transform?.fileToHall?.rowMajor;
  if (!Array.isArray(rm) || rm.length !== 16 || !rm.every(isNum)) throw new ManifestError('transform.fileToHall.rowMajor must be 16 numbers');
  const coarse = fileOf(j.files?.coarse, j.coarseUrl, 'coarse splat', true)!;
  const detail = fileOf(j.files?.detail, undefined, 'detail splat', false);
  const full = fileOf(j.files?.full, j.fullUrl, 'full splat', false);
  const rows: Record<string, ManifestRow> = {};
  for (const r of j.rows ?? []) {
    if (!r || typeof r.label !== 'string') throw new ManifestError('rows need a label');
    const seats: Record<string, number> = {};
    for (const s of r.seats ?? []) if (s && typeof s.key === 'string' && isNum(s.x)) seats[s.key] = s.x;
    rows[r.label] = {
      ...(isNum(r.distance) ? { back: r.distance } : {}),
      ...(isNum(r.floorHeight) ? { floor: r.floorHeight } : {}),
      ...(Object.keys(seats).length ? { seats } : {}),
    };
  }
  const exits: Vec3Tuple[] = [];
  const steps: Vec3Tuple[] = [];
  for (const e of j.emitters ?? []) {
    if (!isVec(e?.position)) continue;
    if (/step|aisle/.test(e.kind ?? '')) steps.push(e.position); else exits.push(e.position);
  }
  let stills = j.stills;
  if (!stills && j.stillUrlPattern && !placeholder(j.stillUrlPattern.replace(/\{(row|seat)\}/g, ''))) {
    stills = Object.keys(rows).map((row) => ({ row, url: j.stillUrlPattern!.replace('{row}', row) }));
  }
  for (const s of stills ?? []) if (typeof s.url !== 'string' || typeof s.row !== 'string') throw new ManifestError('stills need row and url');
  if (j.seatedEyeHeight !== undefined && !(isNum(j.seatedEyeHeight) && j.seatedEyeHeight > 0.8 && j.seatedEyeHeight < 1.5)) {
    throw new ManifestError('seatedEyeHeight must be between 0.8 and 1.5 m');
  }
  const b = j.room?.boundsHall;
  const volume = j.hallVolume ?? (b ? Math.abs((b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2])) : undefined);
  for (const block of j.seatingBlocks ?? []) {
    if (!Array.isArray(block.corners) || block.corners.length !== 4 || !block.corners.every(isVec)
      || !block.rows.length || block.rows.length !== block.seats.length
      || block.seats.some((row) => !Array.isArray(row) || !row.length || row.some((key) => typeof key !== 'string'))) {
      throw new ManifestError('seating blocks require four floor anchors and ordered seat keys for every row');
    }
  }
  return {
    screenId: j.hallId,
    name: j.name,
    layoutId: j.layoutId,
    status: j.status ?? 'draft',
    capture: { date: j.capture?.date ?? null, method: j.capture?.method ?? 'unknown', synthetic: j.status === 'synthetic' || !!j.capture?.synthetic, licence: j.source?.license, source: j.source?.url },
    attribution: j.source?.attribution,
    transform: rowMajorToColumnMajor(rm),
    splats: { coarse, detail, full },
    seatingBlocks: j.seatingBlocks,
    projector: isVec(j.projector) ? j.projector : undefined,
    stills,
    screen: { corners: cornersOf(j.screen?.corners), mask: j.screen?.maskCapturedScreen !== false, maskMargin: j.screen?.maskMargin },
    seatedEyeHeight: j.seatedEyeHeight,
    rows: Object.keys(rows).length ? rows : undefined,
    lights: { exits, steps },
    hallVolume: volume,
    accuracy: j.accuracy ? { badge: j.accuracy.badge, screenAngleError: j.accuracy.screenAngleErrorPct, checkedAt: j.accuracy.checkedAt, notes: j.accuracy.notes, verified: j.accuracy.badge === 'verified' } : undefined,
  };
}

/** Resolves a URL in the manifest against the manifest's own URL. */
export function resolveUrl(url: string, manifestUrl: string): string {
  try {
    return new URL(url, new URL(manifestUrl, 'http://relative.invalid/')).href.replace(/^http:\/\/relative\.invalid/, '');
  } catch {
    return url;
  }
}

/** Applies a column-major 4×4 matrix to a point. */
export function transformPoint(m: readonly number[], p: Vec3Tuple): Vec3Tuple {
  const [x, y, z] = p;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
  ];
}

/** Column-major product a × b. */
export function multiply(a: readonly number[], b: readonly number[]): number[] {
  const out = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    out[c * 4 + r] = s;
  }
  return out;
}

/** Rotation about Y (radians), uniform scale and translation, as a column-major matrix. */
export function composeYRotation(angle: number, scale: number, t: Vec3Tuple): number[] {
  const c = Math.cos(angle) * scale;
  const s = Math.sin(angle) * scale;
  return [c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, t[0], t[1], t[2], 1];
}

/** Inverse of a rigid-plus-uniform-scale matrix (rotation × scale, translation). */
export function invertSimilarity(m: readonly number[]): number[] {
  const s2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2];
  // R^T / s² for the 3×3 part.
  const r = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0].map((v) => v / s2);
  const out = [r[0], r[1], r[2], 0, r[4], r[5], r[6], 0, r[8], r[9], r[10], 0, 0, 0, 0, 1];
  const t = transformPoint(out, [m[12], m[13], m[14]]);
  out[12] = -t[0]; out[13] = -t[1]; out[14] = -t[2];
  return out;
}

/** Uniform scale of a similarity matrix (length of the first column). */
export function matrixScale(m: readonly number[]): number {
  return Math.hypot(m[0], m[1], m[2]);
}

/** Rotation part of a similarity matrix as a quaternion [x, y, z, w]. */
export function matrixRotation(m: readonly number[]): [number, number, number, number] {
  const s = matrixScale(m) || 1;
  const m00 = m[0] / s, m10 = m[1] / s, m20 = m[2] / s;
  const m01 = m[4] / s, m11 = m[5] / s, m21 = m[6] / s;
  const m02 = m[8] / s, m12 = m[9] / s, m22 = m[10] / s;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const k = 0.5 / Math.sqrt(tr + 1);
    return [(m21 - m12) * k, (m02 - m20) * k, (m10 - m01) * k, 0.25 / k];
  }
  if (m00 > m11 && m00 > m22) {
    const k = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return [0.25 * k, (m01 + m10) / k, (m02 + m20) / k, (m21 - m12) / k];
  }
  if (m11 > m22) {
    const k = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return [(m01 + m10) / k, 0.25 * k, (m12 + m21) / k, (m02 - m20) / k];
  }
  const k = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return [(m02 + m20) / k, (m12 + m21) / k, 0.25 * k, (m10 - m01) / k];
}

export interface ScreenQuad {
  centre: Vec3Tuple;
  /** Unit vector along the picture's width (left → right) and height (bottom → top). */
  right: Vec3Tuple;
  up: Vec3Tuple;
  /** Unit normal pointing into the hall (towards the seats). */
  normal: Vec3Tuple;
  width: number;
  height: number;
}

const sub = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3Tuple) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: Vec3Tuple): Vec3Tuple => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot3 = (a: Vec3Tuple, b: Vec3Tuple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Centre, axes and size of the measured screen from its four corners. */
export function screenQuad(corners: HallManifest['screen']['corners']): ScreenQuad {
  const [tl, tr, br, bl] = corners;
  const centre: Vec3Tuple = [0, 1, 2].map((i) => (tl[i] + tr[i] + br[i] + bl[i]) / 4) as Vec3Tuple;
  const rightV = sub(tr, tl);
  const rightV2 = sub(br, bl);
  const upV = sub(tl, bl);
  const upV2 = sub(tr, br);
  const right = norm([rightV[0] + rightV2[0], rightV[1] + rightV2[1], rightV[2] + rightV2[2]]);
  const up = norm([upV[0] + upV2[0], upV[1] + upV2[1], upV[2] + upV2[2]]);
  // right × up points out of the picture towards the viewer (right-handed, the viewer looks along -normal).
  const normal = norm(cross(right, up));
  return { centre, right, up, normal, width: (len(rightV) + len(rightV2)) / 2, height: (len(upV) + len(upV2)) / 2 };
}

/**
 * True when a point (hall metres) belongs to the captured screen surface, which the viewer removes so the trailer
 * can be drawn on the measured quad instead (section 3).
 */
export function inScreenMask(q: ScreenQuad, p: Vec3Tuple, margin = 0.15): boolean {
  const d = sub(p, q.centre);
  if (Math.abs(dot3(d, q.normal)) > margin) return false;
  return Math.abs(dot3(d, q.right)) <= q.width / 2 + margin && Math.abs(dot3(d, q.up)) <= q.height / 2 + margin;
}

/** The still to show first for a seat: the one rendered from the row nearest to it (by row order). */
export function pickStill(stills: readonly HallStill[] | undefined, rowLabels: readonly string[], row: string): HallStill | null {
  if (!stills?.length) return null;
  const at = rowLabels.indexOf(row);
  let best: HallStill | null = null;
  let bestD = Infinity;
  for (const s of stills) {
    const i = rowLabels.indexOf(s.row);
    const d = at < 0 || i < 0 ? 1e6 : Math.abs(i - at);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}
