// Booking path (G-02, G-03, G-13, G-19 in docs/TASKS.md; GOAL targets 2, 3, 13, 19):
// home → film → show → seat → review in ≤ 4 taps, the review step, skeletons, recovery from every error, guest flow.
import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures.ts';

/** The browser logs every faked 4xx/5xx response as "Failed to load resource"; those are expected in these tests. */
const allowFakedHttpErrors = (errors: string[]) => {
  const keep = errors.filter((e) => !/Failed to load resource|net::ERR_FAILED/.test(e));
  errors.splice(0, errors.length, ...keep);
};
const json = (route: Route, status: number, body: object) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const ACCOUNT_WALL = /sign in|log in|create (an )?account|register|సైన్ ఇన్|లాగిన్/i;

async function openFirstShow(page: Page) {
  await page.goto('/');
  await page.locator('[data-testid^="movie-"]').first().click();
  await page.locator('[data-testid^="show-"]').first().click();
  await expect(page.getByTestId('best-seats')).toBeVisible();
}

test('film card path: home → review with two seats held in 4 taps, review shows seats, price, cinema, time and rules', async ({ page }) => {
  let taps = 0;
  await page.goto('/');
  await page.locator('[data-testid^="movie-"]').first().click(); taps++;
  await page.locator('[data-testid^="show-"]').first().click(); taps++;
  await page.getByTestId('best-seats').click(); taps++; // two seats is the default count
  await page.getByTestId('hold').click(); taps++;
  const review = page.getByTestId('review');
  await expect(review).toBeVisible();
  await expect(page.getByTestId('confirm')).toBeEnabled();
  expect(taps).toBeLessThanOrEqual(4);
  await expect(page.getByTestId('hold-status')).toContainText(/Seats held for you · \d+:\d\d/);
  await expect(page.getByTestId('price-breakdown')).toContainText(/Classic|Premium|Recliner/);
  await expect(page.getByTestId('price-breakdown')).toContainText(/Total₹\d/);
  await expect(review).toContainText('no payment is taken');
  await expect(review).toContainText('No account needed');
  await expect(review).toContainText('Cinema');
  await expect(review).toContainText('When');
  // The total in the sticky bar equals the total in the breakdown.
  const bar = (await page.getByTestId('bar-total').textContent())!.trim();
  await expect(page.getByTestId('price-breakdown')).toContainText(`Total${bar}`);
  await page.getByTestId('confirm').click();
  await expect(page.getByTestId('booking-ref')).toHaveText(/TBZ-[0-9A-F]{10}/);
});

test('featured film path: home hero showtime → best seats → Continue reaches the review in 3 taps', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-testid^="hero-show-"]').first().click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('hold').click();
  await expect(page.getByTestId('review')).toBeVisible();
  await expect(page.getByTestId('confirm')).toBeEnabled();
});

test('sticky bar shows seats and the live total from the first tap; Change seats releases the hold and keeps the picks', async ({ page }) => {
  await openFirstShow(page);
  await expect(page.getByTestId('hold')).toBeDisabled();
  await expect(page.getByTestId('bar-total')).toHaveText('₹0');
  const seat = page.locator('[data-testid^="seat-"]:not([aria-disabled="true"])').first();
  const key = (await seat.getAttribute('data-testid'))!.replace('seat-', '');
  await seat.click();
  await expect(page.getByTestId('bar-seats')).toContainText(key);
  await expect(page.getByTestId('bar-total')).toHaveText(/₹[1-9]/);
  await expect(page.getByTestId('hold')).toBeEnabled();
  await page.getByTestId('hold').click();
  await expect(page.getByTestId('confirm')).toBeEnabled();
  await page.getByTestId('change-seats').click();
  await expect(page.getByTestId('review')).toHaveCount(0);
  await expect(page.getByTestId('bar-seats')).toContainText(key);
  await expect(page.getByTestId(`seat-${key}`)).toHaveAttribute('aria-checked', 'true');
});

