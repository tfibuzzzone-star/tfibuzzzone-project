// Smart search (G-07): type a query → filter chips → grouped results → open a film, cinema or show.
import { test, expect } from './fixtures.ts';

test('headline query: chips, relaxed IMAX, Kadapa cinema opens', async ({ page }, info) => {
  await page.goto('/search');
  const box = page.getByTestId('search-input');
  await expect(box).toBeFocused();
  await expect(page.getByTestId('search-suggestions')).toBeVisible();
  await box.fill('Telugu IMAX after 6 pm near Kadapa');
  for (const kind of ['language', 'format', 'time', 'place']) await expect(page.getByTestId(`chip-${kind}`)).toBeVisible();
  await expect(page.getByTestId('chip-time')).toContainText('After 6:00 pm');
  await expect(page.getByTestId('search-relaxed')).toContainText('format');
  await expect(page).toHaveURL(/\/search\?q=Telugu/);
  const cinema = page.getByTestId('result-cinema-demo-tbz-cinemas-kadapa');
  await expect(cinema).toBeVisible();
  await expect(page.locator('[data-testid^="result-show-"]').first()).toContainText('Kadapa');
  await page.screenshot({ path: info.outputPath('search-headline.png') });
  await cinema.click();
  await expect(page).toHaveURL(/\/cinema\/demo-tbz-cinemas-kadapa/);
});

test('Telugu script finds the film and opens it', async ({ page }) => {
  await page.goto('/search');
  await page.getByTestId('search-input').fill('కొత్త కథలు');
  const film = page.getByTestId('result-film-demo-kotha-kathalu');
  await expect(film).toBeVisible();
  await expect(page.locator('[data-testid^="result-"]').first()).toHaveAttribute('data-testid', 'result-film-demo-kotha-kathalu');
  await film.click();
  await expect(page).toHaveURL(/\/movie\/demo-kotha-kathalu/);
});

test('typo + date chip: removing the chip keeps the words; a show opens its seat map', async ({ page }) => {
  await page.goto('/search');
  const box = page.getByTestId('search-input');
  await box.fill('kota katalu tomorrow');
  await expect(page.getByTestId('chip-date')).toContainText('Tomorrow');
  await expect(page.getByTestId('result-film-demo-kotha-kathalu')).toBeVisible();
  await page.getByTestId('chip-date').click();
  await expect(box).toHaveValue('kota katalu');
  await expect(page.getByTestId('chip-date')).toHaveCount(0);
  const show = page.locator('[data-testid^="result-show-"]').first();
  await expect(show).toBeVisible();
  await show.click();
  await expect(page).toHaveURL(/\/show\//);
  await expect(page.getByTestId('best-seats')).toBeVisible();
});

test('deep link, misspelt cinema and town alias', async ({ page }) => {
  await page.goto('/search?q=ravi%20theater%20kadappa');
  await expect(page.getByTestId('search-input')).toHaveValue('ravi theater kadappa');
  await expect(page.getByTestId('chip-place')).toContainText('Kadapa');
  await page.getByTestId('result-cinema-cbc-TH20140009790').click();
  await expect(page).toHaveURL(/\/cinema\/cbc-TH20140009790/);
});

test('nothing found shows suggestions; a network error offers retry', async ({ page, consoleErrors }) => {
  await page.goto('/search');
  const box = page.getByTestId('search-input');
  await box.fill('zzqxwv');
  await expect(page.getByTestId('search-empty')).toBeVisible();
  await page.getByTestId('suggestion-1').click();
  await expect(box).toHaveValue('కొత్త కథలు');
  await expect(page.getByTestId('result-film-demo-kotha-kathalu')).toBeVisible();

  await page.route('**/v1/search**', (route) => route.abort());
  await box.fill('vizag');
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await page.unroute('**/v1/search**');
  await retry.click();
  await expect(page.getByTestId('chip-place')).toContainText('Visakhapatnam');
  await expect(page.locator('[data-testid^="result-cinema-"]').first()).toBeVisible();
  // The browser logs the deliberately aborted request; anything else still fails the test.
  for (let i = consoleErrors.length - 1; i >= 0; i--) if (consoleErrors[i] === 'console: Failed to load resource: net::ERR_FAILED') consoleErrors.splice(i, 1);
});

test('Telugu interface on a 390 px phone: Telugu chip labels, no sideways scroll', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/search?q=' + encodeURIComponent('vizag tomorrow evening 4 seats together'));
  await page.getByTestId('lang-toggle').click();
  await expect(page.getByTestId('chip-place')).toContainText('విశాఖపట్నం');
  await expect(page.getByTestId('chip-date')).toContainText('రేపు');
  await expect(page.getByTestId('chip-seats')).toContainText('పక్కపక్కనే');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath('search-te.png'), fullPage: true });
});
