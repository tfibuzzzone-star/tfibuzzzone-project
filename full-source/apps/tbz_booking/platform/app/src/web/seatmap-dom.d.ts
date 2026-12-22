// Types for src/web/seatmap-dom.js (plain JavaScript so it can also be inlined into index.html).
import type { Layout } from '@tbz/shared';

export type SeatStatus = 'free' | 'held' | 'booked' | 'blocked';
export interface SeatMapOptions {
  status?: Record<string, SeatStatus>;
  selected?: string[];
  highlight?: string[];
  readOnly?: boolean;
  max?: number;
  locked?: boolean;
  onToggle?: ((key: string, selected: string[]) => void) | null;
  onLimit?: (() => void) | null;
  screenLabel?: string;
  mapLabel?: string;
  zoomInLabel?: string;
  zoomOutLabel?: string;
  showId?: string;
}
export interface SeatMapWidget {
  root: HTMLDivElement;
  layoutId: string;
  showId: string | null;
  mount(container: HTMLElement): void;
  getSelected(): string[];
  setStatus(status: Record<string, SeatStatus>): void;
  setSelected(keys: string[]): void;
  setHighlight(keys: string[]): void;
  setOptions(o: Partial<Pick<SeatMapOptions, 'locked' | 'max' | 'onToggle' | 'onLimit' | 'readOnly'>>): void;
  setLabels(l: Pick<SeatMapOptions, 'screenLabel' | 'mapLabel' | 'zoomInLabel' | 'zoomOutLabel'>): void;
  zoomIn(): void;
  zoomOut(): void;
  getZoom(): number;
  destroy(): void;
}
export const SEAT_MAP_CSS: string;
export const SEAT_ZOOM_TARGET: number;
export function ensureSeatMapCss(doc: Document): void;
export function seatMetrics(layout: Layout, viewportWidth: number): { widest: number; size: number; gap: number };
export function createSeatMap(host: HTMLElement, layout: Layout, opts?: SeatMapOptions): SeatMapWidget;
