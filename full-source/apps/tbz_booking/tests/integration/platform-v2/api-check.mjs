// Exercises every tbz/v2 route of an installed TBZ plugin (0.7.12+) on a DISPOSABLE WordPress site.
// It makes demo holds and bookings and backdates holds directly in the database for the expiry check.
//
// Usage: SITE=http://127.0.0.1:18766 SQL_CMD='<command that runs one SQL statement given as $1>' node api-check.mjs
// SQL_CMD gets the statement as its last argument and prints tab-separated rows (wp db query --skip-column-names).
// Table prefix: WP_PREFIX (default wp_).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const SITE = (process.env.SITE ?? 'http://127.0.0.1:18766').replace(/\/$/, '');
const API = process.env.API ?? `${SITE}/wp-json/tbz/v2`;
const P = process.env.WP_PREFIX ?? 'wp_';
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 100);
let checks = 0;
const ok = (label) => { checks++; console.log(`  ✓ ${label}`); };

function sql(statement) {
  if (!process.env.SQL_CMD) throw new Error('SQL_CMD is not set');
  return execFileSync('bash', ['-c', `${process.env.SQL_CMD} "$1"`, 'sql', statement], { encoding: 'utf8' }).trim();
}

// One connection per request (B-006): between requests the checks run `docker compose run` SQL/cron commands that take
// several seconds, Apache closes the idle keep-alive connection, and fetch reusing it fails with "other side closed".
async function call(method, path, body, headers = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { Accept: 'application/json', Connection: 'close', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, json, headers: res.headers };
}
const get = (path) => call('GET', path);
const post = (path, body) => call('POST', path, body);

async function freeSeats(showId) {
  const r = await get(`/shows/${showId}/seats`);
  return r.json.seats.filter((s) => s.status === 'free').map((s) => s.seat_key);
}
async function statusOf(showId, keys) {
  const r = await get(`/shows/${showId}/seats`);
  const m = Object.fromEntries(r.json.seats.map((s) => [s.seat_key, s.status]));
  return keys.map((k) => m[k]);
}

console.log(`tbz/v2 route checks against ${API}`);

// Health, regions, theatres
let r = await get('/health');
assert.equal(r.status, 200); assert.equal(r.json.ok, true);
ok('GET /health');

r = await get('/regions');
assert.equal(r.status, 200);
assert.deepEqual(r.json.states.map((s) => s.id).sort(), ['ap', 'ts']);
assert.ok(r.json.states.every((s) => s.name_te && s.districts.length > 5 && s.districts.every((d) => d.id && d.name && d.theatres > 0)));
ok(`GET /regions: ${r.json.states.map((s) => `${s.name} ${s.districts.length} districts`).join(', ')}`);

r = await get('/theatres');
assert.equal(r.status, 200);
assert.equal(r.json.total, 1494); assert.equal(r.json.pageSize, 24); assert.equal(r.json.page, 0); assert.equal(r.json.theatres.length, 24);
assert.ok(r.json.theatres[0].demo && r.json.theatres[1].demo, 'demo cinemas first');
const t0 = r.json.theatres[0];
for (const k of ['id', 'name', 'locality', 'district', 'state', 'screens', 'has_shows', 'demo', 'verified']) assert.ok(k in t0, `theatre field ${k}`);
ok('GET /theatres: 1,494 cinemas (1,492 listings + 2 demo), demo first, 24 per page');

r = await get('/theatres?page=1');
assert.equal(r.json.page, 1); assert.equal(r.json.theatres.length, 24); assert.notEqual(r.json.theatres[0].id, t0.id);
ok('GET /theatres?page=1');

r = await get('/theatres?q=ravi');
const ravi = r.json.theatres.find((t) => t.name === 'Ravi Theatre');
assert.ok(ravi && ravi.has_shows, 'Ravi Theatre found with shows');
ok(`GET /theatres?q=ravi: ${r.json.total} results incl. Ravi Theatre`);

