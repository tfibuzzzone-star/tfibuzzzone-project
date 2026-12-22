import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { editDistance, key, maxTogether, parseQuery, phonetic, search, togetherCandidates, tokenize, transliterate } from './search.ts';
import { fixtureCatalog, FIXTURE_NOW } from './search.fixture.ts';
import { illustrativeLayout } from './layout.ts';

const catalog = fixtureCatalog();
const parse = (q: string) => parseQuery(q, catalog, FIXTURE_NOW); // Sunday 6 Dec 2026, 11:30 IST
const kinds = (q: string) => Object.fromEntries(parse(q).chips.map((c) => [c.kind, c.value]));

test('Telugu script transliterates to the same key as Latin spellings', () => {
  assert.equal(transliterate('కొత్త కథలు'), 'kotta kathalu');
  assert.equal(key('కొత్త'), key('kotha'));
  assert.equal(key('కథలు'), key('kathalu'));
  assert.equal(key('kathalu'), key('katalu'));
  assert.equal(key('సింధూరం'), key('sindhooram'));
  assert.equal(key('ఆకాశ'), key('aakasha'));
  assert.equal(key('ఈరోజు'), key('eeroju'));
  assert.equal(key('Kadappa'), key('kadapa'));
  assert.equal(phonetic('Vishakhapatnam'), phonetic('visakapatnam'));
  assert.equal(transliterate('౬'), '6');
});

test('tokenizer splits digits from letters but keeps formats and 70mm', () => {
  assert.deepEqual(tokenize('after 6pm, ₹200'), ['after', '6', 'pm', '₹', '200']);
  assert.deepEqual(tokenize('IMAX 3D 4dx 70mm 35 MM'), ['IMAX', '3D', '4dx', '70mm', '35MM']);
  assert.deepEqual(tokenize('6:30pm'), ['6:30', 'pm']);
  assert.equal(editDistance('kitten', 'sitting'), 3);
});

test('the headline query: Telugu IMAX after 6 pm near Kadapa', () => {
  const p = parse('Telugu IMAX after 6 pm near Kadapa');
  assert.deepEqual(p.text, []);
  assert.deepEqual(p.filters, { language: 'Telugu', format: 'IMAX', time: { from: 1080, to: 1439 }, place: { name: 'Kadapa', key: 'kadapa' } });
  assert.deepEqual(p.chips.map((c) => c.label), ['Telugu', 'IMAX', 'After 6:00 pm', 'Kadapa']);
  assert.equal(p.chips[2].label_te, '6:00 pm తర్వాత');
  // Removing a chip gives the query without its words.
  assert.equal(p.chips[1].query, 'Telugu after 6 pm near Kadapa');
  const r = search('Telugu IMAX after 6 pm near Kadapa', catalog, FIXTURE_NOW);
  // No IMAX screen in Kadapa: the format filter is relaxed and said so.
  assert.deepEqual(r.relaxed, ['format']);
  assert.equal(r.results[0].id, 'demo-tbz-cinemas-kadapa');
  assert.ok(r.shows.length > 0);
  for (const s of r.shows) {
    const ist = new Date(Date.parse(s.starts_at) + 19800000);
    assert.ok(ist.getUTCHours() >= 18, s.starts_at);
    assert.equal(s.language, 'Telugu');
    assert.equal(s.locality, 'Kadapa');
  }
});

test('dates: today, tomorrow, weekdays, Telugu words, day after, explicit dates', () => {
  assert.equal(kinds('tomorrow').date, '2026-12-07');
  assert.equal(kinds('tommorow').date, '2026-12-07');
  assert.equal(kinds('రేపు').date, '2026-12-07');
  assert.equal(kinds('ఈరోజు').date, '2026-12-06');
  assert.equal(kinds('today').date, '2026-12-06');
  assert.equal(kinds('Saturday').date, '2026-12-12');
  assert.equal(kinds('శనివారం').date, '2026-12-12');
  assert.equal(kinds('sunday').date, '2026-12-06');
  assert.equal(kinds('next sunday').date, '2026-12-13');
  assert.equal(kinds('day after tomorrow').date, '2026-12-08');
  assert.equal(kinds('ఎల్లుండి').date, '2026-12-08');
  assert.equal(kinds('8 dec').date, '2026-12-08');
  assert.equal(kinds('dec 9th').date, '2026-12-09');
  assert.equal(kinds('weekend').date, '2026-12-06');
  assert.equal(parse('Saturday').chips[0].label, 'Sat 12 Dec');
});

test('times: after/before/at, am/pm, periods, Telugu order', () => {
  assert.equal(kinds('after 6 pm').time, '1080-1439');
  assert.equal(kinds('after 6').time, '1080-1439');
  assert.equal(kinds('before 11 am').time, '0-660');
  assert.equal(kinds('at 9:30 pm').time, '1290-1349');
  assert.equal(kinds('6pm').time, '1080-1139');
  assert.equal(kinds('evening').time, '960-1199');
  assert.equal(kinds('evning').time, '960-1199');
  assert.equal(kinds('morning').time, '300-719');
  assert.equal(kinds('సాయంత్రం').time, '960-1199');
  assert.equal(kinds('6 తర్వాత').time, '1080-1439');
  assert.deepEqual(kinds('tonight'), { date: '2026-12-06', time: '1080-1439' });
});

