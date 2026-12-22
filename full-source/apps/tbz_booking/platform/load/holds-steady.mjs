// G-03 seat-hold API latency under steady load (docs/GOAL.md: seat-hold API p95 ≤ 300 ms).
// Open-loop arrival rate: STEADY_RPS new holds per second (default 200), each on two distinct free seats spread
// round-robin across all future shows; every successful hold is released straight away (DELETE), so the API sees
// about 2 × STEADY_RPS requests per second. Latency is measured from each request's scheduled start (no coordinated
// omission) and reported as p50/p95/p99 for holds and releases.
//
// B-018 (stable gate on shared CI runners) — the run has four phases:
//   1. Calibration: a fixed, product-independent CPU micro-benchmark (SHA-256) and database micro-benchmark
//      (WAL-flushing single-row commits into a scratch table) compared with load/steady-reference.json, measured on
//      the reference machine. The slower ratio is the runner's capacity factor, clamped to [1, STEADY_MAX_SCALE].
//   2. Warm-up: STEADY_WARMUP_SECONDS (default 5) of the same load, excluded from the statistics (JIT, pool
//      connections, plan cache).
//   3. STEADY_REPS (default 3) repetitions of STEADY_SECONDS (default 10) each, with a 2 s pause between them so a
//      backlog from one cannot spill into the next.
//   4. Gate: the MEDIAN of the repetitions' hold p95 must be ≤ 300 ms × capacity factor, and the median of their
//      hold p50 ≤ STEADY_P50_LIMIT_MS (100) × factor. One transient runner stall (disk flush, noisy neighbour)
//      spoils at most one repetition; a real regression slows all of them. On the reference machine the factor is 1,
//      so the p95 gate is the GOAL budget itself.
//   The raw p95 of every repetition and of all measured holds is always reported against the 300 ms GOAL budget.
//
// Usage (from platform/): npm run test:load:steady   (flags: --rps= --seconds= --reps= --warmup=)
//   Own seeded API on port 8821 (STEADY_API_PORT), database tbz_steady; or LOAD_API_URL + LOAD_DATABASE_URL.
//   Fails on any hold that is not 201 or release that is not 204, and on the gate above unless STEADY_ENFORCE=0.
//   STEADY_WRITE_REFERENCE=1 stores this machine's calibration as the reference (do it on the reference machine).
//   STEADY_INJECT_HOLD_DELAY_MS=400 (TEST ONLY) preloads load/inject-delay.mjs into the API to prove the gate fails.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { agent, call, fmtStats, machine, option, percentile, resultsDir, startApi, stats, statusCounts } from './support.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const RPS = Number(option('rps', 'STEADY_RPS', 200));
const SECONDS = Number(option('seconds', 'STEADY_SECONDS', 10));
const REPS = Number(option('reps', 'STEADY_REPS', 3));
const WARMUP = Number(option('warmup', 'STEADY_WARMUP_SECONDS', 5));
const MAX_SCALE = Number(process.env.STEADY_MAX_SCALE ?? 1.5);
const PAUSE_MS = 2000;
const GOAL_P95 = 300;
// Second gate line: a slowdown of every request moves the median, which runner stalls do not (CI p50 is 3–4 ms
// even on runs whose p95 is 400–700 ms). 100 ms is far above normal (3 ms) and far below an obvious regression.
const P50_LIMIT = Number(process.env.STEADY_P50_LIMIT_MS ?? 100);
const ENFORCE = process.env.STEADY_ENFORCE !== '0';
const INJECT = Number(process.env.STEADY_INJECT_HOLD_DELAY_MS ?? 0);
const referenceFile = `${here}steady-reference.json`;
const warmupHolds = RPS * WARMUP;
const perRep = RPS * SECONDS;
const total = warmupHolds + perRep * REPS;

