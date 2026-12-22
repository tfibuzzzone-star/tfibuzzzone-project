// Hall manifests for the Real Hall view (platform/docs/REAL-HALL-VIEW.md section 1), keyed by screen id.
// A screen listed here opens the captured hall from "View from seat"; any other screen, or a manifest that does not
// load, uses the drawn 3D view.
//
// Paths starting with "halls/" are files in platform/app/public/halls, served at `<app base>/halls/…`; when
// window.TBZ_CONFIG.hallsUrl is set (e.g. a CDN or GitHub Release host for WordPress, whose ZIP has no hall files),
// that prefix is replaced by it. Absolute URLs are used as they are.

export interface HallEntry {
  /** Manifest (RH-01 schema), relative to the halls base or absolute. */
  manifest: string;
  /**
   * First-frame stills by row label (section 2: shown within 0.3 s). Listed here as well as in the manifest, so the
   * view can show the still before the manifest has loaded; the show page preloads them while the customer pauses.
   */
  stills?: Readonly<Record<string, string>>;
}

export const HALLS: Readonly<Record<string, HallEntry>> = {
  // Synthetic sample hall generated from this screen's layout (seatview/test-fixtures/make-synthetic-hall.ts),
  // until the licensed sample (RH-01) is hosted and the first real capture (RH-08) exists.
  'demo-tbz-imax-hyderabad-s1': {
    manifest: 'halls/demo-tbz-imax-hyderabad-s1/manifest.json',
    stills: { A: 'halls/demo-tbz-imax-hyderabad-s1/still-A.webp', J: 'halls/demo-tbz-imax-hyderabad-s1/still-J.webp', T: 'halls/demo-tbz-imax-hyderabad-s1/still-T.webp' },
  },
};

export interface HallRef { screenId: string; manifestUrl: string; stills: { row: string; url: string }[] }

interface ShowLike { screen_id?: string | null; layout?: { id?: string } | null }

/** Screen id of a show: the API sends screen_id; older payloads are matched by the layout id ("<screen>-v<n>"). */
export function screenIdOf(show: ShowLike): string | null {
  if (show.screen_id) return show.screen_id;
  const id = show.layout?.id;
  return id ? id.replace(/-v\d+$/, '') : null;
}

function hallsBase(): string {
  const runtime = typeof window !== 'undefined' ? (window as unknown as { TBZ_CONFIG?: { hallsUrl?: string } }).TBZ_CONFIG : undefined;
  if (runtime?.hallsUrl) return runtime.hallsUrl.replace(/\/$/, '');
  return `${(process.env.EXPO_BASE_URL ?? '').replace(/\/$/, '')}/halls`;
}

const resolve = (path: string) => (/^https?:\/\//.test(path) ? path : `${hallsBase()}/${path.replace(/^halls\//, '')}`);

/** The hall manifest for a show's screen, or null when the screen has no capture. */
export function hallFor(show: ShowLike | null | undefined): HallRef | null {
  if (!show) return null;
  const screenId = screenIdOf(show);
  const entry = screenId ? HALLS[screenId] : undefined;
  if (!screenId || !entry) return null;
  return { screenId, manifestUrl: resolve(entry.manifest), stills: Object.entries(entry.stills ?? {}).map(([row, url]) => ({ row, url: resolve(url) })) };
}
