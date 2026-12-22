// G-03 Speed measurement (docs/GOAL.md aspect 3). Usage (from platform/): npm run test:perf
//
// What it measures, on a mid-range Android phone (Lighthouse "Moto G Power" profile: 412×823 @1.75x, 4× CPU
// slowdown) over Lighthouse's mobile 4G profile (150 ms RTT, 1.6 Mbit/s down, 750 kbit/s up):
//   1. Lighthouse (simulated throttling) on home, film and show (seat map) pages: LCP, CLS, TBT.
//   2. Playwright with applied throttling (CDP: 4× CPU, 562.5 ms request latency, 1.47 Mbit/s down — Lighthouse's
//      packet-level equivalent of the same 4G profile):
//        - seat map interactive: navigation start → first free seat rendered and clickable (then clicked to prove it);
//        - INP: tap a free seat → next paint, from PerformanceObserver 'event' entries (worst of 3 taps per run).
// Every metric is the p75 over PERF_RUNS runs (default 5, cold cache each run).
//
// Pass/fail:
//   - Budgets from GOAL: LCP ≤ 2000 ms, INP ≤ 150 ms, CLS ≤ 0.05, seat map interactive ≤ 1500 ms. Always reported.
//     They fail the run only with PERF_ENFORCE_BUDGETS=1 (use on a reference machine).
//   - Regression gate (default, used in CI): fails when a p75 is worse than perf/baseline.json by more than
//     PERF_TOLERANCE (default 0.5 = 50 %; CLS: +0.05 absolute), timing limits scaled by the runner's CPU capacity
//     (Lighthouse benchmarkIndex vs the baseline's, clamped to 1–PERF_MAX_SCALE 1.5; B-018). CI machines vary, so CI compares with the baseline
//     instead of the absolute budgets. PERF_UPDATE_BASELINE=1 writes the current numbers as the new baseline.
// Stack: own seeded API (8810, database tbz_perf) + production-style static server with gzip (8811); see
// perf/support/stack.mjs. Results: perf/results/perf-<time>.json, summary.md and one Lighthouse HTML per page.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import { chromium } from '@playwright/test';
import { startStack, perfConfig } from './support/stack.mjs';
import { PG_BASE } from '../e2e/support/db.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const RUNS = Number(process.env.PERF_RUNS ?? 5);
const TOLERANCE = Number(process.env.PERF_TOLERANCE ?? 0.5);
const CHROME = process.env.PERF_CHROME_PATH ?? chromium.executablePath();
export const BUDGETS = { lcp: 2000, inp: 150, cls: 0.05, seatMapInteractive: 1500 };
// Lighthouse mobileSlow4G (packet-level values used when throttling is applied rather than simulated).
const NET = { latency: 562.5, downloadThroughput: (1474.56 * 1024) / 8, uploadThroughput: (675 * 1024) / 8, offline: false };
const CPU_SLOWDOWN = 4;
const MOTO = { viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36' };

const p75 = (values) => {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(0.75 * sorted.length) - 1)] : NaN;
};
const at = new Date().toISOString();
const outDir = `${here}results`;
mkdirSync(outDir, { recursive: true });

