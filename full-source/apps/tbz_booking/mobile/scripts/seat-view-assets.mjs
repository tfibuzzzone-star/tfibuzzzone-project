import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export const seatViewDirectory = new URL('../assets/seat-views/', import.meta.url);
export const seatViewWidth = 720;
export const seatViewHeight = 396;

export async function seatViewSources() {
  const webAssets = new URL('../../wordpress-handoff/tbz-booking/assets/', import.meta.url);
  const { layouts } = JSON.parse(await readFile(new URL('demo-shows.json', webAssets), 'utf8'));
  const renderer = await readFile(new URL('seat-view.js', webAssets), 'utf8');
  const fingerprint = createHash('sha256').update(JSON.stringify(layouts)).update('\0').update(renderer).digest('hex');
  const views = Object.entries(layouts).flatMap(([id, layout]) => layout.rows.flatMap((row) =>
    layout.groups.flat().map((number) => {
      const seat = row + number;
      return { id, layout, seat, filename: id + '-' + seat + '.webp' };
    })));
  return { fingerprint, renderer, views };
}
