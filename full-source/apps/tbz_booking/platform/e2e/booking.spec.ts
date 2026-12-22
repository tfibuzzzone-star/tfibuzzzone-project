// End-to-end customer journeys in the web app (ported from app/e2e/booking.e2e.cjs).
import { test, expect, cinemaCards } from './fixtures.ts';

test('book three best seats: home → movie → show → hold → confirm → reference', async ({ page }, info) => {
  await page.goto('/');
  await page.getByTestId('hero-book').click();
  const show = page.locator('[data-testid^="show-"]').first();
  await show.click();
  await expect(page.getByTestId('best-seats')).toBeVisible();
  await page.getByTestId('count-3').click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('hold').click();
  await page.getByTestId('confirm').click();
  const ref = page.getByTestId('booking-ref');
  await expect(ref).toHaveText(/TBZ-[0-9A-F]{10}/);
  await page.screenshot({ path: info.outputPath('ticket.png') });
});

test('regression: a directory cinema opens its seat map, not the government link', async ({ page }) => {
  await page.goto('/cinemas');
  await page.getByTestId('cinema-search').fill('ravi');
  const ravi = page.locator(cinemaCards).filter({ hasText: 'Ravi Theatre' }).first();
  await ravi.click();
  await expect(page).toHaveURL(/\/cinema\//);
  const seatMap = page.locator('[data-testid^="seatmap-"]').first();
  await seatMap.click();
  await expect(page).toHaveURL(/\/seats\//);
  await expect(page.locator('[data-testid^="seat-"]').first()).toBeVisible();
  expect(await page.locator('[data-testid^="seat-"]').count()).toBeGreaterThan(20);
});

test('every main page loads without console errors', async ({ page, consoleErrors }) => {
  await page.goto('/');
  await page.getByTestId('hero-book').click();
  await page.locator('[data-testid^="show-"]').first().click();
  await expect(page.getByTestId('best-seats')).toBeVisible();
  await page.goto('/cinemas');
  await page.getByTestId('cinema-search').fill('kadapa');
  await page.locator(cinemaCards).filter({ hasText: 'TBZ Cinemas Kadapa' }).first().click();
  await expect(page.locator('[data-testid^="show-"]').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(consoleErrors).toEqual([]); // the fixture also checks this after every test
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('Telugu language toggle switches the home page to Telugu', async ({ page }, info) => {
    await page.goto('/');
    await expect(page.getByTestId('hero-book')).toBeVisible();
    await page.getByTestId('lang-toggle').click();
    // Telugu script block U+0C00–U+0C7F appears in the hero call to action.
    await expect(page.getByTestId('hero-book')).toHaveText(/[ఀ-౿]/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'no horizontal scroll on a phone').toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath('mobile-te.png') });
  });
});
