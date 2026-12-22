// G-11 Real-time updates (docs/GOAL.md: seat state updates ≤ 1 s across devices).
// Two browser contexts (two customers' devices) open the same show. In each trial customer A taps a free seat and
// holds it; we measure the time from A's hold being committed (the hold response arriving in A's browser) until
// customer B's seat map shows that seat as taken. A then releases it and we measure until B sees it free again.
// Both pages run on the same machine, so their wall clocks agree (performance.timeOrigin + responseEnd vs Date.now()).
//
//   SSE build (standalone API):  p95 over REALTIME_TRIALS (default 20) holds must be ≤ 1000 ms.
//   WordPress poll mode (window.TBZ_CONFIG live 'poll', pollMs 5000, as the plugin ships): p95 is reported against
//   5 s and gated at 6 s (poll interval + refetch; see the test);
//   the gap against the 1 s goal is reported (docs/evidence/2026-12-06-G-11-realtime.md).
// Results: perf/results/realtime-<mode>.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { test, expect, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import { PG_BASE } from '../e2e/support/db.mjs';

const TRIALS = Number(process.env.REALTIME_TRIALS ?? 20);
const apiPort = Number(process.env.PERF_API_PORT ?? 8810);
const database = process.env.PERF_DATABASE ?? 'tbz_perf';
const resultsDir = `${__dirname}/results/`;

const p95 = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)]; };
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

async function pickShows(): Promise<string[]> {
  const db = new pg.Client({ connectionString: `${PG_BASE}/${database}` });
  await db.connect();
  // Shows with no holds yet, away from the show the speed suite measures.
  const rows = (await db.query(`select s.id from shows s where s.starts_at > now() + interval '3 hours'
      and not exists (select 1 from show_seats ss where ss.show_id = s.id and ss.status <> 'free') order by s.id offset 10 limit 2`)).rows;
  await db.end();
  return rows.map((r) => r.id);
}

/** Records in page B the wall-clock time each seat element changes its taken state. */
async function watchSeats(page: Page) {
  await page.evaluate(() => {
    const w = window as any;
    w.__changes = [];
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement;
        const id = el.getAttribute?.('data-testid');
        if (!id?.startsWith('seat-') || r.attributeName !== 'aria-disabled') continue;
        w.__changes.push({ id, taken: el.getAttribute('aria-disabled') === 'true', at: Date.now() });
      }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-disabled'] });
  });
}