// Smart search (G-07): same contract and parser as the Node API (search-parity.mjs proves the PHP port identical).
const search = (q) => get('/search?q=' + encodeURIComponent(q));
for (const q of ['కొత్త కథలు', 'kotha kathalu', 'kota katalu', 'kothakathalu']) {
  r = await search(q);
  assert.equal(r.status, 200, q); assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.json.results[0].type, 'film', q); assert.equal(r.json.results[0].id, 'demo-kotha-kathalu', q);
  assert.ok(r.json.shows.length > 0 && r.json.shows.every((s) => s.movie_id === 'demo-kotha-kathalu'), q);
}
ok('GET /search: Telugu script, transliteration, typo and no-space spellings all find Kotha Kathalu with its shows');
r = await search('ravi theater kadappa');
assert.equal(r.json.results[0].name, 'Ravi Theatre');
assert.deepEqual(r.json.chips.map((c) => [c.kind, c.value, c.label_te, c.query]), [['place', 'Kadapa', 'కడప', 'ravi theater']]);
ok('GET /search?q=ravi theater kadappa: Ravi Theatre first, removable place chip Kadapa / కడప');
r = await search('Telugu IMAX after 6 pm near Kadapa');
assert.deepEqual(r.json.chips.map((c) => c.kind), ['language', 'format', 'time', 'place']);
assert.deepEqual(r.json.relaxed, ['format']);
assert.equal(r.json.results[0].id, 'demo-tbz-cinemas-kadapa');
assert.ok(r.json.shows.length > 0);
for (const s of r.json.shows) {
  assert.equal(s.locality, 'Kadapa'); assert.equal(s.language, 'Telugu');
  assert.ok(new Date(Date.parse(s.starts_at) + 19800000).getUTCHours() >= 18, s.starts_at);
}
ok(`GET /search?q=Telugu IMAX after 6 pm near Kadapa: 4 chips, IMAX relaxed (none in Kadapa), ${r.json.shows.length} Telugu shows after 6 pm in Kadapa`);
r = await search('imax hyd under 400');
assert.deepEqual(r.json.relaxed, []); assert.equal(r.json.results[0].id, 'demo-tbz-imax-hyderabad');
assert.ok(r.json.shows.length > 0 && r.json.shows.every((s) => /IMAX/.test(s.format) && s.min_price === 150 && s.free > 0));
ok('GET /search?q=imax hyd under 400: TBZ IMAX Hyderabad, IMAX shows from ₹150 with free seats');
r = await search('tbz kadapa 6 seats together tomorrow');
assert.deepEqual(r.json.filters.date.length, 1); assert.equal(r.json.filters.seats, 6); assert.equal(r.json.filters.together, true);
assert.ok(r.json.shows.length > 0 && r.json.shows.every((s) => s.free >= 6 && s.why.includes('together')));
ok('GET /search?q=tbz kadapa 6 seats together tomorrow: only shows with 6 free seats side by side');
r = await search('');
assert.deepEqual([r.json.results, r.json.shows, r.json.chips], [[], [], []]);
r = await search('x'.repeat(201));
assert.equal(r.status, 400); assert.equal(r.json.error, 'request');
ok('GET /search: empty query gives nothing; 201 characters → 400');

r = await get('/theatres?state=ts&q=hyderabad');
assert.ok(r.json.total > 0 && r.json.theatres.every((t) => t.state === 'Telangana'));
ok(`GET /theatres?state=ts&q=hyderabad: ${r.json.total} Telangana results`);

r = await get(`/theatres/${ravi.id}`);
assert.equal(r.status, 200);
assert.ok(r.json.screens.length >= 1 && r.json.screens[0].layout.capacity > 20 && r.json.screens[0].layout.illustrative === true);
assert.ok(r.json.shows.length > 0 && r.json.sources.length >= 1);
const raviLayout = r.json.screens[0].layout;
ok(`GET /theatres/{id}: Ravi Theatre, ${r.json.screens.length} screen(s), ${r.json.shows.length} upcoming shows, sources behind the page`);

