// Seat layout model shared by the API, the apps and the 3D seat view.
// A layout lists rows from the screen backwards. Each row holds positions left to right:
// seats, aisles and gaps. Aisles and gaps never count towards capacity.

export type SeatTier = 'classic' | 'premium' | 'recliner';

export interface SeatPosition {
  kind: 'seat';
  key: string; // stable per screen layout, e.g. "F12"
  label: string; // printed label, e.g. "12"
  tier: SeatTier;
  accessible?: boolean;
  x: number; // metres from the hall centre line, positive to the right when facing the screen
}

export interface GapPosition {
  kind: 'aisle' | 'gap';
}

export type Position = SeatPosition | GapPosition;

export interface Row {
  label: string; // printed row label, e.g. "F"
  distance: number; // metres from the screen plane to the seated eye position
  eyeHeight: number; // metres above the floor at the screen base
  positions: Position[];
}

export interface ScreenGeometry {
  width: number; // metres
  height: number; // metres
  bottom: number; // metres from the floor at the screen base to the image bottom
}

export interface Layout {
  id: string;
  version: number;
  illustrative: boolean; // true until an operator-verified chart replaces it
  screen: ScreenGeometry;
  hallWidth: number; // metres
  rows: Row[];
  tierPrices: Record<SeatTier, number>; // INR, fictional until the payment phase
}

const SEAT_PITCH = 0.56; // centre-to-centre seat width in metres
const ROW_PITCH = 1.05; // row spacing in metres
const RISER = 0.18; // stadium rise per row in metres
const AISLE = 1.1; // aisle width in metres

export function rowLabel(index: number): string {
  // A..Z, then AA, AB… Skips I and O, which venues commonly avoid.
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let n = index;
  let label = '';
  do {
    label = letters[n % letters.length] + label;
    n = Math.floor(n / letters.length) - 1;
  } while (n >= 0);
  return label;
}

/**
 * Builds an illustrative layout for a screen whose only known fact is its reported capacity.
 * The result is clearly marked illustrative. It gives customers a realistic seat map and a
 * geometrically plausible 3D view until the operator supplies a dated, verified chart.
 */
export function illustrativeLayout(id: string, capacity: number): Layout {
  const seatsWanted = Math.max(40, Math.min(1400, Math.round(capacity) || 200));
  // Halls are wider than deep for small screens and roughly 1.3:1 for large ones.
  const perRow = Math.max(10, Math.min(36, Math.round(Math.sqrt(seatsWanted * 1.6))));
  const blocks = perRow >= 24 ? 3 : 2;
  const rowsNeeded = Math.ceil(seatsWanted / perRow);
  const blockSizes = splitEvenly(perRow, blocks);
  const hallWidth = perRow * SEAT_PITCH + (blocks + 1) * AISLE;
  const screenWidth = round(Math.min(hallWidth * 0.82, 22), 2);
  const screen: ScreenGeometry = { width: screenWidth, height: round(screenWidth / 2.39 * 1.1, 2), bottom: 1.6 };
  const firstRow = Math.max(3.5, screenWidth * 0.55);

  const rows: Row[] = [];
  let remaining = seatsWanted;
  for (let r = 0; r < rowsNeeded; r++) {
    const fromBack = rowsNeeded - 1 - r;
    const tier: SeatTier = fromBack < Math.max(1, Math.round(rowsNeeded * 0.12)) && seatsWanted >= 150
      ? 'recliner'
      : r >= Math.round(rowsNeeded * 0.35) ? 'premium' : 'classic';
    const label = rowLabel(r);
    const inRow = Math.min(perRow, remaining);
    remaining -= inRow;
    // Centre a short last row by trimming seats evenly from the outer blocks.
    const sizes = trimToFit(blockSizes, inRow);
    const positions: Position[] = [];
    let seatNumber = 0;
    let x = -hallWidth / 2 + AISLE;
    sizes.forEach((size, blockIndex) => {
      if (blockIndex > 0) {
        positions.push({ kind: 'aisle' });
        x += AISLE;
      }
      const offset = (blockSizes[blockIndex] - size) / 2;
      x += offset * SEAT_PITCH;
      for (let s = 0; s < size; s++) {
        seatNumber++;
        const centre = x + SEAT_PITCH / 2;
        positions.push({
          kind: 'seat',
          key: `${label}${seatNumber}`,
          label: String(seatNumber),
          tier,
          accessible: r === 0 && (s === 0 || s === size - 1) && blockIndex === 0 ? true : undefined,
          x: round(centre, 3),
        });
        x += SEAT_PITCH;
      }
      x += offset * SEAT_PITCH;
    });
    rows.push({ label, distance: round(firstRow + r * ROW_PITCH, 3), eyeHeight: round(1.15 + r * RISER, 3), positions });
  }

  return {
    id,
    version: 1,
    illustrative: true,
    screen,
    hallWidth: round(hallWidth, 2),
    rows,
    tierPrices: { classic: 150, premium: 200, recliner: 350 },
  };
}

export function seats(layout: Layout): SeatPosition[] {
  return layout.rows.flatMap((row) => row.positions.filter((p): p is SeatPosition => p.kind === 'seat'));
}

export function capacity(layout: Layout): number {
  return seats(layout).length;
}

/** Validates structural rules every layout must satisfy before it can be used for a show. */
export function validateLayout(layout: Layout): string[] {
  const errors: string[] = [];
  const keys = new Set<string>();
  if (!layout.rows.length) errors.push('Layout has no rows.');
  let lastDistance = -Infinity;
  for (const row of layout.rows) {
    if (!row.label) errors.push('A row is missing its label.');
    if (row.distance <= lastDistance) errors.push(`Row ${row.label} must be further from the screen than the row before it.`);
    lastDistance = row.distance;
    for (const p of row.positions) {
      if (p.kind !== 'seat') continue;
      if (keys.has(p.key)) errors.push(`Seat key ${p.key} is used twice.`);
      keys.add(p.key);
      if (!(p.tier in layout.tierPrices)) errors.push(`Seat ${p.key} has an unknown tier.`);
    }
  }
  if (layout.screen.width <= 0 || layout.screen.height <= 0) errors.push('Screen size must be positive.');
  return errors;
}

function splitEvenly(total: number, parts: number): number[] {
  const base = Math.floor(total / parts);
  const sizes = Array.from({ length: parts }, () => base);
  // Give spare seats to the centre block first so the middle is the widest.
  let spare = total - base * parts;
  const order = parts === 3 ? [1, 0, 2] : [0, 1];
  for (let i = 0; spare > 0; i = (i + 1) % order.length, spare--) sizes[order[i]]++;
  return sizes;
}

function trimToFit(sizes: number[], wanted: number): number[] {
  const out = [...sizes];
  let excess = out.reduce((a, b) => a + b, 0) - wanted;
  let side = 0;
  while (excess > 0) {
    const index = side % 2 === 0 ? 0 : out.length - 1;
    if (out[index] > 0) {
      out[index]--;
      excess--;
    }
    side++;
    if (out.every((n, i) => n === 0 || (i !== 0 && i !== out.length - 1))) {
      // Outer blocks empty: trim the centre.
      for (let i = 0; i < out.length && excess > 0; i++) while (out[i] > 0 && excess > 0) { out[i]--; excess--; }
    }
  }
  return out;
}

function round(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
