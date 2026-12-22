// "Best seats for me": scores every block of N adjacent free seats and returns the best.
// Comfort model: the screen should fill about 40° of horizontal view (SMPTE/THX range 30–50°),
// the viewer should sit near the centre line, and seats must be side by side without an aisle between them.
import type { Layout, SeatPosition } from './layout.ts';

export interface SeatPick { keys: string[]; row: string; score: number; viewAngle: number }

export const IDEAL_VIEW_ANGLE = 40;

/** Horizontal angle (degrees) the screen fills from a seat. */
export function viewAngle(layout: Layout, distance: number, x: number): number {
  const half = layout.screen.width / 2;
  return (Math.atan2(half - x, distance) + Math.atan2(half + x, distance)) * (180 / Math.PI);
}

export function bestSeats(layout: Layout, isFree: (key: string) => boolean, count: number, limit = 3): SeatPick[] {
  if (count < 1) return [];
  const picks: SeatPick[] = [];
  for (const row of layout.rows) {
    // Runs of seats not split by an aisle or gap.
    const runs: SeatPosition[][] = [[]];
    for (const p of row.positions) {
      if (p.kind === 'seat') runs[runs.length - 1].push(p);
      else runs.push([]);
    }
    for (const run of runs) {
      for (let i = 0; i + count <= run.length; i++) {
        const block = run.slice(i, i + count);
        if (!block.every((s) => isFree(s.key))) continue;
        const cx = block.reduce((sum, s) => sum + s.x, 0) / count;
        const angle = viewAngle(layout, row.distance, cx);
        const angleCost = Math.abs(angle - IDEAL_VIEW_ANGLE) / 10; // 10° off ideal = 1 point
        const sideCost = Math.abs(cx) / (layout.hallWidth / 2) * 1.5; // edge of hall = 1.5 points
        const tierBonus = block[0].tier === 'recliner' ? 0.15 : 0;
        picks.push({ keys: block.map((s) => s.key), row: row.label, score: angleCost + sideCost - tierBonus, viewAngle: Math.round(angle) });
      }
    }
  }
  picks.sort((a, b) => a.score - b.score);
  // Prefer different rows among the top suggestions so customers see real alternatives.
  const out: SeatPick[] = [];
  for (const p of picks) {
    if (out.length >= limit) break;
    if (out.some((o) => o.row === p.row)) continue;
    out.push(p);
  }
  return out;
}
