// G-04 Reliability at scale (docs/GOAL.md: zero double bookings across 10k concurrent holds on one show).
// First-day-first-show rush: RUSH_ATTEMPTS (default 10,000) hold requests are fired at the same instant at ONE show,
// all wanting overlapping 1–4 seat blocks from the best RUSH_SEATS seats (default 80). This repeats for RUSH_WAVES
// waves (default 3): after each wave the database is audited, then every winner releases (waves 1..n-1) so the same
// seats are contested again; in the last wave every winner confirms (bookings).
//
// Audit after every wave (database truth, not just API answers):
//   - no seat in two active holds; no seat in an active hold and a booking; no seat in two bookings;
//   - every held seat in show_seats points at the active hold that lists it, and vice versa;
//   - seats granted by 201 answers are disjoint and equal the held seats in the database.
// Reported: per wave throughput, status codes, p50/p95/p99. Fails on any double booking, audit mismatch, or answer
// that is not 201 (won), 409 (seat taken) or 503 (busy, with a message).
//
// Usage (from platform/): npm run test:load:rush10k        (10,000 × 3 waves; run locally, about 1–3 min)
//                         npm run test:load:rush-ci        (2,000 × 3 waves; runs in CI)
// Flags/env: --attempts= RUSH_ATTEMPTS, --waves= RUSH_WAVES, --seats= RUSH_SEATS. Own API on port 8822
// (RUSH_API_PORT), database tbz_rush; or LOAD_API_URL + LOAD_DATABASE_URL.
// The client uses an undici Agent allowing 20,000 sockets; raise `ulimit -n` above 2 × attempts if connects fail.
import { mkdirSync, writeFileSync } from 'node:fs';
import pg from 'pg';
import { agent, call, fmtStats, machine, option, resultsDir, startApi, stats, statusCounts } from './support.mjs';

const ATTEMPTS = Number(option('attempts', 'RUSH_ATTEMPTS', 10_000));
const WAVES = Number(option('waves', 'RUSH_WAVES', 3));
const SEATS = Number(option('seats', 'RUSH_SEATS', 80));

const server = await startApi({ port: Number(process.env.RUSH_API_PORT ?? 8822), database: 'tbz_rush' });
const pool = new pg.Pool({ connectionString: server.dbUrl, max: 2 });
const http = agent(20_000);
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

async function audit(showId) {
  const q = async (sql) => (await pool.query(sql, [showId])).rows;
  return {
    twoActiveHolds: await q(`select seat_key, count(*)::int n from holds, unnest(seat_keys) seat_key
        where show_id = $1 and state = 'active' and expires_at > now() group by seat_key having count(*) > 1`),
    holdAndBooking: await q(`select h.seat_key from (select unnest(seat_keys) seat_key from holds where show_id = $1 and state = 'active' and expires_at > now()) h
        join (select unnest(seat_keys) seat_key from bookings where show_id = $1) b using (seat_key)`),
    twoBookings: await q(`select seat_key, count(*)::int n from bookings, unnest(seat_keys) seat_key where show_id = $1 group by seat_key having count(*) > 1`),
    seatRowMismatch: await q(`select ss.seat_key from show_seats ss left join holds h on h.id = ss.hold_id
        where ss.show_id = $1 and ss.status = 'held' and (h.id is null or h.state <> 'active' or not ss.seat_key = any(h.seat_keys))
        union all
        select k from holds h, unnest(h.seat_keys) k where h.show_id = $1 and h.state = 'active'
          and not exists (select 1 from show_seats ss where ss.show_id = $1 and ss.seat_key = k and ss.status = 'held' and ss.hold_id = h.id)`),
    held: (await q(`select seat_key from show_seats where show_id = $1 and status = 'held'`)).map((r) => r.seat_key),
    booked: (await q(`select seat_key from show_seats where show_id = $1 and status = 'booked'`)).map((r) => r.seat_key),
  };
}

/** Fires every request at once (all sockets opened together) and waits for all answers. */
async function rush(make) {
  const start = performance.now();
  const results = await Promise.all(make.map((fn) => fn()));
  const seconds = (performance.now() - start) / 1000;
  return { results, seconds, rps: results.length / seconds, ...stats(results), codes: statusCounts(results) };
}