r = await get(`/layouts/${raviLayout.id}`);
assert.equal(r.status, 200); assert.equal(r.json.id, raviLayout.id); assert.equal(r.json.illustrative, true);
const seatCount = r.json.rows.flatMap((row) => row.positions.filter((p) => p.kind === 'seat')).length;
assert.equal(seatCount, raviLayout.capacity);
assert.match(r.headers.get('cache-control') ?? '', /max-age=300/);
ok(`GET /layouts/{id}: ${seatCount} seats in ${r.json.rows.length} rows`);

r = await get('/layouts/demo-tbz-cinemas-kadapa-s1-v1');
assert.equal(r.json.rows.flatMap((row) => row.positions.filter((p) => p.kind === 'seat')).length, 312);
ok('GET /layouts/demo-tbz-cinemas-kadapa-s1-v1: 312 seats');

for (const [path, code] of [['/theatres/nope', 'theatre'], ['/layouts/nope', 'layout'], ['/movies/nope', 'movie'], ['/shows/nope', 'show'], ['/shows/nope/seats', 'show']]) {
  r = await get(path);
  assert.equal(r.status, 404, path); assert.equal(r.json.error, code);
}
ok('unknown theatre, layout, movie, show and show seats (0.7.14, L-5): 404 with error codes');

// Movies and shows
r = await get('/movies');
assert.equal(r.status, 200); assert.equal(r.json.movies.length, 6);
assert.ok(r.json.movies.every((m) => m.demo === true && m.upcoming_shows > 0 && m.title_te && Array.isArray(m.genres)));
const movie = r.json.movies[0];
ok(`GET /movies: 6 fictional demo films, all with upcoming shows`);

r = await get(`/movies/${movie.id}`);
assert.equal(r.status, 200); assert.ok(r.json.shows.length > 10);
const s0 = r.json.shows[0];
for (const k of ['id', 'starts_at', 'theatre_id', 'theatre', 'capacity', 'free', 'screen', 'locality', 'district']) assert.ok(k in s0, `show field ${k}`);
assert.ok(new Date(s0.starts_at).getTime() > Date.now());
const kolkataDays = new Set(r.json.shows.map((s) => new Date(s.starts_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })));
assert.ok(kolkataDays.size >= 3, `shows on ${kolkataDays.size} days`);
ok(`GET /movies/{id}: ${r.json.shows.length} upcoming shows on ${kolkataDays.size} days (Asia/Kolkata)`);

// Pick shows in the demo cinema for the inventory checks (late shows, so they have not started).
r = await get('/theatres/demo-tbz-imax-hyderabad');
const shows = r.json.shows.filter((s) => new Date(s.starts_at).getTime() > Date.now() + 3600e3);
assert.ok(shows.length >= 3, 'enough upcoming demo shows');
const [showA, showB, showC] = shows.slice(-3).map((s) => s.id);

r = await get(`/shows/${showA}`);
assert.equal(r.status, 200);
assert.ok(r.json.layout && r.json.layout.rows.length > 5 && r.json.seats.length === 486 && r.json.title && r.json.theatre_id === 'demo-tbz-imax-hyderabad');
assert.equal(r.headers.get('cache-control'), 'no-store');
ok(`GET /shows/{id}: layout + ${r.json.seats.length} seats, no-store`);

r = await get(`/shows/${showA}/seats`);
assert.equal(r.status, 200); assert.ok(r.json.seats.every((s) => s.seat_key && s.tier && s.price > 0 && s.status));
ok('GET /shows/{id}/seats');