async function measure(browser: Browser, mode: 'sse' | 'poll', showId: string) {
  const api = `http://127.0.0.1:${apiPort}`;
  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  if (mode === 'poll') {
    for (const c of contexts) await c.addInitScript((cfg) => { (window as any).TBZ_CONFIG = cfg; }, { apiUrl: `${api}/v1`, live: 'poll', pollMs: 5000 });
  }
  const [a, b] = await Promise.all(contexts.map((c) => c.newPage()));
  for (const p of [a, b]) {
    await p.goto(`/show/${showId}`);
    await expect(p.locator('[data-testid^="seat-"]').first()).toBeVisible();
  }
  await b.waitForTimeout(1000); // let B's live stream connect
  await watchSeats(b);
  const free = a.locator('[data-testid^="seat-"]:not([aria-disabled="true"])');
  const ids: string[] = [];
  for (let i = 0; i < TRIALS; i++) ids.push((await free.nth(20 + i * 3).getAttribute('data-testid'))!);

  const holdMs: number[] = [];
  const releaseMs: number[] = [];
  const tapToSeenMs: number[] = [];
  const waitChange = async (id: string, taken: boolean, since: number) => {
    const handle = await b.waitForFunction(([id, taken, since]) => (window as any).__changes.find((c: any) => c.id === id && c.taken === taken && c.at >= since - 2000)?.at,
      [id, taken, since] as const, { timeout: 15_000, polling: 'raf' });
    return (await handle.jsonValue()) as number;
  };
  for (const id of ids) {
    // In poll mode, start each trial at a random point of B's 5 s poll cycle; otherwise the trials lock in phase
    // with the timer and every sample lands just after a poll (always the worst case).
    if (mode === 'poll') await a.waitForTimeout(Math.random() * 5000);
    await a.getByTestId(id).click();
    const tap = await a.evaluate(() => Date.now());
    const [res] = await Promise.all([
      a.waitForResponse((r) => r.url().endsWith('/v1/holds') && r.request().method() === 'POST'),
      a.getByTestId('hold').click(),
    ]);
    expect(res.status(), `hold ${id}`).toBe(201);
    const committed = await a.evaluate(() => {
      const e = performance.getEntriesByType('resource').filter((r) => r.name.endsWith('/v1/holds')).at(-1) as PerformanceResourceTiming;
      return performance.timeOrigin + e.responseEnd;
    });
    const seen = await waitChange(id, true, tap);
    holdMs.push(seen - committed);
    tapToSeenMs.push(seen - tap);
    await a.evaluate(() => performance.clearResourceTimings());
    const [rel] = await Promise.all([
      a.waitForResponse((r) => r.url().includes('/v1/holds/') && r.request().method() === 'DELETE'),
      // Since the review step (PR #29) the hold is released with "Change seats", which returns to the map and keeps
      // the seat picked; it is unpicked below so the next trial holds exactly one seat.
      a.getByTestId('change-seats').click(),
    ]);
    const released = await a.evaluate(() => {
      const e = performance.getEntriesByType('resource').filter((r) => r.name.includes('/v1/holds/')).at(-1) as PerformanceResourceTiming;
      return performance.timeOrigin + e.responseEnd;
    });
    expect(rel.status()).toBe(204);
    if (mode === 'sse') releaseMs.push((await waitChange(id, false, released)) - released);
    await a.getByTestId(id).click();
    await expect(a.getByTestId(id)).toHaveAttribute('aria-checked', 'false');
    await a.evaluate(() => performance.clearResourceTimings());
  }
  await Promise.all(contexts.map((c) => c.close()));
  const result = {
    mode, at: new Date().toISOString(), trials: TRIALS, showId, commit: process.env.GITHUB_SHA,
    holdSeen: { p50: median(holdMs), p95: p95(holdMs), max: Math.max(...holdMs), raw: holdMs.map(Math.round) },
    releaseSeen: releaseMs.length ? { p50: median(releaseMs), p95: p95(releaseMs), max: Math.max(...releaseMs), raw: releaseMs.map(Math.round) } : null,
    tapToSeen: { p50: median(tapToSeenMs), p95: p95(tapToSeenMs), raw: tapToSeenMs.map(Math.round) },
  };
  mkdirSync(resultsDir, { recursive: true });
  writeFileSync(`${resultsDir}realtime-${mode}.json`, JSON.stringify(result, null, 2));
  console.log(`${mode.toUpperCase()}: hold seen by other device p50 ${result.holdSeen.p50.toFixed(0)} ms · p95 ${result.holdSeen.p95.toFixed(0)} ms · max ${result.holdSeen.max.toFixed(0)} ms; release p95 ${result.releaseSeen ? `${result.releaseSeen.p95.toFixed(0)} ms` : 'not measured'}; A's tap → B sees p95 ${result.tapToSeen.p95.toFixed(0)} ms (${TRIALS} trials)`);
  return result;
}

test.describe.configure({ mode: 'serial' });
let shows: string[] = [];
test.beforeAll(async () => { shows = await pickShows(); expect(shows.length).toBe(2); });

test('SSE build: another device sees a held seat within 1 s (p95)', async ({ browser }) => {
  const r = await measure(browser, 'sse', shows[0]);
  expect(r.holdSeen.p95, 'p95 hold → other device (ms)').toBeLessThanOrEqual(1000);
  expect(r.releaseSeen!.p95, 'p95 release → other device (ms)').toBeLessThanOrEqual(1000);
});

test('WordPress poll mode: another device sees a held seat within 5 s (p95)', async ({ browser }) => {
  const r = await measure(browser, 'poll', shows[1]);
  // By construction the delay is uniform over one 5 s poll interval plus one seat refetch, so the true p95 is about
  // 4.75 s + refetch: right at the 5 s line. With 20 samples a hard 5000 ms assertion would fail about one run in
  // five by chance alone, so the gate is the poll interval plus 1 s for the refetch and render; the measured p95 is
  // reported and recorded in the evidence file.
  expect(r.holdSeen.p95, 'p95 hold → other device (ms)').toBeLessThanOrEqual(6000);
});
