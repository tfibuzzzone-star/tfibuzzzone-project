// G-04 graceful degradation (docs/GOAL.md: "redundancy, graceful degradation"). When the database cannot serve,
// the API must answer quickly with 503 and a plain message (the app shows "busy, try again") and must not crash or
// hang; when the database recovers, the API must serve again without a restart.
//
// Scenarios (each on a fresh seeded API, port 8823, database tbz_degrade):
//   A. Live viewers exhaust the pool: DEGRADE_VIEWERS (default 25, more than the API's DB_POOL_MAX of 20) clients
//      keep the seat-map live stream (SSE) open, as customers do on the seat page; then probes.
//   B. Pool saturated by slow transactions: another session locks one show's seats; 25 holds on that show queue up
//      and take every pool connection; then probes against a different show.
//   C. Database refuses connections: ALLOW_CONNECTIONS false + existing API connections terminated; then probes;
//      then the database is allowed again and recovery is checked.
// Probes: GET /health, GET /v1/shows/<other>/seats, POST /v1/holds on another show, each with a 10 s client timeout.
// Graceful = every probe answered within DEGRADE_GRACE_MS (5000) with 2xx/4xx or 503 + message, the API process
// is still alive, and after the fault clears a hold succeeds again within 30 s.
//
// Usage (from platform/): npm run test:load:degrade. Exits 1 on any non-graceful scenario unless DEGRADE_STRICT=0
// (CI runs it strict in the `perf` job since B-009..B-012 — see docs/evidence/2026-12-06-G-04-scale.md).
import { mkdirSync, writeFileSync } from 'node:fs';
import pg from 'pg';
import { PG_BASE } from '../e2e/support/db.mjs';
import { agent, call, machine, resultsDir, startApi } from './support.mjs';