const stack = await startStack(perfConfig);
const failures = [];
let report;
try {
  const db = new pg.Client({ connectionString: `${PG_BASE}/${perfConfig.database}` });
  await db.connect();
  // The seat map page: the first future show with the most free seats (a realistic, full-size hall).
  const show = (await db.query(`select s.id, s.movie_id from shows s join show_seats ss on ss.show_id = s.id
      where s.starts_at > now() + interval '2 hours' and ss.status = 'free' group by s.id order by count(*) desc, s.starts_at limit 1`)).rows[0];
  await db.end();
  const pages = { home: '/', film: `/movie/${show.movie_id}`, show: `/show/${show.id}` };

  // 1. Lighthouse, simulated throttling, Moto G Power + 4G (Lighthouse defaults).
  const lh = {};
  const chrome = await chromeLauncher.launch({ chromePath: CHROME, chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu'] });
  let benchmarkIndex;
  try {
    for (const [name, path] of Object.entries(pages)) {
      lh[name] = [];
      for (let i = 0; i < RUNS; i++) {
        const result = await lighthouse(`${stack.web}${path}`, { port: chrome.port, output: 'html', onlyCategories: ['performance'], logLevel: 'error' });
        const a = result.lhr.audits;
        benchmarkIndex ??= result.lhr.environment?.benchmarkIndex;
        if (result.lhr.runtimeError) failures.push(`Lighthouse ${name}: ${result.lhr.runtimeError.message}`);
        lh[name].push({ lcp: a['largest-contentful-paint'].numericValue, cls: a['cumulative-layout-shift'].numericValue,
          tbt: a['total-blocking-time'].numericValue, fcp: a['first-contentful-paint'].numericValue, score: result.lhr.categories.performance.score });
        if (i === RUNS - 1) writeFileSync(`${outDir}/lighthouse-${name}.html`, result.report);
        console.log(`Lighthouse ${name} run ${i + 1}/${RUNS}: LCP ${a['largest-contentful-paint'].numericValue.toFixed(0)} ms · CLS ${a['cumulative-layout-shift'].numericValue.toFixed(3)} · TBT ${a['total-blocking-time'].numericValue.toFixed(0)} ms`);
      }
    }
  } finally {
    await chrome.kill();
  }

  // 2. Playwright, applied throttling: seat map interactive + INP on the show page.
  const browser = await chromium.launch({ executablePath: CHROME });
  const interaction = [];
  try {
    for (let i = 0; i < RUNS; i++) {
      const context = await browser.newContext(MOTO);
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', NET);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
      await page.addInitScript(() => {
        const w = window;
        w.__perf = { seatReady: null, events: [] };
        new PerformanceObserver((list) => { for (const e of list.getEntries()) if (e.interactionId) w.__perf.events.push({ name: e.name, duration: e.duration, id: e.interactionId }); })
          .observe({ type: 'event', durationThreshold: 16, buffered: true });
        const probe = () => {
          if (w.__perf.seatReady == null && document.querySelector('[data-testid^="seat-"]:not([aria-disabled="true"])')) {
            w.__perf.seatReady = performance.now(); // ms since navigation start
            mo.disconnect();
          }
        };
        const mo = new MutationObserver(probe);
        document.addEventListener('DOMContentLoaded', () => { mo.observe(document.body, { childList: true, subtree: true }); probe(); });
      });
      await page.goto(`${stack.web}${pages.show}`, { waitUntil: 'commit' });
      const free = page.locator('[data-testid^="seat-"]:not([aria-disabled="true"])');
      await free.first().waitFor({ timeout: 60_000 });
      const seatReady = await page.evaluate(() => window.__perf.seatReady);
      // Let the page settle (fonts, live stream) before measuring tap responsiveness, as a real user would.
      await page.waitForTimeout(1500);
      const taps = [];
      for (let t = 0; t < 3; t++) {
        const seat = page.getByTestId(await free.nth(4 + t * 3).getAttribute('data-testid'));
        await seat.scrollIntoViewIfNeeded(); // the phone-width seat map scrolls sideways
        const b = await seat.boundingBox();
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
        await page.waitForTimeout(600);
        taps.push(await seat.getAttribute('aria-checked'));
      }
      const events = await page.evaluate(() => window.__perf.events);
      const byInteraction = new Map();
      for (const e of events) byInteraction.set(e.id, Math.max(byInteraction.get(e.id) ?? 0, e.duration));
      // Event Timing reports only events ≥ 16 ms; an interaction below that is recorded as 16 ms (upper bound).
      const inp = byInteraction.size ? Math.max(16, ...byInteraction.values()) : 16;
      if (!taps.every((v) => v === 'true')) failures.push(`run ${i + 1}: a tapped seat was not selected (${taps})`);
      interaction.push({ seatMapInteractive: seatReady, inp, interactions: byInteraction.size });
      console.log(`Seat map run ${i + 1}/${RUNS}: interactive at ${seatReady?.toFixed(0)} ms · INP ${inp.toFixed(0)} ms (${byInteraction.size} interactions ≥ 16 ms)`);
      await context.close();
    }
  } finally {
    await browser.close();
  }

  const summary = {};
  for (const [name, runs] of Object.entries(lh)) {
    summary[name] = { lcp: p75(runs.map((r) => r.lcp)), cls: p75(runs.map((r) => r.cls)), tbt: p75(runs.map((r) => r.tbt)), fcp: p75(runs.map((r) => r.fcp)) };
  }
  summary.show.inp = p75(interaction.map((r) => r.inp));
  summary.show.seatMapInteractive = p75(interaction.map((r) => r.seatMapInteractive));

  // Budgets (GOAL) and regression gate (baseline).
  const budget = [];
  for (const name of Object.keys(pages)) {
    budget.push({ page: name, metric: 'lcp', value: summary[name].lcp, budget: BUDGETS.lcp });
    budget.push({ page: name, metric: 'cls', value: summary[name].cls, budget: BUDGETS.cls });
  }
  budget.push({ page: 'show', metric: 'inp', value: summary.show.inp, budget: BUDGETS.inp });
  budget.push({ page: 'show', metric: 'seatMapInteractive', value: summary.show.seatMapInteractive, budget: BUDGETS.seatMapInteractive });
  for (const b of budget) b.pass = b.value <= b.budget;

  const baselineFile = `${here}baseline.json`;
  const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, 'utf8')) : null;
  const regressions = [];
  // B-018: runner capacity. Lighthouse measures the host's CPU (benchmarkIndex) before every run; on a slower runner
  // than the baseline machine the CPU-bound timings scale up, so the regression limits for timing metrics are scaled
  // by baselineIndex / currentIndex, clamped to [1, PERF_MAX_SCALE] (default 1.5). CLS is not scaled.
  const baseIndex = baseline?.machine?.lighthouseBenchmarkIndex;
  const rawScale = baseIndex && benchmarkIndex ? baseIndex / benchmarkIndex : 1;
  const scale = Math.min(Number(process.env.PERF_MAX_SCALE ?? 1.5), Math.max(1, rawScale));
  console.log(`Runner capacity: Lighthouse benchmarkIndex ${benchmarkIndex ?? '?'} vs baseline ${baseIndex ?? '?'} → factor ${rawScale.toFixed(2)}, regression limits × ${scale.toFixed(2)}`);
  if (baseline) {
    for (const [name, metrics] of Object.entries(summary)) {
      for (const [metric, value] of Object.entries(metrics)) {
        const base = baseline.p75?.[name]?.[metric];
        if (base == null) continue;
        const limit = metric === 'cls' ? base + 0.05 : base * scale * (1 + TOLERANCE) + 50;
        if (value > limit) regressions.push(`${name} ${metric}: ${value.toFixed(metric === 'cls' ? 3 : 0)} > baseline ${base.toFixed(metric === 'cls' ? 3 : 0)} (limit ${limit.toFixed(metric === 'cls' ? 3 : 0)})`);
      }
    }
  }

  let commit = process.env.GITHUB_SHA;
  try { commit ??= execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim(); } catch {}
  report = {
    at, commit, runs: RUNS, machine: { cpu: cpus()[0]?.model, cores: cpus().length, node: process.version, ci: !!process.env.CI, lighthouseBenchmarkIndex: benchmarkIndex },
    device: 'Moto G Power (Lighthouse mobile): 412x823 @1.75x, 4x CPU slowdown',
    network: 'Lighthouse mobile 4G: 150 ms RTT, 1.6 Mbit/s down, 750 kbit/s up (simulated for Lighthouse; applied 562.5 ms / 1.47 Mbit/s for Playwright)',
    pages, budgets: BUDGETS, p75: summary, budget, regressions, capacity: { benchmarkIndex, baselineBenchmarkIndex: baseIndex, rawScale, scale }, raw: { lighthouse: lh, interaction }, failures,
  };
  writeFileSync(`${outDir}/perf-${at.replace(/[:.]/g, '-')}.json`, JSON.stringify(report, null, 2));
  writeFileSync(`${outDir}/perf-latest.json`, JSON.stringify(report, null, 2));
  const md = [
    `# G-03 speed, ${at}`, '', `Commit ${commit ?? 'unknown'} · ${RUNS} runs · ${report.device} · ${report.network}`, '',
    '| Page | Metric | p75 | Budget | Result |', '| --- | --- | --- | --- | --- |',
    ...budget.map((b) => `| ${b.page} | ${b.metric} | ${b.metric === 'cls' ? b.value.toFixed(3) : `${b.value.toFixed(0)} ms`} | ${b.metric === 'cls' ? b.budget : `${b.budget} ms`} | ${b.pass ? 'pass' : 'FAIL'} |`),
    ...Object.keys(pages).map((n) => `| ${n} | tbt (info) | ${summary[n].tbt.toFixed(0)} ms | – | – |`),
    '', `Runner capacity: Lighthouse benchmarkIndex ${benchmarkIndex ?? '?'} (baseline ${baseIndex ?? '?'}) → regression limits × ${scale.toFixed(2)}.`, '', regressions.length ? `Regressions vs baseline:\n- ${regressions.join('\n- ')}` : (baseline ? 'No regression beyond the baseline.' : 'No baseline stored.'), '',
  ].join('\n');
  writeFileSync(`${outDir}/summary.md`, md);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: 'a' });
  console.log(`\n${md}`);

  if (process.env.PERF_UPDATE_BASELINE === '1') {
    writeFileSync(baselineFile, JSON.stringify({ updated: at, commit, machine: report.machine, runs: RUNS, p75: summary }, null, 2) + '\n');
    console.log(`Baseline written to ${baselineFile}`);
  } else if (regressions.length) {
    failures.push(...regressions.map((r) => `regression: ${r}`));
  }
  if (process.env.PERF_ENFORCE_BUDGETS === '1') failures.push(...budget.filter((b) => !b.pass).map((b) => `budget: ${b.page} ${b.metric} ${b.value} > ${b.budget}`));
} catch (error) {
  failures.push(String(error?.stack ?? error));
} finally {
  stack.stop();
}

if (failures.length) {
  console.error(`PERF FAILED:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('PERF PASSED (budgets reported above; gate = baseline regression).');