test('skeletons, not spinners, while home, film and show data load', async ({ page }) => {
  const slow = (pattern: string) => page.route(pattern, async (route) => { await new Promise((r) => setTimeout(r, 1200)); await route.continue(); });
  await slow('**/v1/movies');
  await page.goto('/');
  await expect(page.getByTestId('skeleton')).toBeVisible();
  await expect(page.locator('[data-testid^="movie-"]').first()).toBeVisible();
  await expect(page.getByTestId('skeleton')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await slow('**/v1/movies/*');
  await page.goto('/movie/demo-samudra-raja');
  await expect(page.getByTestId('shows-skeleton')).toBeVisible();
  await expect(page.locator('[data-testid^="show-"]').first()).toBeVisible();
  const showUrl = await page.locator('[data-testid^="show-"]').first().getAttribute('data-testid');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await slow('**/v1/shows/*');
  await page.goto(`/show/${showUrl!.replace('show-', '')}`);
  await expect(page.getByTestId('show-skeleton')).toBeVisible();
  await expect(page.getByTestId('best-seats')).toBeVisible();
  expect(await page.locator('[role="progressbar"]:not([aria-label="Loading"])').count()).toBe(0);
});

test.describe('error recovery: every failure has a plain message and a recovery button', () => {
  test('409 seat taken → "Choose other seats" picks free seats and Continue works', async ({ page, consoleErrors }) => {
    await openFirstShow(page);
    await page.route('**/v1/holds', (route) => {
      const seats: string[] = route.request().postDataJSON().seats;
      return json(route, 409, { error: 'unavailable', message: 'Someone just took one of these seats.', detail: { unavailable: [seats[0]] } });
    });
    await page.getByTestId('best-seats').click();
    await page.getByTestId('hold').click();
    await expect(page.getByTestId('error-taken')).toBeVisible();
    await expect(page.getByTestId('review')).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await expect(page.getByTestId('notice-action')).toHaveText('Choose other seats');
    await page.getByTestId('notice-action').click();
    await page.getByTestId('hold').click();
    await expect(page.getByTestId('confirm')).toBeEnabled();
    allowFakedHttpErrors(consoleErrors);
  });

  test('410 hold expired at confirm → back on the map with "Choose seats again"', async ({ page, consoleErrors }) => {
    await openFirstShow(page);
    await page.getByTestId('best-seats').click();
    await page.getByTestId('hold').click();
    await expect(page.getByTestId('confirm')).toBeEnabled();
    await page.route('**/v1/holds/*/confirm', (route) => json(route, 410, { error: 'expired', message: 'Your seat hold ended.' }));
    await page.getByTestId('confirm').click();
    await expect(page.getByTestId('error-expired')).toBeVisible();
    await expect(page.getByTestId('notice-action')).toHaveText('Choose seats again');
    await page.getByTestId('notice-action').click();
    await expect(page.getByTestId('hold')).toBeEnabled();
    allowFakedHttpErrors(consoleErrors);
  });

  for (const [status, kind, action] of [[429, 'busy', 'Try again'], [503, 'upgrading', 'Try again'], [403, 'disabled', 'Back to shows']] as const) {
    test(`${status} on hold → "${kind}" message with "${action}"`, async ({ page, consoleErrors }) => {
      await openFirstShow(page);
      await page.route('**/v1/holds', (route) => json(route, status, { error: kind, message: 'x' }));
      await page.getByTestId('best-seats').click();
      await page.getByTestId('hold').click();
      await expect(page.getByTestId(`error-${kind}`)).toBeVisible();
      await expect(page.getByTestId('notice-action')).toHaveText(action);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await page.getByTestId('notice-action').click();
      if (status === 403) await expect(page).toHaveURL(/\/movie\//);
      else await expect(page.getByTestId('confirm')).toBeEnabled();
      allowFakedHttpErrors(consoleErrors);
    });
  }

  test('offline home → "You’re offline" with Try again that recovers', async ({ page, consoleErrors }) => {
    await page.route('**/v1/movies', (route) => route.abort('internetdisconnected'));
    await page.goto('/');
    await expect(page.getByTestId('error-offline')).toBeVisible();
    await expect(page.getByTestId('error-action')).toHaveText('Try again');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.getByTestId('error-action').click();
    await expect(page.locator('[data-testid^="movie-"]').first()).toBeVisible();
    allowFakedHttpErrors(consoleErrors);
  });

  for (const [path, subject] of [['/movie/no-such-film', 'film'], ['/show/00000000-0000-0000-0000-000000000000', 'show'], ['/cinema/no-such-cinema', 'cinema']] as const) {
    test(`404 ${subject} → plain message and a way back`, async ({ page, consoleErrors }) => {
      await page.route(/\/v1\/(movies|shows|theatres)\/(no-such|0000)/, (route) => json(route, 404, { error: subject, message: 'Not found.' }));
      await page.goto(path);
      await expect(page.getByTestId('error-notFound')).toBeVisible();
      await expect(page.getByTestId('error-state')).toContainText(/couldn’t find|no longer listed/);
      await page.getByTestId('error-action').click();
      await expect(page).toHaveURL(/\/(cinemas)?$/);
      allowFakedHttpErrors(consoleErrors);
    });
  }
});

test('guest flow: no account wall anywhere from home to ticket', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).not.toContainText(ACCOUNT_WALL);
  await page.locator('[data-testid^="movie-"]').first().click();
  await page.locator('[data-testid^="show-"]').first().click();
  await expect(page.getByTestId('best-seats')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(ACCOUNT_WALL);
  await page.getByTestId('best-seats').click();
  await page.getByTestId('hold').click();
  await expect(page.getByTestId('confirm')).toBeEnabled();
  await expect(page.locator('body')).not.toContainText(ACCOUNT_WALL);
  await page.getByTestId('confirm').click();
  await expect(page.getByTestId('booking-ref')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(ACCOUNT_WALL);
});

test('search entry points on home and in the header open /search', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('search-entry')).toBeVisible();
  await expect(page.getByTestId('nav-search').filter({ visible: true })).toBeVisible();
  await page.getByTestId('search-entry').click();
  await expect(page).toHaveURL(/\/search$/);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('Telugu review step and recovery text, no sideways scroll', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('lang-toggle').click();
    await page.locator('[data-testid^="hero-show-"]').first().click();
    await page.getByTestId('best-seats').click();
    await page.getByTestId('hold').click();
    await expect(page.getByTestId('review')).toContainText('మీ బుకింగ్ సరిచూసుకోండి');
    await expect(page.getByTestId('review')).toContainText('ఖాతా అవసరం లేదు');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