// Hold validation
const free = await freeSeats(showA);
for (const [body, status, code, label] of [
  [{ showId: showA }, 400, 'request', 'missing seats'],
  [{ showId: showA, seats: 'A1' }, 400, 'request', 'seats not a list'],
  [{ showId: showA, seats: [], extra: 1 }, 400, 'request', 'extra field'],
  [{ showId: showA, seats: [] }, 400, 'selection', 'no seats'],
  [{ showId: showA, seats: [free[0], free[0]] }, 400, 'selection', 'duplicate seat'],
  [{ showId: showA, seats: free.slice(0, 11) }, 400, 'selection', '11 seats'],
  [{ showId: showA, seats: ['ZZ99'] }, 400, 'seat', 'unknown seat'],
  [{ showId: 'nope', seats: ['A1'] }, 404, 'show', 'unknown show'],
]) {
  r = await post('/holds', body);
  assert.equal(r.status, status, label); assert.equal(r.json.error, code, label);
}
ok('POST /holds validation: 400 request/selection/seat, 404 show');

// Hold, conflict (all-or-nothing), confirm, idempotent confirm
const [a1, a2, a3] = free;
r = await post('/holds', { showId: showA, seats: [a2, a1] });
assert.equal(r.status, 201);
const hold = r.json;
assert.deepEqual(hold.seats, [a1, a2].sort()); assert.match(hold.token, /^[A-Za-z0-9_-]{43}$/);
const ttl = (new Date(hold.expiresAt).getTime() - Date.now()) / 1000;
assert.ok(ttl > 400 && ttl <= 421, `7-minute hold (${ttl}s)`);
assert.ok(hold.total > 0);
ok(`POST /holds: 201, 2 seats, expires in ${Math.round(ttl)} s, total ₹${hold.total}`);

const stored = sql(`SELECT token_hash FROM ${P}tbz_v2_holds WHERE id = '${hold.holdId}'`);
assert.equal(stored, createHash('sha256').update(hold.token).digest('hex'));
assert.equal(sql(`SELECT COUNT(*) FROM ${P}tbz_v2_holds WHERE token_hash = '${hold.token}' OR seat_keys LIKE '%${hold.token}%'`), '0');
ok('hold token stored only as SHA-256');

r = await post('/holds', { showId: showA, seats: [a3, a1] });
assert.equal(r.status, 409); assert.equal(r.json.error, 'unavailable'); assert.deepEqual(r.json.detail.unavailable, [a1]);
assert.deepEqual(await statusOf(showA, [a1, a2, a3]), ['held', 'held', 'free']);
ok('409 unavailable with detail.unavailable; the free seat in the same request stays free (all-or-nothing)');

r = await post(`/holds/${hold.holdId}/confirm`, { token: 'wrong' });
assert.equal(r.status, 404); assert.equal(r.json.error, 'hold');
r = await post(`/holds/${hold.holdId}/confirm`, {});
assert.equal(r.status, 400);
ok('confirm with a wrong or missing token: 404 hold / 400 request');

r = await post(`/holds/${hold.holdId}/confirm`, { token: hold.token });
assert.equal(r.status, 200); assert.match(r.json.reference, /^TBZ-[0-9A-F]{10}$/);
const booking = r.json;
assert.deepEqual(booking.seats, hold.seats); assert.equal(booking.total, hold.total); assert.equal(booking.showId, showA);
const again = await post(`/holds/${hold.holdId}/confirm`, { token: hold.token });
assert.equal(again.status, 200); assert.deepEqual(again.json, booking);
assert.deepEqual(await statusOf(showA, [a1, a2]), ['booked', 'booked']);
assert.equal(sql(`SELECT COUNT(*) FROM ${P}tbz_v2_bookings WHERE hold_id = '${hold.holdId}'`), '1');
ok(`confirm: ${booking.reference}; a repeated confirm returns the same booking (idempotent, 1 row)`);

r = await call('DELETE', `/holds/${hold.holdId}`, undefined, { 'X-TBZ-Hold-Token': hold.token });
assert.equal(r.status, 204);
assert.deepEqual(await statusOf(showA, [a1, a2]), ['booked', 'booked']);
ok('DELETE after confirm: 204, seats stay booked');