const PORT = Number(process.env.DEGRADE_API_PORT ?? 8823);
const DB = 'tbz_degrade';
const GRACE = Number(process.env.DEGRADE_GRACE_MS ?? 5000);
const VIEWERS = Number(process.env.DEGRADE_VIEWERS ?? 25);
const STRICT = process.env.DEGRADE_STRICT !== '0';
const http = agent(500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const scenarios = [];

async function context(server) {
  const db = new pg.Client({ connectionString: server.dbUrl });
  await db.connect();
  const shows = (await db.query(`select s.id, array_agg(ss.seat_key order by ss.seat_key) seats from shows s join show_seats ss on ss.show_id = s.id
      where s.starts_at > now() + interval '2 hours' and ss.status = 'free' group by s.id order by s.id limit 3`)).rows;
  await db.end();
  return shows;
}

async function probe(server, other, seat) {
  const opts = { timeoutMs: 10_000 };
  const results = {
    health: await call(http, 'GET', `${server.api}/health`, opts),
    seats: await call(http, 'GET', `${server.api}/v1/shows/${other.id}/seats`, opts),
    hold: await call(http, 'POST', `${server.api}/v1/holds`, { ...opts, body: { showId: other.id, seats: [seat] } }),
  };
  const out = {};
  for (const [name, r] of Object.entries(results)) {
    const graceful = r.status !== 0 && r.ms <= GRACE && (r.status < 500 || (r.status === 503 && typeof r.body?.message === 'string'));
    out[name] = { status: r.status, ms: Math.round(r.ms), message: r.body?.message ?? (r.status === 0 ? `no answer: ${r.body}` : undefined), graceful };
  }
  return out;
}

async function recovered(server, other, seat) {
  const end = Date.now() + 30_000;
  while (Date.now() < end) {
    const r = await call(http, 'POST', `${server.api}/v1/holds`, { body: { showId: other.id, seats: [seat] }, timeoutMs: 5000 });
    if (r.status === 201) return { ok: true, afterMs: 30_000 - (end - Date.now()) };
    await sleep(500);
  }
  return { ok: false };
}

async function scenario(name, fault) {
  const server = await startApi({ port: PORT, database: DB });
  let exited = null;
  server.child?.on('exit', (code, signal) => { exited = { code, signal }; });
  const shows = await context(server);
  const result = { name };
  try {
    const clear = await fault(server, shows);
    result.probes = await probe(server, shows[1], shows[1].seats[0]);
    await sleep(500);
    result.crashed = exited && !exited.signal ? exited : null;
    await clear();
    result.recovery = result.crashed ? { ok: false, reason: 'API process exited' } : await recovered(server, shows[2], shows[2].seats[0]);
    // The API might crash only once the fault clears (for example on a terminated idle connection).
    if (!result.crashed && exited) result.crashed = exited;
  } catch (error) {
    result.error = String(error?.stack ?? error);
  } finally {
    server.stop();
    await sleep(1000);
  }
  result.graceful = !result.error && !result.crashed && Object.values(result.probes ?? {}).every((p) => p.graceful) && !!result.recovery?.ok;
  scenarios.push(result);
  console.log(`${result.graceful ? 'GRACEFUL' : 'NOT GRACEFUL'}  ${name}`);
  for (const [k, p] of Object.entries(result.probes ?? {})) console.log(`    ${k.padEnd(6)} ${String(p.status).padEnd(3)} in ${p.ms} ms ${p.message ? `· ${p.message}` : ''}`);
  console.log(`    crashed: ${result.crashed ? JSON.stringify(result.crashed) : 'no'} · recovery: ${JSON.stringify(result.recovery)}${result.error ? ` · error ${result.error}` : ''}`);
}

// A. Live viewers hold one pool connection each (SSE stream).
await scenario(`A. ${VIEWERS} live seat-map viewers (SSE) on one show`, async (server, shows) => {
  const controllers = [];
  for (let i = 0; i < VIEWERS; i++) {
    const ac = new AbortController();
    controllers.push(ac);
    fetch(`${server.api}/v1/shows/${shows[0].id}/stream`, { signal: ac.signal }).then((r) => r.body?.getReader().read()).catch(() => {});
  }
  await sleep(1500);
  return async () => { controllers.forEach((c) => c.abort()); await sleep(500); };
});

// B. Slow transactions saturate the pool.
await scenario('B. pool saturated by holds waiting on locked seats', async (server, shows) => {
  const locker = new pg.Client({ connectionString: server.dbUrl });
  await locker.connect();
  await locker.query('begin');
  await locker.query(`select 1 from show_seats where show_id = $1 for update`, [shows[0].id]);
  const blocked = Array.from({ length: 25 }, (_, i) => call(http, 'POST', `${server.api}/v1/holds`, { body: { showId: shows[0].id, seats: [shows[0].seats[i]] }, timeoutMs: 60_000 }));
  await sleep(1000);
  return async () => { await locker.query('rollback'); await locker.end(); await Promise.all(blocked); };
});

// C. The database refuses connections.
await scenario('C. database refuses new connections and drops existing ones', async () => {
  const admin = new pg.Client({ connectionString: `${PG_BASE}/postgres` });
  await admin.connect();
  await admin.query(`alter database ${DB} allow_connections false`);
  await admin.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()`, [DB]);
  await sleep(500);
  return async () => { await admin.query(`alter database ${DB} allow_connections true`); await admin.end(); };
}).finally(async () => {
  const admin = new pg.Client({ connectionString: `${PG_BASE}/postgres` });
  await admin.connect();
  await admin.query(`alter database ${DB} allow_connections true`);
  await admin.end();
});

await http.close();
const report = { at: new Date().toISOString(), ...machine(), graceMs: GRACE, scenarios };
mkdirSync(resultsDir, { recursive: true });
writeFileSync(`${resultsDir}/degrade-${report.at.replace(/[:.]/g, '-')}.json`, JSON.stringify(report, null, 2));
const bad = scenarios.filter((s) => !s.graceful);
if (bad.length) {
  console.error(`DEGRADATION ${STRICT ? 'FAILED' : 'GAPS (reported only, DEGRADE_STRICT=0)'}: ${bad.map((s) => s.name).join('; ')}`);
  process.exit(STRICT ? 1 : 0);
}
console.log('DEGRADATION PASSED: every fault answered with 503 + message and the API recovered.');