const report = { at: new Date().toISOString(), ...machine(), api: server.api, attempts: ATTEMPTS, waves: [], failures };
try {
  // The biggest hall with a future show; contested block = its first SEATS seats in seat-key order (front-centre
  // ordering is irrelevant: what matters is that every request overlaps others).
  const show = (await pool.query(`select s.id, count(*)::int seats from shows s join show_seats ss on ss.show_id = s.id
      where s.starts_at > now() + interval '2 hours' and ss.status = 'free' group by s.id order by count(*) desc, s.id limit 1`)).rows[0];
  const block = (await pool.query(`select seat_key from show_seats where show_id = $1 and status = 'free' order by seat_key limit $2`, [show.id, SEATS])).rows.map((r) => r.seat_key);
  check(block.length === SEATS, `expected ${SEATS} free seats, found ${block.length}`);
  report.show = show;
  report.contestedSeats = block.length;

  for (let w = 1; w <= WAVES; w++) {
    const wants = Array.from({ length: ATTEMPTS }, (_, i) => {
      const size = 1 + ((i + w) % 4);
      const at = (i * 7 + w * 13) % (block.length - size + 1);
      return block.slice(at, at + size);
    });
    const wave = await rush(wants.map((seats) => () => call(http, 'POST', `${server.api}/v1/holds`, { body: { showId: show.id, seats } })));
    const won = wave.results.filter((r) => r.status === 201);
    const busy = wave.results.filter((r) => r.status === 503);
    const bad = wave.results.filter((r) => ![201, 409, 503].includes(r.status));
    const granted = won.flatMap((r) => r.body.seats);
    const a = await audit(show.id);
    check(bad.length === 0, `wave ${w}: ${bad.length} answers were not 201/409/503, e.g. ${JSON.stringify(bad[0]?.status)} ${JSON.stringify(bad[0]?.body)?.slice(0, 200)}`);
    check(busy.every((r) => typeof r.body?.message === 'string' && r.body.message.length > 0), `wave ${w}: a 503 had no message`);
    check(won.length >= 1, `wave ${w}: nobody won a hold`);
    check(new Set(granted).size === granted.length, `wave ${w}: the API granted a seat to two holds`);
    check(a.twoActiveHolds.length === 0, `wave ${w}: seats in two active holds ${JSON.stringify(a.twoActiveHolds)}`);
    check(a.holdAndBooking.length === 0, `wave ${w}: seats both held and booked ${JSON.stringify(a.holdAndBooking)}`);
    check(a.twoBookings.length === 0, `wave ${w}: seats in two bookings ${JSON.stringify(a.twoBookings)}`);
    check(a.seatRowMismatch.length === 0, `wave ${w}: show_seats and holds disagree on ${JSON.stringify(a.seatRowMismatch)}`);
    check(JSON.stringify([...a.held].sort()) === JSON.stringify([...granted].sort()), `wave ${w}: database held seats (${a.held.length}) differ from API grants (${granted.length})`);

    // Finish the wave: release (so the next wave contests the same seats) or, in the last wave, confirm.
    const last = w === WAVES;
    const finish = await rush(won.map((r) => () => (last
      ? call(http, 'POST', `${server.api}/v1/holds/${r.body.holdId}/confirm`, { body: { token: r.body.token } })
      : call(http, 'DELETE', `${server.api}/v1/holds/${r.body.holdId}`, { headers: { 'x-tbz-hold-token': r.body.token } }))));
    check(finish.results.every((r) => r.status === (last ? 200 : 204)), `wave ${w}: ${last ? 'confirm' : 'release'} answers ${JSON.stringify(finish.codes)}`);
    const after = await audit(show.id);
    if (last) {
      check(after.twoBookings.length === 0, `final: double-booked seats ${JSON.stringify(after.twoBookings)}`);
      check(JSON.stringify([...after.booked].sort()) === JSON.stringify([...granted].sort()), `final: booked seats differ from the winners' seats`);
    } else {
      check(after.held.length === 0, `wave ${w}: ${after.held.length} seats still held after every release`);
    }

    const summary = {
      wave: w, seconds: wave.seconds, rps: wave.rps, p50: wave.p50, p95: wave.p95, p99: wave.p99, max: wave.max, codes: wave.codes,
      won: won.length, seatsGranted: granted.length, busy503: busy.length, errors: bad.length,
      doubleBooked: a.twoActiveHolds.length + a.holdAndBooking.length + a.twoBookings.length, auditMismatches: a.seatRowMismatch.length,
      finish: { action: last ? 'confirm' : 'release', ...finish.codes, p95: finish.p95 },
    };
    report.waves.push(summary);
    console.log(`Wave ${w}/${WAVES}: ${ATTEMPTS} holds at once on ${block.length} seats → ${fmtStats(wave)} · ${wave.rps.toFixed(0)} req/s · ${JSON.stringify(wave.codes)}`);
    console.log(`         ${won.length} won (${granted.length} seats) · double-booked ${summary.doubleBooked} · audit mismatches ${summary.auditMismatches} · ${summary.finish.action} ${JSON.stringify(finish.codes)}`);
  }
  report.doubleBookedSeats = report.waves.reduce((n, w) => n + w.doubleBooked, 0);
  console.log(`Double-booked seats across ${WAVES} waves × ${ATTEMPTS} attempts: ${report.doubleBookedSeats}`);
} catch (error) {
  failures.push(String(error?.stack ?? error));
} finally {
  mkdirSync(resultsDir, { recursive: true });
  writeFileSync(`${resultsDir}/rush-${ATTEMPTS}-${report.at.replace(/[:.]/g, '-')}.json`, JSON.stringify(report, null, 2));
  await pool.end();
  await http.close();
  server.stop();
}
if (failures.length) {
  console.error(`RUSH FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`RUSH PASSED: ${ATTEMPTS} × ${WAVES} waves, zero double bookings.`);
