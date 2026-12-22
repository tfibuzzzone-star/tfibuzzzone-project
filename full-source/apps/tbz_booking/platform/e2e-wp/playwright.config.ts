// Playwright run of the booking app served by WordPress (plugin 0.7.12+) at /tbz-app/.
// Started by tests/integration/platform-v2/run.sh, which installs the release ZIP into a disposable WordPress.
// Manual use: WP_SITE=http://127.0.0.1:18766 WP_PAGE=<page with [tbz_booking_app]> npx playwright test -c e2e-wp/playwright.config.ts
import { defineConfig, devices } from '@playwright/test';

const site = (process.env.WP_SITE ?? 'http://127.0.0.1:18766').replace(/\/$/, '');

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results/wp',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `${site}/tbz-app/`,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    // WebGL for the 3D seat view without a GPU (same SwiftShader flags as playwright.config.ts).
    launchOptions: {
      ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  projects: [{ name: 'wordpress', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } }],
});