const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** Product-independent runner capacity: best of 5 CPU rounds; database commits from 4 clients (best of 3). */
async function calibrate(dbUrl) {
  const buf = Buffer.alloc(1024, 7);
  let cpuMs = Infinity;
  for (let r = 0; r < 5; r++) {
    const t0 = performance.now();
    for (let i = 0; i < 20_000; i++) createHash('sha256').update(buf).update(String(i)).digest();
    cpuMs = Math.min(cpuMs, performance.now() - t0);
  }
  const pool = new pg.Pool({ connectionString: dbUrl, max: 4 });
  let dbMs = Infinity;
  const commits = [];
  try {
    await pool.query('drop table if exists steady_calibration');
    await pool.query('create table steady_calibration (id bigserial primary key, v text not null)');
    for (let r = 0; r < 3; r++) {
      const t0 = performance.now();
      await Promise.all([0, 1, 2, 3].map(async (c) => {
        const client = await pool.connect();
        try {
          for (let i = 0; i < 100; i++) {
            const t = performance.now();
            await client.query('insert into steady_calibration (v) values ($1)', [`${r}-${c}-${i}`]); // one commit = one WAL flush
            commits.push(performance.now() - t);
          }
        } finally { client.release(); }
      }));
      dbMs = Math.min(dbMs, performance.now() - t0);
    }
    await pool.query('drop table steady_calibration');
  } finally {
    await pool.end();
  }
  return { cpuMs, dbMs, dbCommitP95Ms: percentile(commits, 95) };
}

