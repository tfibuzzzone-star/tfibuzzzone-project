// Playwright Test configuration for the E2E and accessibility suites (docs/TESTING.md).
// Playwright starts its own seeded API (database tbz_e2e) and a fresh web export, on ports that do not clash
// with the dev servers (API 8787, web 8081).
import { defineConfig, devices } from '@playwright/test';

const apiPort = Number(process.env.E2E_API_PORT ?? 8797);
const webPort = Number(process.env.E2E_WEB_PORT ?? 8798);
const reuse = process.env.E2E_REUSE === '1';
const launchOptions = process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {};
// The 3D seat view (e2e/seatview.spec.ts) needs WebGL. Headless Chromium on CI has no GPU, so it renders with the
// SwiftShader software rasteriser; recent Chromium only allows that with this flag.
const webglLaunchOptions = { ...launchOptions, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] };

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    viewport: { width: 1280, height: 900 },
    // Fallback for machines where the Playwright browser download is unavailable.
    launchOptions,
  },
  projects: [
    { name: 'e2e', testIgnore: /a11y\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, launchOptions: webglLaunchOptions } },
    { name: 'a11y', testMatch: /a11y\.spec\.ts/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
  ],
  webServer: [
    {
      command: `node e2e/support/start-api.mjs ${apiPort} ${process.env.E2E_DATABASE ?? 'tbz_e2e'}`,
      url: `http://127.0.0.1:${apiPort}/health`,
      reuseExistingServer: reuse,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: `node e2e/support/start-web.mjs ${webPort} ${apiPort}`,
      url: `http://127.0.0.1:${webPort}/`,
      reuseExistingServer: reuse,
      timeout: 300_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