// Release
r = await post('/holds', { showId: showA, seats: [a3] });
assert.equal(r.status, 201);
const rel = r.json;
r = await call('DELETE', `/holds/${rel.holdId}`);
assert.equal(r.status, 404);
r = await call('DELETE', `/holds/${rel.holdId}`, undefined, { 'X-TBZ-Hold-Token': rel.token });
assert.equal(r.status, 204);
assert.deepEqual(await statusOf(showA, [a3]), ['free']);
r = await post(`/holds/${rel.holdId}/confirm`, { token: rel.token });
assert.equal(r.status, 410); assert.equal(r.json.error, 'expired');
ok('DELETE /holds/{id}: 404 without X-TBZ-Hold-Token, 204 with it; seat free; confirm afterwards 410');

// Expiry: read-time treatment as free, 410 on confirm, WP-Cron sweep
r = await post('/holds', { showId: showA, seats: [a3] });
const exp = r.json;
sql(`UPDATE ${P}tbz_v2_holds SET expires_at = UNIX_TIMESTAMP() - 1 WHERE id = '${exp.holdId}'`);
sql(`UPDATE ${P}tbz_v2_show_seats SET hold_expires_at = UNIX_TIMESTAMP() - 1 WHERE hold_id = '${exp.holdId}'`);
assert.deepEqual(await statusOf(showA, [a3]), ['free']);
r = await post(`/holds/${exp.holdId}/confirm`, { token: exp.token });
assert.equal(r.status, 410); assert.equal(r.json.error, 'expired');
ok('expired hold: seat reads free before any sweep; confirm 410 expired');
if (process.env.CRON_CMD) {
  execFileSync('bash', ['-c', process.env.CRON_CMD], { stdio: 'ignore' });
  assert.equal(sql(`SELECT state FROM ${P}tbz_v2_holds WHERE id = '${exp.holdId}'`), 'expired');
  assert.equal(sql(`SELECT status FROM ${P}tbz_v2_show_seats WHERE hold_id = '${exp.holdId}'`), '');
  ok('WP-Cron event tbz_v2_sweep marks the hold expired and frees its seat rows');
}
r = await post('/holds', { showId: showA, seats: [a3] });
assert.equal(r.status, 201);
ok('a new customer can hold the expired seat');

// Concurrency: N simultaneous holds on one seat of a show nobody has touched (seat rows created on first hold).
const target = (await freeSeats(showB))[40];
const results = await Promise.all(Array.from({ length: CONCURRENCY }, () => post('/holds', { showId: showB, seats: [target] })));
const codes = results.reduce((m, x) => ({ ...m, [x.status]: (m[x.status] ?? 0) + 1 }), {});
assert.equal(codes[201], 1, `exactly one winner: ${JSON.stringify(codes)}`);
assert.equal(codes[409], CONCURRENCY - 1, `everyone else 409: ${JSON.stringify(codes)}`);
assert.ok(results.filter((x) => x.status === 409).every((x) => x.json.error === 'unavailable' && x.json.detail.unavailable[0] === target));
assert.equal(sql(`SELECT COUNT(*) FROM ${P}tbz_v2_holds WHERE show_id = '${showB}' AND state = 'active'`), '1');
ok(`${CONCURRENCY} simultaneous holds on seat ${target}: exactly 1 × 201, ${CONCURRENCY - 1} × 409`);

// Overlapping group holds: no seat may end up in two holds.
const row = (await freeSeats(showC)).filter((k) => /^[A-Z]+\d+$/.test(k)).slice(0, 12);
const groups = Array.from({ length: 40 }, (_, i) => [row[i % 10], row[(i % 10) + 1], row[(i % 10) + 2]]);
const gResults = await Promise.all(groups.map((seats) => post('/holds', { showId: showC, seats })));
const won = gResults.filter((x) => x.status === 201).flatMap((x) => x.json.seats);
assert.equal(new Set(won).size, won.length, 'no seat in two holds');
assert.ok(gResults.every((x) => x.status === 201 || x.status === 409), JSON.stringify(gResults.map((x) => x.status)));
const dbHeld = sql(`SELECT COUNT(*) FROM ${P}tbz_v2_show_seats WHERE show_id = '${showC}' AND status = 'held'`);
assert.equal(Number(dbHeld), won.length);
ok(`40 overlapping 3-seat group holds: ${gResults.filter((x) => x.status === 201).length} winners, ${won.length} seats, none shared`);

