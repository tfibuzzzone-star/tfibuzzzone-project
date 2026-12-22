// My bookings on the device and the QR ticket (T-032).
// Book → the ticket shows a QR code → My bookings lists it → it survives a reload → it opens with the API down.
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures.ts';

const apiPort = Number(process.env.E2E_API_PORT ?? 8797);

async function bookTwoSeats(page: Page): Promise<string> {
  await page.goto('/');
  await page.getByTestId('hero-book').click();
  await page.locator('[data-testid^="show-"]').first().click();
  await expect(page.getByTestId('best-seats')).toBeVisible();
  await page.getByTestId('count-2').click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('hold').click();
  await page.getByTestId('confirm').click();
  const ref = page.getByTestId('booking-ref');
  await expect(ref).toHaveText(/TBZ-[0-9A-F]{10}/);
  return (await ref.textContent())!.trim();
}

async function expectQr(page: Page, reference: string) {
  const qr = page.getByTestId('ticket-qr');
  await expect(qr).toBeVisible();
  expect(await qr.evaluate((el) => el.tagName.toLowerCase())).toBe('svg');
  await expect(qr).toHaveAttribute('data-qr-value', `TBZ:${reference}`);
  await expect(qr).toHaveAttribute('aria-label', new RegExp(reference));
  const d = await qr.locator('path').getAttribute('d');
  expect((d ?? '').length, 'QR path has modules').toBeGreaterThan(200);
  const box = await qr.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(150);
  await expect(page.getByTestId('booking-ref')).toHaveText(reference);
  await expect(page.getByTestId('ticket')).toContainText('Demo ticket, not valid for entry');
}

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('book → My bookings → QR ticket → reload → works with the API down', async ({ page }, info) => {
    const reference = await bookTwoSeats(page);
    await expectQr(page, reference);
    await expect(page.getByTestId('ticket-saved')).toBeVisible();
    await expect(page.getByTestId('add-to-home')).toBeVisible();

    // Header link (next to Cinemas) opens My bookings; the new booking is listed as upcoming.
    await page.getByTestId('nav-bookings').filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/bookings$/);
    const row = page.getByTestId(`booking-${reference}`);
    await expect(page.getByTestId('bookings-upcoming').getByTestId(`booking-${reference}`)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'no horizontal scroll on a phone').toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath('my-bookings-390.png'), fullPage: true });

    // Survives a reload.
    await page.reload();
    await expect(row).toBeVisible();

    // Opens the ticket view with the QR code.
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/ticket/${reference}$`));
    await expectQr(page, reference);
    await page.screenshot({ path: info.outputPath('ticket-qr-390.png'), fullPage: true });

    // Offline: every API request fails, yet the saved list and ticket still render (and nothing calls the API).
    const apiCalls: string[] = [];
    await page.route((url) => url.port === String(apiPort), (route) => { apiCalls.push(route.request().url()); return route.abort('internetdisconnected'); });
    await page.goto('/bookings');
    await expect(row).toBeVisible();
    await page.goto(`/ticket/${reference}`);
    await expectQr(page, reference);
    expect(apiCalls, 'saved tickets need no API').toEqual([]);

    // Telugu labels on the saved list.
    await page.goto('/bookings');
    await page.getByTestId('lang-toggle').click();
    await expect(page.getByText('నా బుకింగ్‌లు').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath('my-bookings-te-390.png') });
  });
});

test('My bookings: empty state, and an unknown ticket says it is not saved', async ({ page }) => {
  await page.goto('/bookings');
  await expect(page.getByTestId('bookings-empty')).toBeVisible();
  await page.goto('/ticket/TBZ-0000000000');
  await expect(page.getByTestId('ticket-missing')).toBeVisible();
});

test('corrupt device storage does not break My bookings', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('tbz.bookings.v1', '{not json'); } catch {} });
  await page.goto('/bookings');
  await expect(page.getByTestId('bookings-empty')).toBeVisible();
});