const server = await startApi({
  port: Number(process.env.STEADY_API_PORT ?? 8821), database: 'tbz_steady',
  env: INJECT > 0 ? { NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import ${here}inject-delay.mjs`.trim(), TBZ_TEST_HOLD_DELAY_MS: String(INJECT) } : {},
});
const pool = new pg.Pool({ connectionString: server.dbUrl, max: 2 });
const http = agent(4000);
const failures = [];
let report;
try {
  // 1. Calibration (API idle).
  const calibration = await calibrate(server.dbUrl);
  const reference = existsSync(referenceFile) ? JSON.parse(readFileSync(referenceFile, 'utf8')) : null;
  const ratios = reference ? { cpu: calibration.cpuMs / reference.cpuMs, db: calibration.dbMs / reference.dbMs } : { cpu: 1, db: 1 };
  const rawFactor = Math.max(ratios.cpu, ratios.db);
  const factor = Math.min(MAX_SCALE, Math.max(1, rawFactor));
  const gateP95 = GOAL_P95 * factor;
  console.log(`Calibration: CPU ${calibration.cpuMs.toFixed(0)} ms (×${ratios.cpu.toFixed(2)}) · DB 400 commits ${calibration.dbMs.toFixed(0)} ms (×${ratios.db.toFixed(2)}, commit p95 ${calibration.dbCommitP95Ms.toFixed(1)} ms) vs reference${reference ? '' : ' (none stored)'} → capacity factor ${rawFactor.toFixed(2)}, used ${factor.toFixed(2)} (max ${MAX_SCALE}) → gate ${gateP95.toFixed(0)} ms`);
  if (process.env.STEADY_WRITE_REFERENCE === '1') {
    writeFileSync(referenceFile, JSON.stringify({ updated: new Date().toISOString(), ...machine(), cpuMs: Math.round(calibration.cpuMs), dbMs: Math.round(calibration.dbMs), dbCommitP95Ms: Number(calibration.dbCommitP95Ms.toFixed(2)) }, null, 2) + '\n');
    console.log(`Reference written to ${referenceFile}`);
  }
  if (INJECT > 0) console.log(`TEST ONLY: API started with STEADY_INJECT_HOLD_DELAY_MS=${INJECT} (every hold delayed) — this run must FAIL the gate.`);

  // Two seats per hold, never reused: pairs of free seats, interleaved across shows so load spreads over many shows.
  const rows = (await pool.query(
    `select show_id, seat_key from (
       select ss.show_id, ss.seat_key, row_number() over (partition by ss.show_id order by ss.seat_key) rn
         from show_seats ss join shows s on s.id = ss.show_id
        where s.starts_at > now() + interval '2 hours' and ss.status = 'free') t
      order by (rn + 1) / 2, show_id, rn limit $1`, [total * 2])).rows;
  const work = [];
  for (let i = 0; i + 1 < rows.length; i += 2) if (rows[i].show_id === rows[i + 1].show_id) work.push({ showId: rows[i].show_id, seats: [rows[i].seat_key, rows[i + 1].seat_key] });
  if (work.length < total) throw new Error(`only ${work.length} seat pairs available for ${total} holds`);
  const shows = new Set(work.slice(0, total).map((w) => w.showId)).size;
  const checkpoints = async () => (await pool.query('select num_timed + num_requested n from pg_stat_checkpointer').catch(() => ({ rows: [{ n: null }] }))).rows[0].n;

  let next = 0;
  /** One open-loop phase of n holds; returns { holds, releases, seconds, maxLag, timeline }. */
  async function phase(n) {
    const holds = [];
    const releases = [];
    const inflight = [];
    const start = performance.now();
    let maxLag = 0;
    for (let i = 0; i < n; i++) {
      const due = start + (i * 1000) / RPS;
      const wait = due - performance.now();
      if (wait > 1) await new Promise((r) => setTimeout(r, wait));
      maxLag = Math.max(maxLag, performance.now() - due);
      const w = work[next++];
      const second = Math.floor(i / RPS);
      inflight.push((async () => {
        const lag = performance.now() - due;
        const h = await call(http, 'POST', `${server.api}/v1/holds`, { body: { showId: w.showId, seats: w.seats } });
        holds.push({ ...h, ms: h.ms + lag, second });
        if (h.status !== 201) return;
        const r = await call(http, 'DELETE', `${server.api}/v1/holds/${h.body.holdId}`, { headers: { 'x-tbz-hold-token': h.body.token } });
        releases.push(r);
      })());
    }
    await Promise.all(inflight);
    const timeline = [];
    for (let s = 0; s * RPS < n; s++) timeline.push(Math.round(percentile(holds.filter((h) => h.second === s).map((h) => h.ms), 95)));
    return { holds, releases, seconds: (performance.now() - start) / 1000, maxLag, timeline };
  }

  // 2. Warm-up (excluded).
  const warm = await phase(warmupHolds);
  console.log(`Warm-up ${WARMUP} s (excluded): hold ${fmtStats(stats(warm.holds))}`);
  // 3. Repetitions.
  const reps = [];
  for (let r = 0; r < REPS; r++) {
    await new Promise((res) => setTimeout(res, PAUSE_MS));
    const cp0 = await checkpoints();
    const p = await phase(perRep);
    const cp1 = await checkpoints();
    const hold = stats(p.holds);
    reps.push({ ...p, hold, release: stats(p.releases), checkpoints: cp0 == null ? null : cp1 - cp0 });
    const worst = p.timeline.map((v, s) => [s, v]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, v]) => `s${s} ${v} ms`).join(', ');
    console.log(`  Rep ${r + 1}/${REPS}: hold ${fmtStats(hold)} · release p95 ${stats(p.releases).p95.toFixed(0)} ms · ${(p.holds.length / p.seconds).toFixed(0)} holds/s · checkpoints ${cp0 == null ? '?' : cp1 - cp0} · worst seconds (p95): ${worst}`);
  }

  // 4. Statistics and gate.
  const allHolds = [...warm.holds, ...reps.flatMap((r) => r.holds)];
  const allReleases = [...warm.releases, ...reps.flatMap((r) => r.releases)];
  const measuredHolds = reps.flatMap((r) => r.holds);
  const holdCodes = statusCounts(allHolds);
  const releaseCodes = statusCounts(allReleases);
  if ((holdCodes[201] ?? 0) !== total) failures.push(`holds: expected ${total} × 201, got ${JSON.stringify(holdCodes)} e.g. ${JSON.stringify(allHolds.find((h) => h.status !== 201)?.body)}`);
  if ((releaseCodes[204] ?? 0) !== allReleases.length) failures.push(`releases: expected all 204, got ${JSON.stringify(releaseCodes)}`);
  const leftover = (await pool.query(`select count(*)::int n from holds where state = 'active'`)).rows[0].n;
  if (leftover) failures.push(`${leftover} holds still active after every release`);

  const repP95 = reps.map((r) => r.hold.p95);
  const medianP95 = median(repP95);
  const pooled = stats(measuredHolds);
  const medianP50 = median(reps.map((r) => r.hold.p50));
  const gateP50 = P50_LIMIT * factor;
  const pass = medianP95 <= gateP95 && medianP50 <= gateP50;
  if (medianP50 > gateP50 && ENFORCE) failures.push(`median hold p50 of ${REPS} repetitions ${medianP50.toFixed(0)} ms > ${gateP50.toFixed(0)} ms (every hold is slower)`);
  if (medianP95 > gateP95 && ENFORCE) failures.push(`median hold p95 of ${REPS} repetitions ${medianP95.toFixed(0)} ms > gate ${gateP95.toFixed(0)} ms (GOAL ${GOAL_P95} ms × capacity factor ${factor.toFixed(2)}); repetitions ${repP95.map((v) => v.toFixed(0)).join(' / ')} ms`);

  report = {
    at: new Date().toISOString(), ...machine(), api: server.api,
    target: { rps: RPS, warmupSeconds: WARMUP, reps: REPS, secondsPerRep: SECONDS, holds: total, measuredHolds: measuredHolds.length, showsTouched: shows },
    calibration: { ...calibration, reference, ratios, rawFactor, factor, maxScale: MAX_SCALE },
    injectedHoldDelayMs: INJECT || undefined,
    warmup: { hold: stats(warm.holds), timeline: warm.timeline },
    reps: reps.map((r) => ({ seconds: r.seconds, holdsPerSecond: r.holds.length / r.seconds, maxSchedulerLagMs: r.maxLag, hold: r.hold, release: r.release, checkpoints: r.checkpoints, timelineP95: r.timeline })),
    hold: { ...pooled, codes: holdCodes }, release: { ...stats(reps.flatMap((r) => r.releases)), codes: releaseCodes },
    goal: { holdP95Ms: GOAL_P95, pooledP95Pass: pooled.p95 <= GOAL_P95, medianRepP95Pass: medianP95 <= GOAL_P95 },
    gate: { medianRepP95Ms: medianP95, limitMs: gateP95, medianRepP50Ms: medianP50, p50LimitMs: gateP50, pass, enforced: ENFORCE }, failures,
  };
  const summary = [
    `### Hold API steady state (G-03 hold p95, B-018 gate)`, '',
    `${RPS} holds/s · warm-up ${WARMUP} s excluded · ${REPS} × ${SECONDS} s · ${shows} shows · commit ${report.commit ?? 'unknown'} · ${report.cores} × ${report.cpu}`, '',
    `| Repetition | Hold p50 | Hold p95 | Hold p99 | Release p95 | vs GOAL 300 ms |`, '| --- | --- | --- | --- | --- | --- |',
    ...reps.map((r, i) => `| ${i + 1} | ${r.hold.p50.toFixed(0)} ms | ${r.hold.p95.toFixed(0)} ms | ${r.hold.p99.toFixed(0)} ms | ${r.release.p95.toFixed(0)} ms | ${r.hold.p95 <= GOAL_P95 ? 'within' : 'OVER'} |`),
    `| all measured | ${pooled.p50.toFixed(0)} ms | ${pooled.p95.toFixed(0)} ms | ${pooled.p99.toFixed(0)} ms | ${report.release.p95.toFixed(0)} ms | ${pooled.p95 <= GOAL_P95 ? 'within' : 'OVER'} |`, '',
    `Calibration: CPU ×${ratios.cpu.toFixed(2)}, DB ×${ratios.db.toFixed(2)} vs reference → factor ${factor.toFixed(2)}. **Gate: median p95 ${medianP95.toFixed(0)} ms ≤ ${gateP95.toFixed(0)} ms and median p50 ${medianP50.toFixed(0)} ms ≤ ${gateP50.toFixed(0)} ms: ${pass ? 'PASS' : 'FAIL'}**${ENFORCE ? '' : ' (reported only)'}${INJECT ? ` · TEST-ONLY injected hold delay ${INJECT} ms` : ''}`, '',
  ].join('\n');
  console.log(`Steady load: ${total} holds (${warmupHolds} warm-up) at ${RPS}/s over ${shows} shows, each released`);
  console.log(`  All measured holds ${fmtStats(pooled)} · ${JSON.stringify(holdCodes)} · GOAL ${GOAL_P95} ms: ${pooled.p95 <= GOAL_P95 ? 'within' : 'OVER'} (info)`);
  console.log(`  Gate: median of ${REPS} repetition p95s (${repP95.map((v) => v.toFixed(0)).join(' / ')} ms) = ${medianP95.toFixed(0)} ms ≤ ${gateP95.toFixed(0)} ms; median p50 ${medianP50.toFixed(0)} ms ≤ ${gateP50.toFixed(0)} ms: ${pass ? 'PASS' : 'FAIL'}${ENFORCE ? '' : ' (reported only)'}`);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, summary, { flag: 'a' });
  mkdirSync(resultsDir, { recursive: true });
  writeFileSync(`${resultsDir}/steady-${report.at.replace(/[:.]/g, '-')}.json`, JSON.stringify(report, null, 2));
} catch (error) {
  failures.push(String(error?.stack ?? error));
} finally {
  await pool.end();
  await http.close();
  server.stop();
}
if (failures.length) {
  console.error(`STEADY LOAD FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('STEADY LOAD PASSED.');
