// GET /v1/search against a seeded database (G-07).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { maxTogether } from '@tbz/shared/search';
import { createPool } from '../src/db.ts';
import { seed } from '../src/seed.ts';
import { holdSeats, seatStatus } from '../src/inventory.ts';
import { clearSearchCache } from '../src/search.ts';
import { buildServer } from '../src/server.ts';

const url = process.env.TEST_DATABASE_URL ?? 'postgres://tbz:tbz-local-dev@127.0.0.1:55432/tbz_test';
const pool = createPool(url);
const app = buildServer(pool);

before(async () => { await seed(pool, { showcase: 4, days: 3 }); clearSearchCache(pool); });
after(async () => { await app.close(); await pool.end(); });

async function get(q: string) {
  const res = await app.inject({ method: 'GET', url: '/v1/search?q=' + encodeURIComponent(q) });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.headers['cache-control'], 'no-store');
  return res.json();
}

test('search finds films by Telugu script, transliteration and typos', async () => {
  for (const q of ['కొత్త కథలు', 'kotha kathalu', 'kota katalu', 'kothakathalu']) {
    const r = await get(q);
    assert.equal(r.results[0].type, 'film', q);
    assert.equal(r.results[0].id, 'demo-kotha-kathalu', q);
    for (const s of r.shows) assert.equal(s.movie_id, 'demo-kotha-kathalu');
  }
});

test('search finds a cinema by misspelt name and town alias', async () => {
  const r = await get('ravi theater kadappa');
  assert.equal(r.results[0].id, 'cbc-TH20140009790');
  assert.deepEqual(r.chips.map((c: { kind: string; value: string }) => [c.kind, c.value]), [['place', 'Kadapa']]);
  assert.equal(r.chips[0].query, 'ravi theater');
  assert.ok(r.results[0].why.includes('name') && r.results[0].why.includes('place'));
});

test('the headline query returns Kadapa evening Telugu shows and says IMAX was relaxed', async () => {
  const r = await get('Telugu IMAX after 6 pm near Kadapa');
  assert.deepEqual(r.chips.map((c: { kind: string }) => c.kind), ['language', 'format', 'time', 'place']);
  assert.deepEqual(r.relaxed, ['format']);
  assert.equal(r.results[0].id, 'demo-tbz-cinemas-kadapa');
  assert.ok(r.shows.length > 0);
  for (const s of r.shows) {
    assert.equal(s.locality, 'Kadapa');
    assert.equal(s.language, 'Telugu');
    assert.ok(new Date(Date.parse(s.starts_at) + 19800000).getUTCHours() >= 18);
  }
});

test('IMAX in Hyderabad matches without relaxing; price and seat counts are real', async () => {
  const r = await get('imax hyd under 400');
  assert.deepEqual(r.relaxed, []);
  assert.equal(r.results[0].id, 'demo-tbz-imax-hyderabad');
  for (const s of r.shows) {
    assert.match(s.format, /IMAX/);
    assert.equal(s.min_price, 150);
    assert.ok(s.free > 0);
  }
});

test('"N seats together" only returns shows with N free seats side by side (live seat status)', async () => {
  const before = await get('tbz kadapa 6 seats together');
  const show = before.shows[0];
  assert.ok(show, 'a show with 6 seats together');
  // Hold every other seat of the whole show: no two free seats are left side by side.
  const status = await seatStatus(pool, show.id);
  const layout = (await pool.query('select l.data from shows s join layouts l on l.id = s.layout_id where s.id = $1', [show.id])).rows[0].data;
  const order = layout.rows.flatMap((row: { positions: { kind: string; key?: string }[] }) => row.positions.filter((p) => p.kind === 'seat').map((p) => p.key as string));
  const free = new Set(status.filter((s) => s.status === 'free').map((s) => s.seat_key));
  const toHold = order.filter((k: string, i: number) => i % 2 === 0 && free.has(k));
  for (let i = 0; i < toHold.length; i += 10) await holdSeats(pool, show.id, toHold.slice(i, i + 10));
  clearSearchCache(pool);
  const after = await get('tbz kadapa 6 seats together');
  assert.ok(!after.shows.some((s: { id: string }) => s.id === show.id), 'the show without 6 together is gone');
  const now = new Set((await seatStatus(pool, show.id)).filter((s) => s.status === 'free').map((s) => s.seat_key));
  assert.ok(maxTogether(layout, (k) => now.has(k)) < 6);
  for (const s of after.shows) assert.ok(s.free >= 6);
});

test('empty and oversized queries', async () => {
  const r = await get('');
  assert.deepEqual(r.results, []);
  assert.deepEqual(r.shows, []);
  const res = await app.inject({ method: 'GET', url: '/v1/search?q=' + 'x'.repeat(201) });
  assert.equal(res.statusCode, 400);
});