// Daily refresh: shows are regenerated when the stored window is out of date.
sql(`UPDATE ${P}options SET option_value = '2000-01-01' WHERE option_name = 'tbz_v2_shows_through'`);
if (process.env.CACHE_FLUSH_CMD) execFileSync('bash', ['-c', process.env.CACHE_FLUSH_CMD], { stdio: 'ignore' });
r = await get('/movies');
assert.equal(r.status, 200);
const through = sql(`SELECT option_value FROM ${P}options WHERE option_name = 'tbz_v2_shows_through'`);
const expected = new Date(Date.now() + 3 * 86400e3).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
assert.equal(through, expected);
ok(`demo shows refreshed on read: window now runs through ${through} (Asia/Kolkata)`);

// Rate limits (0.7.14, review T-031 M-1). run.sh installs a test mu-plugin that applies the limits only to requests
// sending X-TBZ-Test-Limit, so the concurrency checks above are not throttled.
const LIMITED = { 'X-TBZ-Test-Limit': '1' };
const pool = (await freeSeats(showA)).slice(-25);
const holdCodes = [];
for (let i = 0; i < 21; i++) {
  // A different X-Real-IP / Client-IP on every request: the plugin counts REMOTE_ADDR only. (X-Forwarded-For is not
  // sent here: the wordpress Docker image's Apache mod_remoteip trusts it from the Docker network and rewrites
  // REMOTE_ADDR. run.sh checks with wp eval that the plugin itself ignores X-Forwarded-For.)
  const spoof = `198.51.100.${i + 1}`;
  r = await call('POST', '/holds', { showId: showA, seats: [pool[i]] }, { ...LIMITED, 'X-Real-IP': spoof, 'Client-IP': spoof });
  holdCodes.push(r.status);
}
assert.deepEqual(holdCodes.slice(0, 20), Array(20).fill(201), JSON.stringify(holdCodes));
assert.equal(r.status, 429); assert.equal(r.json.error, 'rate_limited');
const retryAfter = Number(r.headers.get('retry-after'));
assert.ok(retryAfter >= 1 && retryAfter <= 60, `Retry-After ${retryAfter}`);
assert.equal(r.headers.get('cache-control'), 'no-store');
assert.deepEqual(await statusOf(showA, [pool[20]]), ['free']);
ok(`21st hold within a minute from one IP: 429 rate_limited, Retry-After ${retryAfter} s, seat untouched; X-Real-IP/Client-IP ignored`);
r = await call('POST', '/holds', { showId: showA, seats: [pool[21]] }, { ...LIMITED, 'X-TBZ-Test-Proxy': '1', 'X-Forwarded-For': '203.0.113.9' });
assert.equal(r.status, 201);
ok('another visitor address (trusted proxy via the tbz_v2_client_ip filter) can still hold');
for (const [method, path, body, headers, label] of [
  ['POST', '/holds/nope-rate/confirm', { token: 'x' }, {}, 'confirm'],
  ['DELETE', '/holds/nope-rate', undefined, { 'X-TBZ-Hold-Token': 'x' }, 'release'],
]) {
  const codes = [];
  for (let i = 0; i < 31; i++) codes.push((await call(method, path, body, { ...LIMITED, ...headers })).status);
  assert.ok(codes.slice(0, 30).every((c) => c === 404), `${label}: ${JSON.stringify(codes)}`);
  assert.equal(codes[30], 429, label);
}
ok('30 confirms and 30 releases per minute per IP, the 31st gets 429');

console.log(`tbz/v2: ${checks} checks passed`);
