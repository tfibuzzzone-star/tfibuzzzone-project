// Thin client for the TBZ API.
// Base URL: window.TBZ_CONFIG.apiUrl at runtime when present (the WordPress plugin injects it), otherwise
// EXPO_PUBLIC_API_URL at build time, otherwise the local dev API.
//
// window.TBZ_CONFIG = { apiUrl, live: 'sse' | 'poll', pollMs }
//   apiUrl  versioned API root without the /v1 prefix, e.g. "/wp-json/tbz/v2" or "/?rest_route=/tbz/v2".
//           Paths like "/v1/shows/x" are sent to apiUrl + "/shows/x".
//   live    'sse' uses the server-sent events stream; 'poll' (WordPress, no long-running PHP workers) refetches
//           seat status every pollMs (default 5000) while the page is visible.
import { bootData, bootPending } from './boot';

type LiveMode = 'sse' | 'poll';
interface RuntimeConfig { apiUrl?: string; live?: LiveMode; pollMs?: number }

const runtime: RuntimeConfig | undefined = typeof window !== 'undefined' ? (window as any).TBZ_CONFIG : undefined;
const RUNTIME_BASE = runtime?.apiUrl ? runtime.apiUrl.replace(/\/$/, '') : undefined;

export const API_URL = (RUNTIME_BASE ?? process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787').replace(/\/$/, '');
export const LIVE: LiveMode = runtime?.live === 'poll' ? 'poll' : 'sse';
export const POLL_MS = Math.max(1000, Number(runtime?.pollMs) || 5000);

/** Full URL for an API path such as "/v1/theatres?q=ravi". */
export function apiUrl(path: string): string {
  if (!RUNTIME_BASE) return API_URL + path;
  const rest = path.replace(/^\/v1(?=\/|$)/, '');
  const q = rest.indexOf('?');
  const pathname = q < 0 ? rest : rest.slice(0, q);
  const query = q < 0 ? '' : rest.slice(q + 1);
  // A base with its own query string (WordPress plain permalinks: "/?rest_route=/tbz/v2") takes "&" for parameters.
  if (RUNTIME_BASE.includes('?')) return RUNTIME_BASE + pathname + (query ? '&' + query : '');
  return RUNTIME_BASE + pathname + (query ? '?' + query : '');
}

/**
 * Subscribe to seat changes for a show. Calls onChange whenever seat status may have changed.
 * Uses the SSE stream, or polling when TBZ_CONFIG.live is 'poll' or EventSource is missing. Returns a stop function.
 */
export function subscribeSeats(showId: string, onChange: () => void): () => void {
  const ES = (globalThis as any).EventSource;
  if (!ES) {
    const h = setInterval(onChange, POLL_MS);
    return () => clearInterval(h);
  }
  // While the stream is down (an error, or 503 "busy" when the server has too many live viewers: B-009), seat status
  // is polled every POLL_MS instead, and the stream is tried again after 30 s if the browser gave up on it.
  let es: any;
  let poll: ReturnType<typeof setInterval> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const startPoll = () => { if (!poll) poll = setInterval(onChange, POLL_MS); };
  const stopPoll = () => { if (poll) { clearInterval(poll); poll = undefined; } };
  const open = () => {
    es = new ES(`${API_URL}/v1/shows/${showId}/stream`);
    es.addEventListener('seats', onChange);
    es.addEventListener('open', () => { if (poll) { stopPoll(); onChange(); } });
    es.addEventListener('error', () => {
      startPoll();
      if (es.readyState === 2 && !stopped && !retry) retry = setTimeout(() => { retry = undefined; if (!stopped) open(); }, 30_000);
    });
  };
  open();
  return () => { stopped = true; es?.close(); stopPoll(); if (retry) clearTimeout(retry); };
}

// Runtime configuration also adapts code that opens `${API_URL}/v1/shows/<id>/stream` with EventSource directly:
// with live 'poll' the stream becomes a timer that emits a 'seats' event every POLL_MS while the page is visible;
// with live 'sse' the URL is mapped onto apiUrl.
if (runtime && typeof window !== 'undefined') {
  const Native = (window as any).EventSource;
  class PollingEventSource extends EventTarget {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSED = 2;
    url: string;
    readyState = 1;
    withCredentials = false;
    onopen: ((e: Event) => void) | null = null;
    onmessage: ((e: MessageEvent) => void) | null = null;
    onerror: ((e: Event) => void) | null = null;
    private timer: ReturnType<typeof setInterval>;
    constructor(url: string) {
      super();
      this.url = url;
      this.timer = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        const data = JSON.stringify({ at: Date.now(), poll: true });
        this.dispatchEvent(new MessageEvent('seats', { data }));
      }, POLL_MS);
    }
    close() { clearInterval(this.timer); this.readyState = 2; }
  }
  const prefix = `${API_URL}/v1/`;
  (window as any).EventSource = LIVE === 'poll' || !Native
    ? PollingEventSource
    : class extends Native { constructor(url: string, init?: EventSourceInit) { super(url.startsWith(prefix) ? apiUrl(url.slice(API_URL.length)) : url, init); } };
}

