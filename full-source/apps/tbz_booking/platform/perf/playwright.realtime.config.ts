// G-11 real-time suite (perf/realtime.spec.ts): two browser contexts on one show, seat updates measured end to end.
// Starts its own seeded API (PERF_API_PORT 8810, database tbz_perf) and the production-style web export
// (PERF_WEB_PORT 8811); PERF_SKIP_BUILD=1 reuses app/dist-perf (for example right after npm run test:perf).
import { defineConfig, devices } from '@playwright/test';

const apiPort = Number(process.env.PERF_API_PORT ?? 8810);
const webPort = Number(process.env.PERF_WEB_PORT ?? 8811);
const launchOptions = process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {};

export default defineConfig({
  testDir: '.',
  testMatch: /realtime\.spec\.ts/,
  outputDir: '../test-results/realtime',
  timeout: 600_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { outputFolder: '../playwright-report/realtime', open: 'never' }]],
  use: { baseURL: `http://127.0.0.1:${webPort}`, ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, launchOptions, trace: 'retain-on-failure' },
  webServer: [
    { command: 'node perf/support/stack.mjs api', cwd: '..', url: `http://127.0.0.1:${apiPort}/health`, timeout: 180_000, reuseExistingServer: false, stdout: 'pipe', stderr: 'pipe' },
    { command: 'node perf/support/stack.mjs web', cwd: '..', url: `http://127.0.0.1:${webPort}/`, timeout: 300_000, reuseExistingServer: false, stdout: 'pipe', stderr: 'pipe' },
  ],
});
