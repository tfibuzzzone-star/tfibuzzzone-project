// Fast first paint and the seat map (G-03 B-013/B-014/B-015, G-10 B-017, PR #31 resilience):
// the boot shell in index.html draws the page before the app bundle, the app adopts its seat map and the seats
// tapped on it, seats zoom to ≥ 44 px on a phone, the keyboard and screen-reader state still work, busy answers
// are retried and the seat map falls back to polling when the live stream is refused.
import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures.ts';

const json = (route: Route, status: number, body: object, headers: Record<string, string> = {}) =>
  route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });
const allowFakedHttpErrors = (errors: string[]) => {
  const keep = errors.filter((e) => !/Failed to load resource|net::ERR_FAILED|EventSource/.test(e));
  errors.splice(0, errors.length, ...keep);
};

async function firstShowId(page: Page): Promise<string> {
  await page.goto('/');
  await page.locator('[data-testid^="movie-"]').first().click();
  const id = await page.locator('[data-testid^="show-"]').first().getAttribute('data-testid');
  return id!.replace('show-', '');
}

test('boot shell paints the show and a working seat map before the app bundle; the app adopts the tapped seat', async ({ page }) => {
  const showId = await firstShowId(page);
  // Hold the app bundle back: what is on screen comes from index.html alone.
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route('**/_expo/static/js/**', async (route) => { await gate; await route.continue(); });
  await page.goto(`/show/${showId}`);
  await expect(page.locator('#tbz-boot')).toBeVisible();
  const seat = page.locator('#tbz-boot [data-testid^="seat-"]:not([aria-disabled="true"])').nth(3);
  await expect(seat).toBeVisible();
  const key = (await seat.getAttribute('data-testid'))!.slice(5);
  await seat.click();
  await expect(seat).toHaveAttribute('aria-checked', 'true');
  release();
  // The app takes over: same seat still selected, the sticky bar knows it, no second seat map.
  await expect(page.getByTestId('booking-bar')).toBeVisible();
  await expect(page.locator('#tbz-boot')).toHaveCount(0);
  await expect(page.getByTestId(`seat-${key}`)).toHaveCount(1);
  await expect(page.getByTestId(`seat-${key}`)).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('bar-seats')).toContainText(key);
  await expect(page.getByTestId('hold')).toBeEnabled();
});

test('seat map: keyboard toggles a seat (role checkbox, aria-checked) and taken seats are disabled', async ({ page }) => {
  const showId = await firstShowId(page);
  await page.goto(`/show/${showId}`);
  await expect(page.getByTestId('best-seats')).toBeVisible();
  const seat = page.locator('[data-testid^="seat-"]:not([aria-disabled="true"])').nth(5);
  await expect(seat).toHaveAttribute('role', 'checkbox');
  await expect(seat).toHaveAttribute('aria-label', /^Row [A-Z]+ seat \d+, (classic|premium|recliner)$/);
  await seat.focus();
  await page.keyboard.press('Space');
  await expect(seat).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Enter');
  await expect(seat).toHaveAttribute('aria-checked', 'false');
  const taken = page.locator('[data-testid^="seat-"][aria-disabled="true"]');
  if (await taken.count()) await expect(taken.first()).toBeDisabled();
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('B-017: zoom makes every seat a ≥ 44 × 44 px target, the map pans, and a tap still selects', async ({ page }) => {
    const showId = await firstShowId(page);
    await page.goto(`/show/${showId}`);
    await expect(page.getByTestId('best-seats')).toBeVisible();
    const seat = page.locator('[data-testid^="seat-"]:not([aria-disabled="true"])').nth(10);
    const before = (await seat.boundingBox())!;
    expect(before.width).toBeLessThan(44); // the whole hall fits first
    const zoomIn = page.getByTestId('map-zoom-in');
    await expect(zoomIn).toHaveAttribute('aria-label', 'Zoom in on the seat map');
    for (let i = 0; i < 4 && await zoomIn.isEnabled(); i++) await zoomIn.click();
    await expect(zoomIn).toBeDisabled();
    const sizes = await page.locator('[data-testid^="seat-"]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
    // The page itself never scrolls sideways; the map does.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await seat.scrollIntoViewIfNeeded();
    await seat.tap();
    await expect(seat).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('map-zoom-out').click();
    await expect(page.getByTestId('map-zoom-out')).toBeEnabled();
  });

  test('Telugu: zoom buttons are labelled in Telugu', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('lang-toggle').click();
    await page.locator('[data-testid^="hero-show-"]').first().click();
    await expect(page.getByTestId('map-zoom-in')).toHaveAttribute('aria-label', 'సీట్ మ్యాప్‌ను పెద్దది చేయండి');
  });
});

test('503 busy is retried (Retry-After) before the customer sees an error', async ({ page, consoleErrors }) => {
  const showId = await firstShowId(page);
  let calls = 0;
  await page.route(`**/v1/shows/${showId}`, (route) => (++calls <= 2
    ? json(route, 503, { error: 'busy', message: 'The booking service is busy. Please try again in a moment.' }, { 'Retry-After': '1' })
    : route.continue()));
  await page.goto(`/show/${showId}`);
  await expect(page.getByTestId('best-seats')).toBeVisible({ timeout: 20_000 });
  expect(calls).toBeGreaterThanOrEqual(3);
  await expect(page.getByTestId('error-state')).toHaveCount(0);
  allowFakedHttpErrors(consoleErrors);
});

test('503 busy that does not clear shows the recovery message with Try again', async ({ page, consoleErrors }) => {
  const showId = await firstShowId(page);
  await page.route(`**/v1/shows/${showId}`, (route) => json(route, 503, { error: 'busy', message: 'busy' }, { 'Retry-After': '1' }));
  await page.goto(`/show/${showId}`);
  await expect(page.getByTestId('error-busy')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('error-action')).toBeVisible();
  allowFakedHttpErrors(consoleErrors);
});

test('live stream refused (503): seat status is polled instead', async ({ page, consoleErrors }) => {
  const showId = await firstShowId(page);
  await page.route(`**/v1/shows/${showId}/stream`, (route) => json(route, 503, { error: 'busy', message: 'Live updates are paused' }, { 'Retry-After': '30' }));
  const polls: number[] = [];
  page.on('request', (r) => { if (r.url().endsWith(`/v1/shows/${showId}/seats`)) polls.push(Date.now()); });
  await page.goto(`/show/${showId}`);
  await expect(page.getByTestId('best-seats')).toBeVisible();
  const start = polls.length;
  await expect.poll(() => polls.length - start, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  allowFakedHttpErrors(consoleErrors);
});
