// Live seat updates (B-009). One dedicated LISTEN connection per process, outside the request pool, fans
// `pg_notify('seats', showId)` out to every open SSE stream in memory. A stream therefore costs no database
// connection, so any number of customers can keep a seat map open without starving holds and seat reads.
// If the LISTEN connection drops (database restart, failover, admin terminate) it reconnects with backoff and
// then tells every open stream to refetch, because notifications sent while it was down are lost.
import pg from 'pg';

export type FeedState = 'idle' | 'connecting' | 'ok' | 'down';
type Subscriber = (showId: string) => void;

export interface SeatFeedOptions {
  /** Most SSE streams one process serves at once (SSE_MAX_CLIENTS, default 5000). Over it the API answers 503. */
  maxClients?: number;
  log?: (msg: string) => void;
}

export class SeatFeed {
  readonly url: string;
  readonly maxClients: number;
  state: FeedState = 'idle';
  lastError: string | undefined;
  reconnects = 0;
  private client: pg.Client | null = null;
  private readonly byShow = new Map<string, Set<Subscriber>>();
  private clients = 0;
  private retryTimer: NodeJS.Timeout | null = null;
  private backoffMs = 250;
  private closed = false;
  private readonly log: (msg: string) => void;

  constructor(url: string, opts: SeatFeedOptions = {}) {
    this.url = url;
    this.maxClients = opts.maxClients ?? Number(process.env.SSE_MAX_CLIENTS ?? 5000);
    this.log = opts.log ?? ((msg) => console.warn(`[live] ${msg}`));
  }

  get size(): number { return this.clients; }
  get full(): boolean { return this.clients >= this.maxClients; }

  /** Registers a stream for one show. Returns the unsubscribe function. Starts the LISTEN connection lazily. */
  subscribe(showId: string, fn: Subscriber): () => void {
    let set = this.byShow.get(showId);
    if (!set) this.byShow.set(showId, (set = new Set()));
    set.add(fn);
    this.clients++;
    if (this.state === 'idle') void this.connect();
    let done = false;
    return () => {
      if (done) return;
      done = true;
      this.clients--;
      set.delete(fn);
      if (!set.size) this.byShow.delete(showId);
    };
  }

  /** Delivers a change for one show to its streams (also used by tests). */
  publish(showId: string): void {
    const set = this.byShow.get(showId);
    if (!set) return;
    for (const fn of set) {
      try { fn(showId); } catch { /* a broken stream must not stop the others */ }
    }
  }

  private publishAll(): void {
    for (const showId of [...this.byShow.keys()]) this.publish(showId);
  }

  private async connect(): Promise<void> {
    if (this.closed) return;
    this.state = 'connecting';
    const client = new pg.Client({ connectionString: this.url, connectionTimeoutMillis: 3000, keepAlive: true });
    let failed = false;
    const fail = (error: Error) => {
      if (failed) return;
      failed = true;
      this.lastError = error.message;
      if (this.client === client) this.client = null;
      client.removeAllListeners('notification');
      client.end().catch(() => {});
      if (this.closed) return;
      this.state = 'down';
      this.scheduleReconnect();
    };
    client.on('error', fail);
    client.on('end', () => fail(new Error('LISTEN connection ended')));
    client.on('notification', (msg) => { if (msg.channel === 'seats' && msg.payload) this.publish(msg.payload); });
    try {
      await client.connect();
      await client.query('listen seats');
    } catch (error) {
      fail(error as Error);
      return;
    }
    if (failed || this.closed) { client.end().catch(() => {}); return; }
    const wasReconnect = this.reconnects > 0 || this.lastError !== undefined;
    this.client = client;
    this.state = 'ok';
    this.backoffMs = 250;
    if (wasReconnect) {
      this.log('LISTEN connection restored; asking open seat maps to refresh');
      this.publishAll();
    }
  }

  private scheduleReconnect(): void {
    if (this.retryTimer || this.closed) return;
    const delay = Math.round(this.backoffMs * (0.75 + Math.random() * 0.5));
    this.backoffMs = Math.min(this.backoffMs * 2, 10_000);
    this.log(`LISTEN connection down (${this.lastError}); reconnecting in ${delay} ms`);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.reconnects++;
      void this.connect();
    }, delay);
    this.retryTimer.unref();
  }

  /** Round trip on the LISTEN connection (not the pool), so health works even when the pool is saturated. */
  async ping(timeoutMs = 1500): Promise<boolean> {
    const client = this.client;
    if (!client || this.state !== 'ok') return false;
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        client.query('select 1').then(() => true, () => false),
        new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), timeoutMs); }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const client = this.client;
    this.client = null;
    this.state = 'idle';
    if (client) {
      client.removeAllListeners('end');
      client.removeAllListeners('error');
      client.on('error', () => {});
      await client.end().catch(() => {});
    }
  }
}
