#!/usr/bin/env node
// Measures the booking path for GOAL target 2 (docs/GOAL.md): taps and time from the home page to two seats held.
// Scripted Playwright run: waits for each next control to appear, then taps it (no think time), so the time is the
// app's own share of "time to hold two seats" (network + rendering), not a person's reading time.
//
//   node e2e/support/measure-booking-path.mjs <webUrl> [--runs 5] [--path card|hero] [--network 4g|none] [--cpu 4]
//
// Paths: card = home film card → film page show → Best seats (2) → Hold/Continue;
//        hero = home hero showtime (featured film) → Best seats (2) → Continue.
// Network "4g" emulates a mid-range Android on 4G via Chrome DevTools: 150 ms RTT, 9 Mbit/s down, 1.5 Mbit/s up;
// --cpu slows the CPU by that factor. Prints one JSON line per run and a median summary.
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const url = args[0]?.startsWith('http') ? args[0].replace(/\/$/, '') : 'http://127.0.0.1:8798';
const runs = Number(opt('--runs', 5));
const path = opt('--path', 'card');
const network = opt('--network', '4g');
const cpu = Number(opt('--cpu', 4));
const width = Number(opt('--width', 390));

const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
const results = [];
for (let r = 0; r < runs; r++) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: width < 500, hasTouch: width < 500 });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  if (network === '4g') await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  let taps = 0;
  const marks = {};
  const tap = async (selector) => { const el = page.locator(selector).first(); await el.waitFor({ state: 'visible', timeout: 60_000 }); await el.click(); taps++; };
  const t0 = Date.now();
  await page.goto(url + '/');
  if (path === 'hero') {
    await tap('[data-testid^="hero-show-"]');
  } else {
    await tap('[data-testid^="movie-"]');
    marks.film = Date.now() - t0;
    await tap('[data-testid^="show-"]');
  }
  await page.locator('[data-testid^="seat-"]').first().waitFor({ state: 'visible', timeout: 60_000 });
  marks.seatMap = Date.now() - t0;
  await tap('[data-testid="best-seats"]');
  await tap('[data-testid="hold"]');
  // Held = the Confirm button is enabled (the review step can open optimistically while the hold is on its way).
  await page.locator('[data-testid="confirm"]:not([aria-disabled="true"])').first().waitFor({ state: 'visible', timeout: 60_000 });
  marks.held = Date.now() - t0;
  const review = await page.getByTestId('review').count();
  const cls = await page.evaluate(() => window.__cls);
  const lcp = await page.evaluate(() => new Promise((res) => new PerformanceObserver((l) => { const e = l.getEntries(); res(Math.round(e[e.length - 1]?.startTime ?? 0)); }).observe({ type: 'largest-contentful-paint', buffered: true })));
  results.push({ run: r + 1, path, taps, review: review > 0, ...marks, cls: Number(cls.toFixed(3)), homeLcp: lcp });
  console.log(JSON.stringify(results.at(-1)));
  await context.close();
}
await browser.close();
const med = (k) => { const v = results.map((x) => x[k]).filter((x) => typeof x === 'number').sort((a, b) => a - b); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };
console.log(JSON.stringify({ summary: true, url, path, network, cpu, width, runs, taps: med('taps'), medianHeldMs: med('held'), medianSeatMapMs: med('seatMap'), medianCls: med('cls') }));