test('format, language, price and seats', () => {
  assert.equal(kinds('imax').format, 'IMAX');
  assert.equal(kinds('3D').format, '3D');
  assert.equal(kinds('telugu').language, 'Telugu');
  assert.equal(kinds('telgu').language, 'Telugu');
  assert.equal(kinds('తెలుగు').language, 'Telugu');
  assert.equal(kinds('english').language, 'English');
  assert.equal(kinds('under 200').price, '200');
  assert.equal(kinds('below ₹250').price, '250');
  assert.equal(kinds('200 rs').price, '200');
  assert.equal(kinds('200 లోపు').price, '200');
  assert.equal(kinds('4 seats together').seats, '4+together');
  assert.equal(kinds('for 3').seats, '3');
  assert.equal(kinds('two tickets').seats, '2');
  assert.equal(kinds('couple').seats, '2+together');
  assert.equal(kinds('4 సీట్లు').seats, '4');
  const p = parse('4 seats together under 200 tomorrow');
  assert.deepEqual(p.filters, { seats: 4, together: true, maxPrice: 200, date: ['2026-12-07'] });
  assert.equal(p.chips[0].label, '4 seats together');
});

test('places: towns, districts, aliases, typos and Telugu names', () => {
  assert.equal(kinds('vizag').place, 'Visakhapatnam');
  assert.equal(kinds('hyd').place, 'Hyderabad');
  assert.equal(kinds('kadappa').place, 'Kadapa');
  assert.equal(kinds('cuddapah').place, 'Kadapa');
  assert.equal(kinds('కడప').place, 'Kadapa');
  assert.equal(kinds('bezawada').place, 'Vijayawada');
  assert.equal(kinds('vijayawda').place, 'Vijayawada');
  assert.equal(kinds('sri kalahasti').place, 'Sri Kalahasti');
  assert.equal(parse('vizag').chips[0].label_te, 'విశాఖపట్నం');
  // "kota" is a town and a word of "Kotha Kathalu": film words are never read as places.
  assert.deepEqual(parse('kota katalu').filters, {});
});

test('typos, prefixes and words without spaces find the film', () => {
  for (const q of ['kota katalu', 'kothakathalu', 'kot', 'kotha kadhalu', 'కొత్త కథలు']) {
    assert.equal(search(q, catalog, FIXTURE_NOW).results[0].id, 'demo-kotha-kathalu', q);
  }
  const r = search('ravi theater', catalog, FIXTURE_NOW);
  assert.equal(r.results[0].id, 'cbc-TH20140009790');
  assert.deepEqual(r.results[0].why, ['name']);
  assert.ok(search('kota katalu', catalog, FIXTURE_NOW).results[0].why.includes('name'));
});

test('show results honour every filter and are sorted by match then time', () => {
  const r = search('kotha kathalu tomorrow evening hyd', catalog, FIXTURE_NOW);
  assert.ok(r.shows.length > 0);
  for (const s of r.shows) {
    assert.equal(s.movie_id, 'demo-kotha-kathalu');
    assert.equal(s.locality, 'Hyderabad');
    assert.equal(new Date(Date.parse(s.starts_at) + 19800000).toISOString().slice(0, 10), '2026-12-07');
    assert.ok(s.why.includes('film') && s.why.includes('date') && s.why.includes('time'));
  }
  const cheap = search('under 200', catalog, FIXTURE_NOW);
  assert.ok(cheap.shows.every((s) => s.min_price <= 200));
  const many = search('raktha sindhuram 4 seats', catalog, FIXTURE_NOW);
  assert.ok(many.shows.every((s) => s.free >= 4));
});

test('seats together uses max_together when the API supplied it', () => {
  const p = parse('8 seats together');
  const ids = togetherCandidates(p, catalog, FIXTURE_NOW, 5);
  assert.equal(ids.length, 5);
  const cat = { ...catalog, shows: catalog.shows.map((s) => (ids.includes(s.id) ? { ...s, max_together: s.id === ids[0] ? 8 : 3 } : s)) };
  const r = search('8 seats together', cat, FIXTURE_NOW, p);
  assert.ok(r.shows.some((s) => s.id === ids[0]));
  assert.ok(!r.shows.some((s) => ids.slice(1).includes(s.id)));
  const layout = illustrativeLayout('x', 100);
  const taken = new Set(['A3']);
  assert.equal(maxTogether(layout, () => true), Math.max(...layout.rows.map((r) => r.positions.reduce((m, p, i, a) => {
    let n = 0; for (let j = i; j < a.length && a[j].kind === 'seat'; j++) n++; return Math.max(m, n);
  }, 0))));
  assert.equal(maxTogether(layout, () => false), 0);
  assert.equal(maxTogether(layout, (k) => k === 'A1' || k === 'A2' || k === 'B1'), 2);
  assert.ok(maxTogether(layout, (k) => !taken.has(k) && k.startsWith('A')) >= 4);
});

test('empty, stop-word-only and past shows give nothing; long queries are cut', () => {
  assert.deepEqual(search('', catalog, FIXTURE_NOW).results, []);
  assert.deepEqual(search('the movie', catalog, FIXTURE_NOW).results, []);
  const later = search('kadapa', catalog, Date.parse('2026-12-20T00:00:00Z'));
  assert.equal(later.shows.length, 0);
  assert.equal(parse('x'.repeat(500)).q.length, 200);
});

test('the WordPress copy of search-data.json is byte-identical', () => {
  const a = readFileSync(new URL('./search-data.json', import.meta.url));
  const b = readFileSync(new URL('../../../wordpress-handoff/tbz-booking/includes/search-data.json', import.meta.url));
  assert.ok(a.equals(b), 'copy platform/shared/src/search-data.json to wordpress-handoff/tbz-booking/includes/');
});
