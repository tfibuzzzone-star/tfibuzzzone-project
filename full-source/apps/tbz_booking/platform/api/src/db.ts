import pg from 'pg';

export const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://tbz:tbz-local-dev@127.0.0.1:55432/tbz';

export interface PoolOptions {
  /** Pool size (DB_POOL_MAX, default 20). */
  max?: number;
  /** How long a request may wait for a free connection before it fails with 503 busy (DB_POOL_WAIT_MS, default 3000). */
  waitMs?: number;
  /** Server-side statement timeout; 0 = none (DB_STATEMENT_TIMEOUT_MS, default 5000). */
  statementTimeoutMs?: number;
  /** Server-side wait for a row lock; 0 = none (DB_LOCK_TIMEOUT_MS, default 2000). */
  lockTimeoutMs?: number;
  /** Called for errors on idle or checked-out connections (database restart, failover, admin terminate). */
  onError?: (error: Error) => void;
}

const envNumber = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && process.env[name] !== '' && process.env[name] !== undefined ? v : fallback;
};

/** Options for one-off scripts (seed, migrate): no statement or lock timeouts. */
export const SCRIPT_POOL: PoolOptions = { statementTimeoutMs: 0, lockTimeoutMs: 0 };

/**
 * Creates the connection pool. Requests never hang: waiting for a connection, a statement and a row lock are all
 * bounded (B-010), and a connection dropped by PostgreSQL is logged and discarded instead of crashing the process (B-011).
 */
export function createPool(url = DATABASE_URL, opts: PoolOptions = {}): pg.Pool {
  const statementTimeout = opts.statementTimeoutMs ?? envNumber('DB_STATEMENT_TIMEOUT_MS', 5000);
  const lockTimeout = opts.lockTimeoutMs ?? envNumber('DB_LOCK_TIMEOUT_MS', 2000);
  const pool = new pg.Pool({
    connectionString: url,
    max: opts.max ?? envNumber('DB_POOL_MAX', 20),
    connectionTimeoutMillis: opts.waitMs ?? envNumber('DB_POOL_WAIT_MS', 3000),
    ...(statementTimeout > 0 ? { statement_timeout: statementTimeout } : {}),
    ...(lockTimeout > 0 ? { lock_timeout: lockTimeout } : {}),
    ...(statementTimeout > 0 ? { idle_in_transaction_session_timeout: Math.max(statementTimeout * 2, 10000) } : {}),
  });
  const onError = opts.onError ?? ((error: Error) => console.warn(`[db] connection error: ${error.message}`));
  // Idle clients: pg-pool emits 'error' on the pool. Without a listener Node treats it as unhandled and exits.
  pool.on('error', onError);
  // Checked-out clients: pg-pool removes its idle listener while a client is in use, so a connection terminated
  // between two queries of a transaction would also emit an unhandled 'error'. Keep a permanent listener.
  pool.on('connect', (client) => { client.on('error', onError); });
  return pool;
}

/** True for errors that mean the connection itself is unusable (it must not go back into the pool). */
export function isConnectionError(error: unknown): boolean {
  const code = (error as { code?: string }).code ?? '';
  return code.startsWith('08') || code === '57P01' || code === '57P02' || code === '57P03' || code === 'ECONNRESET' || code === 'ECONNREFUSED' || code === 'EPIPE'
    || /Connection terminated|not queryable/i.test((error as Error)?.message ?? '');
}

/** Runs fn inside a transaction, retrying on serialization failures and deadlocks. */
export async function tx<T>(pool: pg.Pool, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const client = await pool.connect();
    let broken: Error | undefined;
    try {
      await client.query('begin');
      const result = await fn(client);
      await client.query('commit');
      return result;
    } catch (error) {
      if (isConnectionError(error)) broken = error as Error;
      else await client.query('rollback').catch((e) => { broken = e; });
      const code = (error as { code?: string }).code;
      if ((code === '40001' || code === '40P01') && attempt < 4) continue;
      throw error;
    } finally {
      // Releasing with an error destroys the client instead of returning a dead connection to the pool.
      client.release(broken);
    }
  }
}
