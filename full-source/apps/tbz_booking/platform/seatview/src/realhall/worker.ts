// Web Worker for the Real Hall view: gunzips and decodes .spz/.splat, applies the manifest transform, masks the
// captured screen, packs splats for the GPU and sorts them by distance from the eye. Built from the source text of
// the self-contained functions in formats.ts (no separate worker file, so it works with Metro, under /tbz-app/ on
// WordPress and on any static host). Messages:
//   → { type: 'decode', id, bytes, format, transform, mask }   ← { type: 'decoded', id, count, masked, packed, ms }
//   → { type: 'sort', id, level, eye }                          ← { type: 'sorted', id, order, ms }
//   ← { type: 'error', id, message }
import { createGpuSort, type GpuSort } from './gpu-sort.ts';
import { decodeSplat, decodeSpz, prepareSplats, sortByDistance } from './formats.ts';

declare const self: { TBZ: Record<string, (...a: never[]) => unknown>; onmessage: (e: MessageEvent) => void; postMessage(m: unknown, t?: Transferable[]): void };

/** Runs inside the worker. Uses only self.TBZ.* and worker globals (property access survives minification). */
function workerMain() {
  const T = self.TBZ as unknown as {
    createGpuSort: typeof createGpuSort; decodeSpz: typeof decodeSpz; decodeSplat: typeof decodeSplat; prepareSplats: typeof prepareSplats; sortByDistance: typeof sortByDistance;
  };
  let gpu: GpuSort | null = null;
  let preparingGpu = false;
  const centers: Record<string, { c: Float32Array; n: number }> = {};
  const gunzip = (bytes: ArrayBuffer): Promise<ArrayBuffer> => {
    const DS = (self as unknown as { DecompressionStream?: new (f: string) => TransformStream }).DecompressionStream;
    if (!DS) return Promise.reject(new Error('DecompressionStream is not available'));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DS('gzip'))).arrayBuffer();
  };
  self.onmessage = function (e: MessageEvent) {
    const m = e.data;
    const t0 = performance.now();
    const fail = function (err: unknown) { self.postMessage({ type: 'error', id: m.id, message: String((err as Error)?.message || err) }); };
    if (m.type === 'decode') {
      const download: Promise<ArrayBuffer> = m.url ? fetch(m.url, { credentials: 'omit' }).then((reply) => {
        if (!reply.ok) throw new Error('Unable to fetch splat: ' + reply.status);
        if (m.maxBytes && Number(reply.headers.get('content-length')) > m.maxBytes) throw new Error('Splat tier is over budget');
        return reply.arrayBuffer().then((data) => {
          if (m.maxBytes && data.byteLength > m.maxBytes) throw new Error('Splat tier is over budget');
          return data;
        });
      }) : Promise.resolve(m.bytes);
      const raw = m.format === 'spz' ? download.then(gunzip) : download;
      raw.then(function (buf) {
        const data = m.format === 'spz' ? T.decodeSpz(new Uint8Array(buf)) : T.decodeSplat(new Uint8Array(buf));
        const p = T.prepareSplats(data, { transform: m.transform, mask: m.mask });
        centers[m.level] = { c: p.centers, n: p.count };
        const packed = p.packed;
        self.postMessage({ type: 'decoded', id: m.id, level: m.level, count: p.count, masked: p.masked, packed: packed, ms: performance.now() - t0 }, [packed.buffer]);
      }).catch(fail);
    } else if (m.type === 'sort') {
      const sort = async () => {
        const s = centers[m.level];
        if (!s) throw new Error('nothing decoded for ' + m.level);
        const fallback = () => T.sortByDistance(s.c, s.n, m.eye, m.direction);
        let order: Float32Array;
        if (m.direction && s.n >= 50_000) {
          if (!preparingGpu) {
            preparingGpu = true;
            T.createGpuSort().then((sorter) => { gpu = sorter; }).catch(() => {});
          }
          order = gpu ? await gpu(s.c, m.direction).catch(() => { gpu = null; return fallback(); }) : fallback();
        } else order = fallback();
        self.postMessage({ type: 'sorted', id: m.id, level: m.level, order: order, ms: performance.now() - t0 }, [order.buffer]);
      };
      sort().catch(fail);
    } else if (m.type === 'drop') {
      delete centers[m.level];
    }
  };
}

/** Worker script text (exported for a size check in tests). */
export function workerSource(): string {
  return `self.TBZ={createGpuSort:(${createGpuSort.toString()}),decodeSpz:(${decodeSpz.toString()}),decodeSplat:(${decodeSplat.toString()}),prepareSplats:(${prepareSplats.toString()}),sortByDistance:(${sortByDistance.toString()})};(${workerMain.toString()})();`;
}

export interface SplatWorker {
  decode(level: string, bytes: ArrayBuffer, format: 'spz' | 'splat', transform: number[], mask: unknown): Promise<{ count: number; masked: number; packed: Uint32Array; ms: number }>;
  decodeUrl(level: string, url: string, format: 'spz' | 'splat', transform: number[], mask: unknown, maxBytes: number): ReturnType<SplatWorker['decode']>;
  sort(level: string, eye: number[], direction?: number[]): Promise<{ order: Float32Array; ms: number }>;
  drop(level: string): void;
  terminate(): void;
}

export function createSplatWorker(): SplatWorker {
  const url = URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' }));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  let next = 1;
  const pending = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    if (m.type === 'error') p.reject(new Error(m.message));
    else p.resolve(m as never);
  };
  worker.onerror = (e) => {
    e.preventDefault?.();
    for (const p of pending.values()) p.reject(new Error('Splat worker failed'));
    pending.clear();
  };
  const call = <R>(msg: Record<string, unknown>, transfer: Transferable[] = []) => new Promise<R>((resolve, reject) => {
    const id = next++;
    pending.set(id, { resolve: resolve as (v: never) => void, reject });
    worker.postMessage({ ...msg, id }, transfer);
  });
  return {
    decode: (level, bytes, format, transform, mask) => call({ type: 'decode', level, bytes, format, transform, mask }, [bytes]),
    decodeUrl: (level, url, format, transform, mask, maxBytes) => call({ type: 'decode', level, url, format, transform, mask, maxBytes }),
    sort: (level, eye, direction) => call({ type: 'sort', level, eye, direction }),
    drop: (level) => worker.postMessage({ type: 'drop', level }),
    terminate() {
      worker.terminate();
      for (const p of pending.values()) p.reject(new Error('closed'));
      pending.clear();
    },
  };
}
