// B-009..B-012: live streams share one LISTEN connection, a busy or broken database answers 503 instead of
// hanging or crashing, health reports the database, JSON is compressed. Uses the test database (tbz_test).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { brotliDecompressSync } from 'node:zlib';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import { createPool } from '../src/db.ts';
import { seed } from '../src/seed.ts';
import { seatStatus } from '../src/inventory.ts';
import { SeatFeed } from '../src/live.ts';
import { buildServer } from '../src/server.ts';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://tbz:tbz-local-dev@127.0.0.1:55432/tbz_test';
const setup = createPool(url);
let showId = '';

before(async () => {
  await seed(setup, { showcase: 3, days: 2 });
  showId = (await setup.query(`select id from shows where starts_at > now() + interval '1 hour' order by starts_at limit 1`)).rows[0].id;
});
after(async () => { await setup.end(); });

async function freeSeat(): Promise<string> {
  return (await seatStatus(setup, showId)).filter((s) => s.status === 'free').map((s) => s.seat_key).sort()[0];
}

async function listen(app: ReturnType<typeof buildServer>): Promise<string> {
  await app.listen({ port: 0, host: '127.0.0.1' });
  return `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
}

/** Opens an SSE stream and resolves `next()` with the next `event: seats` message. */
async function openStream(base: string, id: string, signal: AbortSignal) {
  const res = await fetch(`${base}/v1/shows/${id}/stream`, { signal });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/event-stream');
  assert.equal(res.headers.get('content-encoding'), null, 'SSE is never compressed');
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  return {
    async next(timeoutMs = 3000): Promise<string> {
      const end = Date.now() + timeoutMs;
      for (;;) {
        const i = buffer.indexOf('event: seats');
        if (i >= 0) { const j = buffer.indexOf('\n\n', i); if (j >= 0) { const msg = buffer.slice(i, j); buffer = buffer.slice(j + 2); return msg; } }
        if (Date.now() > end) throw new Error('no seats event');
        const chunk = await Promise.race([reader.read(), new Promise<null>((r) => setTimeout(() => r(null), end - Date.now()))]);
        if (!chunk || chunk.done) throw new Error('stream ended or timed out');
        buffer += decoder.decode(chunk.value, { stream: true });
      }
    },
  };
}

test('B-009: 30 live viewers on a pool of 2 use no pool connection; reads and holds still answer; all get the event', async () => {
  const pool = createPool(url, { max: 2 });
  const app = buildServer(pool);
  const base = await listen(app);
  const ac = new AbortController();
  try {
    const streams = await Promise.all(Array.from({ length: 30 }, () => openStream(base, showId, ac.signal)));
    const t0 = Date.now();
    const seats = await fetch(`${base}/v1/shows/${showId}/seats`);
    assert.equal(seats.status, 200);
    const seat = await freeSeat();
    const hold = await fetch(`${base}/v1/holds`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ showId, seats: [seat] }) });
    assert.equal(hold.status, 201);
    assert.ok(Date.now() - t0 < 2000, 'reads and holds are not blocked by open streams');
    const events = await Promise.all(streams.map((s) => s.next()));
    for (const e of events) assert.match(e, new RegExp(showId));
    const health = await (await fetch(`${base}/health`)).json();
    assert.equal(health.live.clients, 30);
    assert.equal(health.live.state, 'ok');
    assert.ok(pool.totalCount <= 2);
    const h = await hold.json();
    await fetch(`${base}/v1/holds/${h.holdId}`, { method: 'DELETE', headers: { 'x-tbz-hold-token': h.token } });
  } finally {
    ac.abort();
    await app.close();
    await pool.end();
  }
});

test('B-009: over the per-process stream cap the API answers 503 busy with a message', async () => {
  const pool = createPool(url, { max: 2 });
  const feed = new SeatFeed(url, { maxClients: 2, log: () => {} });
  const app = buildServer(pool, { feed });
  const base = await listen(app);
  const ac = new AbortController();
  try {
    await openStream(base, showId, ac.signal);
    await openStream(base, showId, ac.signal);
    const third = await fetch(`${base}/v1/shows/${showId}/stream`);
    assert.equal(third.status, 503);
    assert.ok(third.headers.get('retry-after'));
    const body = await third.json();
    assert.equal(body.error, 'busy');
    assert.ok(body.message.length > 0);
  } finally {
    ac.abort();
    await app.close();
    await feed.close();
    await pool.end();
  }
});

test('B-009: the LISTEN connection reconnects after the database drops it and streams refresh', async () => {
  const pool = createPool(url, { max: 2 });
  const app = buildServer(pool);
  const base = await listen(app);
  const ac = new AbortController();
  try {
    const stream = await openStream(base, showId, ac.signal);
    await new Promise((r) => setTimeout(r, 300));
    const before = (await setup.query(`select pid from pg_stat_activity where query ilike 'listen seats%' and datname = current_database()`)).rows;
    assert.ok(before.length >= 1);
    await setup.query(`select pg_terminate_backend(pid) from pg_stat_activity where query ilike 'listen seats%' and datname = current_database()`);
    // After reconnecting the feed tells every stream to refetch (notifications sent while down are lost).
    assert.match(await stream.next(5000), new RegExp(showId));
    const health = await (await fetch(`${base}/health`)).json();
    assert.equal(health.live.state, 'ok');
  } finally {
    ac.abort();
    await app.close();
    await pool.end();
  }
});

test('B-010: a saturated pool answers 503 busy with Retry-After within the wait limit, not a hang', async () => {
  const pool = createPool(url, { max: 1, waitMs: 300 });
  const app = buildServer(pool);
  const held = await pool.connect();
  try {
    const t0 = Date.now();
    const res = await app.inject(`/v1/shows/${showId}/seats`);
    assert.ok(Date.now() - t0 < 1500);
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['retry-after'], '2');
    assert.equal(res.json().error, 'busy');
    assert.ok(res.json().message.length > 0);
  } finally {
    held.release();
    await app.close();
    await pool.end();
  }
});

test('B-010: a hold waiting on a locked seat gives up after the lock timeout with 503 busy', async () => {
  const pool = createPool(url, { max: 2, lockTimeoutMs: 300 });
  const app = buildServer(pool);
  const locker = new pg.Client({ connectionString: url });
  await locker.connect();
  const seat = await freeSeat();
  try {
    await locker.query('begin');
    await locker.query(`select 1 from show_seats where show_id = $1 and seat_key = $2 for update`, [showId, seat]);
    const t0 = Date.now();
    const res = await app.inject({ method: 'POST', url: '/v1/holds', payload: { showId, seats: [seat] } });
    assert.ok(Date.now() - t0 < 2000);
    assert.equal(res.statusCode, 503);
    assert.equal(res.json().error, 'busy');
  } finally {
    await locker.query('rollback');
    await locker.end();
    await app.close();
    await pool.end();
  }
});

test('B-011: terminated pool connections do not crash the process; health reports and the API recovers', async () => {
  const pool = createPool(url, { max: 3, onError: () => {} });
  const app = buildServer(pool);
  try {
    assert.equal((await app.inject('/health')).json().status, 'ok');
    // Warm idle connections and one checked out, then let PostgreSQL kill them all.
    await Promise.all([1, 2, 3].map(() => pool.query('select pg_sleep(0.05)')));
    const checkedOut = await pool.connect();
    await setup.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid() and application_name = '' and query not ilike 'listen%' and state = 'idle'`);
    await new Promise((r) => setTimeout(r, 200));
    checkedOut.release(new Error('test discards it'));
    const res = await app.inject(`/v1/shows/${showId}/seats`);
    assert.equal(res.statusCode, 200, 'new connections replace the dropped ones');
    const health = await app.inject('/health');
    assert.equal(health.statusCode, 200);
    assert.equal(health.json().db, 'ok');
  } finally {
    await app.close();
    await pool.end();
  }
});

