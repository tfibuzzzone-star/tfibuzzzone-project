// Hand-over from the boot shell (src/web/boot.js, inlined into index.html) to the app (G-03 B-013/B-014).
// On iOS/Android, and on web routes the boot does not draw, there is no boot and every function is a no-op.
import type { SeatMapWidget } from '../web/seatmap-dom';

interface BootState {
  data: Record<string, unknown>;
  pending: Record<string, Promise<unknown>>;
  at: Record<string, number>;
  selected: string[];
  seatMap: SeatMapWidget | null;
  showId: string | null;
  active: boolean;
  after: (() => void)[];
  done: () => void;
}

const boot = (): BootState | undefined => (typeof window !== 'undefined' ? (window as any).__tbzBoot : undefined);

/** A response the boot already has (path as the app requests it, e.g. "/v1/shows/x"), and when it arrived. */
export function bootData<T>(path: string): { value: T; at: number } | undefined {
  const b = boot();
  return b && path in b.data ? { value: b.data[path] as T, at: b.at[path] ?? Date.now() } : undefined;
}

/** A request the boot started and is still waiting for. */
export function bootPending<T>(path: string): Promise<T> | undefined {
  return boot()?.pending[path] as Promise<T> | undefined;
}

/** Seats the customer tapped on the boot's seat map of this show before the app took over. */
export function bootSelection(showId: string): string[] {
  const b = boot();
  return b && b.showId === showId ? [...b.selected] : [];
}

/** The boot's seat map of this show (DOM and selection), handed over once: the app's seat map adopts it. */
export function takeBootSeatMap(showId: string | undefined, layoutId: string): SeatMapWidget | undefined {
  const b = boot();
  const map = b?.seatMap;
  if (!b || !map || !b.active || map.showId !== (showId ?? null) || map.layoutId !== layoutId) return undefined;
  b.seatMap = null;
  return map;
}

/** The boot overlay shows the page's content (not just its skeleton). */
export function bootShowsContent(): boolean {
  return !!boot()?.active && typeof document !== 'undefined' && !!document.querySelector('#tbz-boot .bt-ready');
}

/**
 * The app has drawn this page: remove the boot overlay (idempotent). Pages call it with `ready` = they show their
 * content or error; while the boot still shows only a skeleton the app's own skeleton takes over at once.
 */
export function bootHandOver(ready: boolean): void {
  if (ready || !bootShowsContent()) bootDone();
}

/** Removes the boot overlay now (idempotent). */
export function bootDone(): void {
  const b = boot();
  if (b?.active) b.done();
}

/** Runs fn once the boot overlay is gone (at once when there is no boot or it is already gone). */
export function whenBootDone(fn: () => void): void {
  const b = boot();
  if (b?.active) b.after.push(fn);
  else fn();
}
