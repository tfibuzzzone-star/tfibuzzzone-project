#!/usr/bin/env node
// Renders the first-frame stills of the synthetic hall (section 2: a pre-rendered WebP ≤ 60 KB per reference row,
// shown within 0.3 s while the splats load). Uses the stand-alone harness and Playwright's Chromium, then re-runs
// make-synthetic-hall.ts so the manifest lists the stills.
//
//   cd platform && node seatview/test-fixtures/make-synthetic-hall.ts && node seatview/test-fixtures/render-stills.mjs
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { illustrativeLayout } from '@tbz/shared';

const platform = fileURLToPath(new URL('../../', import.meta.url));
const SCREEN_ID = 'demo-tbz-imax-hyderabad-s1';
const out = join(platform, 'app/public/halls', SCREEN_ID);
const port = 8896;
const MAX = 60 * 1024;

// Same reference seats as geometry.referenceSeats (centre seat of the front, middle and back rows).
const layout = illustrativeLayout(`${SCREEN_ID}-v1`, 486);
const centre = (row) => row.positions.filter((p) => p.kind === 'seat').reduce((a, b) => (Math.abs(b.x) < Math.abs(a.x) ? b : a)).key;
const rows = layout.rows;
const seats = [centre(rows[0]), centre(rows[Math.floor((rows.length - 1) / 2)]), centre(rows[rows.length - 1])];

const server = spawn(process.execPath, [join(platform, 'seatview/test-fixtures/harness/serve-harness.mjs'), String(port)], { stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 800));
const launch = { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}) };
const browser = await chromium.launch(launch);
try {
  for (const seat of seats) {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    await page.goto(`http://127.0.0.1:${port}/?seat=${seat}&tier=high`);
    await page.waitForFunction(() => window.__tbzTest?.realHall?.state().phase === 'full', null, { timeout: 120_000 });
    // Let the screen light settle on a mid-trailer frame (a warm title scene).
    await page.evaluate(() => window.viewer.setTrailerColor([0.55, 0.16, 0.08]));
    const f = await page.evaluate(() => window.__tbzTest.realHall.state().frames);
    await page.waitForFunction((n) => window.__tbzTest.realHall.state().frames > n + 3, f, { timeout: 120_000 });
    const png = await page.locator('canvas').screenshot({ type: 'png' });
    let quality = 0.85;
    let webp;
    for (;;) {
      webp = Buffer.from(await page.evaluate(async ([b64, q]) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL('image/webp', q).split(',')[1];
      }, [png.toString('base64'), quality]), 'base64');
      if (webp.length <= MAX || quality < 0.2) break;
      quality -= 0.1;
    }
    const row = seat.replace(/\d+$/, '');
    writeFileSync(join(out, `still-${row}.webp`), webp);
    console.log(`still-${row}.webp from seat ${seat}: ${webp.length} bytes (quality ${quality.toFixed(2)})`);
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
const r = spawnSync(process.execPath, [join(platform, 'seatview/test-fixtures/make-synthetic-hall.ts')], { stdio: 'inherit', cwd: platform });
process.exit(r.status ?? 1);