test('B-011: health answers 503 degraded (not a hang or crash) when the database is unreachable', async () => {
  const pool = createPool('postgres://tbz:tbz-local-dev@127.0.0.1:1/none', { max: 2, waitMs: 500, onError: () => {} });
  const app = buildServer(pool);
  try {
    const t0 = Date.now();
    const res = await app.inject('/health');
    assert.ok(Date.now() - t0 < 5000);
    assert.equal(res.statusCode, 503);
    const body = res.json();
    assert.equal(body.status, 'degraded');
    assert.equal(body.db, 'down');
    assert.ok(body.message.length > 0);
    const seats = await app.inject(`/v1/shows/${showId}/seats`);
    assert.equal(seats.statusCode, 503);
    assert.equal(seats.json().error, 'busy');
  } finally {
    await app.close();
    await pool.end();
  }
});

test('B-012: show JSON is compressed with brotli or gzip; small answers are not', async () => {
  const pool = createPool(url, { max: 2 });
  const app = buildServer(pool);
  try {
    const plain = await app.inject({ url: `/v1/shows/${showId}`, headers: { 'accept-encoding': 'identity' } });
    const br = await app.inject({ url: `/v1/shows/${showId}`, headers: { 'accept-encoding': 'br, gzip' } });
    const gz = await app.inject({ url: `/v1/shows/${showId}`, headers: { 'accept-encoding': 'gzip' } });
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.equal(br.headers['content-encoding'], 'br');
    assert.equal(gz.headers['content-encoding'], 'gzip');
    assert.equal(br.headers['cache-control'], 'no-store');
    assert.ok(br.rawPayload.length < plain.rawPayload.length / 4, `brotli ${br.rawPayload.length} vs ${plain.rawPayload.length}`);
    assert.deepEqual(JSON.parse(brotliDecompressSync(br.rawPayload).toString()), plain.json());
    const health = await app.inject({ url: '/health', headers: { 'accept-encoding': 'br' } });
    assert.equal(health.headers['content-encoding'], undefined);
  } finally {
    await app.close();
    await pool.end();
  }
});
