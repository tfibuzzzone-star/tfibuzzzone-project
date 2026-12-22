// Concurrency and correctness tests for seat inventory against a real PostgreSQL database.
// Requires the dev database (npm run db:up). Uses the separate database tbz_test.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPool } from '../src/db.ts';
import { seed } from '../src/seed.ts';
import { confirmHold, holdSeats, InventoryError, releaseHold, seatStatus, sweepExpired } from '../src/inventory.ts';
import { buildServer } from '../src/server.ts';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://tbz:tbz-local-dev@127.0.0.1:55432/tbz_test';
const pool = createPool(url);
let showId = '';
let freeSeats: string[] = [];

before(async () => {
  await seed(pool, { showcase: 3, days: 2 });
  const res = await pool.query(`select id from shows where starts_at > now() + interval '1 hour' order by starts_at limit 1`);
  showId = res.rows[0].id;
  freeSeats = (await seatStatus(pool, showId)).map((s) => s.seat_key).sort();
});
after(async () => { await pool.end(); });

async function fresh(n: number) {
  // Take seats nobody has touched yet in this run.
  const status = await seatStatus(pool, showId);
  return status.filter((s) => s.status === 'free').map((s) => s.seat_key).slice(0, n);
}

test('hold then confirm books the seats; confirm is idempotent', async () => {
  const seats = await fresh(2);
  const hold = await holdSeats(pool, showId, seats);
  assert.equal(hold.seats.length, 2);
  assert.ok(hold.total > 0);
  const booking = await confirmHold(pool, hold.holdId, hold.token);
  assert.match(booking.reference, /^TBZ-[0-9A-F]{10}$/);
  const again = await confirmHold(pool, hold.holdId, hold.token);
  assert.equal(again.reference, booking.reference);
  const status = await seatStatus(pool, showId);
  for (const k of seats) assert.equal(status.find((s) => s.seat_key === k)?.status, 'booked');
});

test('200 people tapping the same seat at once: exactly one wins', async () => {
  const [seat] = await fresh(1);
  const results = await Promise.allSettled(Array.from({ length: 200 }, () => holdSeats(pool, showId, [seat])));
  const won = results.filter((r) => r.status === 'fulfilled');
  const lost = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
  assert.equal(won.length, 1);
  assert.equal(lost.length, 199);
  for (const l of lost) assert.equal((l.reason as InventoryError).code, 'unavailable');
});

test('overlapping group selections are all-or-nothing and never share a seat', async () => {
  const pool8 = await fresh(8);
  // 60 groups each want 3 consecutive seats from the same 8, overlapping heavily.
  const wants = Array.from({ length: 60 }, (_, i) => pool8.slice(i % 6, (i % 6) + 3));
  const results = await Promise.allSettled(wants.map((w) => holdSeats(pool, showId, w)));
  const holds = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  const taken = holds.flatMap((h) => h.seats);
  assert.equal(new Set(taken).size, taken.length, 'a seat appears in two holds');
  const held = (await seatStatus(pool, showId)).filter((s) => pool8.includes(s.seat_key) && s.status === 'held').map((s) => s.seat_key);
  assert.deepEqual(held.sort(), [...taken].sort(), 'database state matches successful holds exactly');
  assert.ok(holds.length >= 2 && holds.length <= 2, `expected 2 disjoint groups of 3 from 8 seats, got ${holds.length}`);
});

test('an expired hold frees its seats and can no longer be confirmed', async () => {
  const seats = await fresh(2);
  const hold = await holdSeats(pool, showId, seats);
  await pool.query(`update holds set expires_at = now() - interval '1 second' where id = $1`, [hold.holdId]);
  await pool.query(`update show_seats set hold_expires_at = now() - interval '1 second' where hold_id = $1`, [hold.holdId]);
  const other = await holdSeats(pool, showId, seats); // seats are free again to someone else
  await assert.rejects(confirmHold(pool, hold.holdId, hold.token), (e: InventoryError) => e.code === 'expired');
  await releaseHold(pool, other.holdId, other.token);
  assert.ok((await sweepExpired(pool)) >= 0);
});

test('release returns seats immediately; a wrong token cannot release', async () => {
  const seats = await fresh(3);
  const hold = await holdSeats(pool, showId, seats);
  await assert.rejects(releaseHold(pool, hold.holdId, 'wrong'), (e: InventoryError) => e.code === 'hold');
  await releaseHold(pool, hold.holdId, hold.token);
  const status = await seatStatus(pool, showId);
  for (const k of seats) assert.equal(status.find((s) => s.seat_key === k)?.status, 'free');
});

test('invalid requests are refused without changing inventory', async () => {
  await assert.rejects(holdSeats(pool, showId, []), (e: InventoryError) => e.code === 'selection');
  await assert.rejects(holdSeats(pool, showId, ['A1', 'A1']), (e: InventoryError) => e.code === 'selection');
  await assert.rejects(holdSeats(pool, showId, ['ZZ99']), (e: InventoryError) => e.code === 'seat');
  await assert.rejects(holdSeats(pool, 'no-such-show', ['A1']), (e: InventoryError) => e.code === 'show');
});

test('API: every theatre opens a seat map; show, hold and conflict responses', async () => {
  const app = buildServer(pool);
  const list = await app.inject('/v1/theatres?q=ravi');
  assert.equal(list.statusCode, 200);
  const ravi = list.json().theatres.find((t: { name: string }) => t.name === 'Ravi Theatre');
  assert.ok(ravi, 'Ravi Theatre is searchable');
  const detail = (await app.inject(`/v1/theatres/${ravi.id}`)).json();
  assert.ok(detail.screens.length >= 1);
  const layout = (await app.inject(`/v1/layouts/${detail.screens[0].layout.id}`)).json();
  assert.ok(layout.rows.length > 0, 'theatre has a seat map, not a government directory link');
  const show = (await app.inject(`/v1/shows/${showId}`)).json();
  assert.ok(show.layout.rows.length > 0 && show.seats.length > 0);
  const seat = (await fresh(1))[0];
  const first = await app.inject({ method: 'POST', url: '/v1/holds', payload: { showId, seats: [seat] } });
  assert.equal(first.statusCode, 201);
  const second = await app.inject({ method: 'POST', url: '/v1/holds', payload: { showId, seats: [seat] } });
  assert.equal(second.statusCode, 409);
  assert.deepEqual(second.json().detail.unavailable, [seat]);
  const h = first.json();
  const confirm = await app.inject({ method: 'POST', url: `/v1/holds/${h.holdId}/confirm`, payload: { token: h.token } });
  assert.equal(confirm.statusCode, 200);
  assert.equal(show.seats.length, freeSeats.length);
  await app.close();
});
