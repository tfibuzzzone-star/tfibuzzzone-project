// Big-release rush load test: many customers try to hold overlapping seats of one show at the same moment.
// Passes only when no seat is ever held or booked twice and every response is 201 (won) or 409 (seat taken).
//
// Usage (from platform/): npm run test:load
//   By default it starts its own seeded API on port 8799 with database tbz_load.
//   LOAD_REQUESTS=500      concurrent hold requests in the rush (default 500)
//   LOAD_SEATS=12          size of the contested seat block (default 12)
//   LOAD_READS=2000        seat-map reads in the read phase (default 2000, concurrency 200)
//   LOAD_API_URL / LOAD_DATABASE_URL   test an API that is already running (both required together)
// Results are printed and written to load/results/rush-<timestamp>.json.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { ensureDatabase, waitForHttp } from '../e2e/support/db.mjs';

const REQUESTS = Number(process.env.LOAD_REQUESTS ?? 500);
const SEATS = Number(process.env.LOAD_SEATS ?? 12);
const READS = Number(process.env.LOAD_READS ?? 2000);
const here = fileURLToPath(new URL('.', import.meta.url));

let api = process.env.LOAD_API_URL;
let dbUrl = process.env.LOAD_DATABASE_URL;
let child;
if (!api) {
  const port = Number(process.env.LOAD_API_PORT ?? 8799);
  dbUrl = await ensureDatabase('tbz_load');
  child = spawn(process.execPath, [`${here}../e2e/support/start-api.mjs`, String(port), 'tbz_load'], { stdio: ['ignore', 'ignore', 'inherit'] });
  api = `http://127.0.0.1:${port}`;
  await waitForHttp(`${api}/health`, 120_000);
} else if (!dbUrl) {
  throw new Error('LOAD_DATABASE_URL is required with LOAD_API_URL');
}

const pool = new pg.Pool({ connectionString: dbUrl, max: 2 });
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? 0;
};

/** Runs tasks with at most `concurrency` in flight; returns per-request status and latency. */
async function burst(tasks, concurrency) {
  const results = new Array(tasks.length);
  let next = 0;
  const start = performance.now();
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
    while (next < tasks.length) {
      const i = next++;
      const t0 = performance.now();
      try {
        const res = await tasks[i]();
        results[i] = { status: res.status, ms: performance.now() - t0, body: res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text() };
      } catch (error) {
        results[i] = { status: 0, ms: performance.now() - t0, body: String(error) };
      }
    }
  }));
  const seconds = (performance.now() - start) / 1000;
  const ms = results.map((r) => r.ms);
  return { results, seconds, rps: results.length / seconds, p50: percentile(ms, 50), p95: percentile(ms, 95), max: Math.max(...ms) };
}

const fmt = (b) => `${b.results.length} requests in ${b.seconds.toFixed(2)} s · ${b.rps.toFixed(0)} req/s · p50 ${b.p50.toFixed(0)} ms · p95 ${b.p95.toFixed(0)} ms · max ${b.max.toFixed(0)} ms`;

try {
  const show = (await pool.query(`select id from shows where starts_at > now() + interval '1 hour' order by starts_at, id limit 1`)).rows[0];
  check(show, 'no future show found in the database');
  const free = (await pool.query(`select seat_key from show_seats where show_id = $1 and status = 'free' order by seat_key limit $2`, [show.id, SEATS])).rows.map((r) => r.seat_key);
  check(free.length === SEATS, `expected ${SEATS} free seats, found ${free.length}`);

  // Phase 1: the rush. Request i wants 1–4 consecutive seats from the contested block, overlapping heavily.
  const wants = Array.from({ length: REQUESTS }, (_, i) => {
    const size = 1 + (i % 4);
    const startAt = (i * 7) % (free.length - size + 1);
    return free.slice(startAt, startAt + size);
  });
  const post = (seats) => () => fetch(`${api}/v1/holds`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ showId: show.id, seats }) });
  const rush = await burst(wants.map(post), REQUESTS);
  const won = rush.results.filter((r) => r.status === 201);
  const lost = rush.results.filter((r) => r.status === 409);
  const other = rush.results.filter((r) => r.status !== 201 && r.status !== 409);
  check(other.length === 0, `${other.length} responses were neither 201 nor 409, e.g. ${JSON.stringify(other[0])}`);
  check(won.length >= 1, 'nobody won a hold');

  const heldSeats = won.flatMap((r) => r.body.seats);
  check(new Set(heldSeats).size === heldSeats.length, 'a seat was given to two successful holds');

  // Phase 2: every winner confirms at once.
  const confirm = await burst(won.map((r) => () => fetch(`${api}/v1/holds/${r.body.holdId}/confirm`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: r.body.token }),
  })), won.length);
  check(confirm.results.every((r) => r.status === 200), 'a winning hold could not be confirmed');

  // Phase 3: crowd refreshing the seat map.
  const reads = await burst(Array.from({ length: READS }, () => () => fetch(`${api}/v1/shows/${show.id}/seats`)), 200);
  check(reads.results.every((r) => r.status === 200), 'a seat-map read failed');

  // Database truth: no seat in two bookings, database matches the API winners exactly.
  const dup = await pool.query(
    `select seat_key, count(*)::int n from bookings, unnest(seat_keys) seat_key where show_id = $1 group by seat_key having count(*) > 1`, [show.id]);
  check(dup.rowCount === 0, `double-booked seats: ${JSON.stringify(dup.rows)}`);
  const booked = (await pool.query(`select seat_key from show_seats where show_id = $1 and status = 'booked' and seat_key = any($2)`, [show.id, free])).rows.map((r) => r.seat_key).sort();
  check(JSON.stringify(booked) === JSON.stringify([...heldSeats].sort()), `database booked seats ${booked} differ from API winners ${[...heldSeats].sort()}`);
  const bookingSeats = (await pool.query(`select seat_key from bookings, unnest(seat_keys) seat_key where show_id = $1 and seat_key = any($2)`, [show.id, free])).rows.length;
  check(bookingSeats === heldSeats.length, `bookings hold ${bookingSeats} seats, expected ${heldSeats.length}`);

  const report = {
    at: new Date().toISOString(), api, show: show.id, contestedSeats: free.length,
    rush: { requests: REQUESTS, won: won.length, conflicts: lost.length, other: other.length, seatsBooked: heldSeats.length, rps: rush.rps, p50: rush.p50, p95: rush.p95, max: rush.max },
    confirm: { requests: confirm.results.length, rps: confirm.rps, p95: confirm.p95 },
    reads: { requests: READS, rps: reads.rps, p50: reads.p50, p95: reads.p95 },
    doubleBookedSeats: dup.rowCount, failures,
  };
  console.log(`Rush:    ${fmt(rush)}`);
  console.log(`         ${won.length} holds won (${heldSeats.length} of ${free.length} contested seats), ${lost.length} told "seat taken", ${other.length} errors`);
  console.log(`Confirm: ${fmt(confirm)}`);
  console.log(`Reads:   ${fmt(reads)}`);
  console.log(`Double-booked seats: ${dup.rowCount}`);
  mkdirSync(`${here}results`, { recursive: true });
  writeFileSync(`${here}results/rush-${report.at.replace(/[:.]/g, '-')}.json`, JSON.stringify(report, null, 2));
} catch (error) {
  failures.push(String(error?.stack ?? error));
} finally {
  await pool.end();
  child?.kill('SIGTERM');
}

if (failures.length) {
  console.error(`LOAD TEST FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('LOAD TEST PASSED: zero double bookings.');