export class ApiError extends Error {
  status: number;
  code: string;
  detail?: any;
  /** Seconds from the Retry-After header, when the server sent one. */
  retryAfter?: number;
  constructor(status: number, code: string, message: string, detail?: any) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

/** Busy answers (503 "busy" with Retry-After, B-010) are retried this many times before the screen shows them. */
const BUSY_RETRIES = 2;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function api<T>(path: string, init?: { method?: string; body?: unknown; headers?: Record<string, string> }): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await apiOnce<T>(path, init);
    } catch (e) {
      // 503 busy means the server did nothing (no hold, no booking), so any request may be sent again: wait as long as
      // Retry-After asks (at most 5 s), then retry. When the retries run out the error goes to the screen's recovery UI.
      const err = e as ApiError;
      if (!(err instanceof ApiError) || err.status !== 503 || err.code !== 'busy' || attempt >= BUSY_RETRIES) throw e;
      await sleep(Math.min(5000, Math.max(500, (err.retryAfter ?? 1) * 1000)));
    }
  }
}

async function apiOnce<T>(path: string, init?: { method?: string; body?: unknown; headers?: Record<string, string> }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method: init?.method ?? (init?.body ? 'POST' : 'GET'),
      headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
      body: init?.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network', 'You seem to be offline. Check your connection and try again.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new ApiError(res.status, data.error ?? 'error', data.message ?? 'Something went wrong. Please try again.', data.detail);
    const after = Number(res.headers.get('Retry-After'));
    if (Number.isFinite(after) && after >= 0) err.retryAfter = after;
    throw err;
  }
  return data as T;
}

// Read cache and prefetch (GOAL target 3): screens read through cachedApi, and the screen before them calls
// prefetch for the data the next screen needs, so the next screen usually renders without waiting for the network.
// Entries live for CACHE_MS; failed requests are dropped so a retry goes to the network again.
const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; promise: Promise<unknown>; value?: unknown }>();

/** GET through the cache: a fresh cached response (or the request already on its way) is reused. */
export function cachedApi<T>(path: string, maxAgeMs = CACHE_MS): Promise<T> {
  const hit = cache.get(path) ?? fromBoot(path);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.promise as Promise<T>;
  const entry: { at: number; promise: Promise<unknown>; value?: unknown } = { at: Date.now(), promise: Promise.resolve() };
  entry.promise = api<T>(path).then((v) => { entry.value = v; return v; }, (e) => { if (cache.get(path) === entry) cache.delete(path); throw e; });
  cache.set(path, entry);
  return entry.promise as Promise<T>;
}

/**
 * The boot shell (src/web/boot.js) may already have asked for this path before the bundle loaded: reuse its answer
 * or its request instead of asking again (G-03 B-013). Moved into the cache once.
 */
function fromBoot(path: string): { at: number; promise: Promise<unknown>; value?: unknown } | undefined {
  const done = bootData(path);
  const pending = done ? undefined : bootPending(path);
  if (!done && !pending) return undefined;
  const entry: { at: number; promise: Promise<unknown>; value?: unknown } = done
    ? { at: done.at, promise: Promise.resolve(done.value), value: done.value }
    : { at: Date.now(), promise: Promise.resolve() };
  if (pending) {
    // A failed boot request is asked again here, so the screen gets a real ApiError (status, code) to explain.
    const keep = (v: unknown) => { entry.value = v; return v; };
    entry.promise = pending.then(keep, () => api(path).then(keep, (e) => { if (cache.get(path) === entry) cache.delete(path); throw e; }));
  }
  cache.set(path, entry);
  return entry;
}

/** Starts loading a GET path in the background (errors are ignored here and surface when the screen reads it). */
export function prefetch(path: string): void { cachedApi(path).catch(() => {}); }

/** A response that has already arrived, for rendering the next screen on its first frame. */
export function peek<T>(path: string): T | undefined {
  const hit = cache.get(path) ?? fromBoot(path);
  return hit && Date.now() - hit.at < CACHE_MS ? (hit.value as T | undefined) : undefined;
}

/**
 * Warm start (G-03): called once when the app shell loads, before the home screen's own code has arrived, so the
 * film list and the featured film's shows are already on their way (saves one round of the load waterfall).
 */
export function warmStart(): void {
  cachedApi<{ movies: { id: string }[] }>('/v1/movies').then((r) => { if (r.movies[0]) prefetch(`/v1/movies/${r.movies[0].id}`); }).catch(() => {});
}

/** Forget cached responses (all, or those whose path starts with prefix). */
export function invalidate(prefix = ''): void { for (const k of [...cache.keys()]) if (k.startsWith(prefix)) cache.delete(k); }

export interface Movie {
  id: string; title: string; title_te?: string; language: string; certificate?: string; runtime_min?: number;
  genres: string[]; synopsis?: string; demo: boolean; upcoming_shows?: number; poster_url?: string | null;
}
export interface MovieShow { id: string; starts_at: string; language: string; format: string; screen: string; theatre_id: string; theatre: string; locality: string; district: string; capacity: number; free: number }
export interface TheatreSummary { id: string; name: string; locality: string; district: string; state: string; screens: number; has_shows: boolean; demo: boolean; address?: string; pin?: string }
