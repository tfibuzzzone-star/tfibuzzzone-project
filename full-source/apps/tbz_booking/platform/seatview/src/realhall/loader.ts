// Network side of the Real Hall view, without three.js (part of the light '@tbz/seatview' entry): manifest fetch,
// byte cache shared by prefetch and the viewer, and the "pause on a seat" prefetch (section 2).
import { parseManifest, resolveUrl, screenQuad, type HallManifest, type SplatFile } from './manifest.ts';
import { createSplatWorker, type SplatWorker } from './worker.ts';

const bytes = new Map<string, Promise<ArrayBuffer>>();
const manifests = new Map<string, Promise<HallManifest>>();

/** Fetches a file once; later callers (prefetch, then the viewer) share the same download. */
export function fetchBytes(url: string): Promise<ArrayBuffer> {
  let p = bytes.get(url);
  if (!p) {
    p = fetch(url, { credentials: 'omit' }).then((r) => {
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      return r.arrayBuffer();
    });
    p.catch(() => bytes.delete(url));
    bytes.set(url, p);
  }
  return p;
}

/** Loads and validates a hall manifest; every URL in it is made absolute (relative to the manifest). */
export function loadManifest(url: string): Promise<HallManifest> {
  let p = manifests.get(url);
  if (!p) {
    p = fetch(url, { credentials: 'omit' }).then(async (r) => {
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      const type = r.headers.get('content-type') ?? '';
      if (/text\/html/.test(type)) throw new Error(`No manifest at ${url}`); // single-page fallback, not JSON
      const m = parseManifest(await r.json());
      const abs = (f: SplatFile | undefined): SplatFile | undefined => f && ({
        ...f, url: resolveUrl(f.url, url), ...(f.fallback ? { fallback: { ...f.fallback, url: resolveUrl(f.fallback.url, url) } } : {}),
      });
      return { ...m, splats: { coarse: abs(m.splats.coarse)!, detail: abs(m.splats.detail), full: abs(m.splats.full) }, stills: m.stills?.map((s) => ({ ...s, url: resolveUrl(s.url, url) })) };
    });
    p.catch(() => manifests.delete(url));
    manifests.set(url, p);
  }
  return p;
}

/** True when the browser can gunzip SPZ (DecompressionStream). Otherwise the .splat fallback is used. */
export function canDecodeSpz(): boolean {
  return typeof (globalThis as { DecompressionStream?: unknown }).DecompressionStream === 'function';
}

/** The file to load for a level on this browser: SPZ, or its .splat fallback without DecompressionStream. */
export function pickFile(f: SplatFile | undefined): SplatFile | null {
  if (!f) return null;
  if (f.format === 'spz' && !canDecodeSpz()) return f.fallback && f.fallback.format === 'splat' ? f.fallback : null;
  return f;
}

/** Drops cached files (after the view closes, so a long session does not keep megabytes around). */
export function forgetHallFiles(keepManifests = true) {
  bytes.clear();
  warm?.worker.terminate();
  warm = undefined;
  if (!keepManifests) manifests.clear();
}

type PreparedHall = { manifest: HallManifest; worker: SplatWorker; coarse: ReturnType<SplatWorker['decodeUrl']> };
let warm: PreparedHall | undefined;

/** Transfer ownership of the predecoded first tier to the viewer, or create an on-demand worker. */
export function takePreparedHall(manifest: HallManifest): PreparedHall {
  if (warm?.manifest === manifest) {
    const ready = warm;
    warm = undefined;
    return ready;
  }
  return prepareHall(manifest);
}

function prepareHall(manifest: HallManifest): PreparedHall {
  const file = pickFile(manifest.splats.coarse);
  if (!file) throw new Error('No supported first-tier splat');
  const worker = createSplatWorker();
  const coarse = worker.decodeUrl('coarse', new URL(file.url, location.href).href, file.format, manifest.transform, hallMask(manifest), 400_000);
  return { manifest, worker, coarse };
}

export function hallMask(manifest: HallManifest) {
  return manifest.screen.mask === false ? null : { ...screenQuad(manifest.screen.corners), margin: manifest.screen.maskMargin ?? 0.12 };
}

/** Idle prefetch never fetches the tiers intended for an open viewer. */
export function prefetchHall(manifestUrl: string): void {
  loadManifest(manifestUrl).then((manifest) => {
    if (warm?.manifest === manifest) return;
    warm?.worker.terminate();
    const prepared = prepareHall(manifest);
    warm = prepared;
    prepared.coarse.then(() => performance.mark('tbz-realhall-prefetched')).catch(() => {
      if (warm === prepared) {
        warm = undefined;
        prepared.worker.terminate();
      }
    });
  }).catch(() => {});
}

/** Was this URL fetched (or is it being fetched)? For tests and the prefetch check. */
export function isFetched(url: string): boolean {
  return bytes.has(url);
}
