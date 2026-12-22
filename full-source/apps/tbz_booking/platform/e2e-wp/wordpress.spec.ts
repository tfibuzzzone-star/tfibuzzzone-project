// The booking app served by WordPress (plugin 0.7.12+; My bookings and QR ticket 0.7.13+): same journeys as e2e/booking.spec.ts, against /tbz-app/
// and the tbz/v2 REST API, plus WordPress-only checks (live updates by polling, deep-link reload, shortcode iframe,
// plain-permalink fallback). Run by tests/integration/platform-v2/run.sh.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test as plain } from '@playwright/test';
import { test, expect, cinemaCards } from '../e2e/fixtures.ts';

const site = (process.env.WP_SITE ?? 'http://127.0.0.1:18766').replace(/\/$/, '');
const api = `${site}/wp-json/tbz/v2`;

test('book three best seats on WordPress: home → movie → show → hold → confirm → reference', async ({ page }, info) => {
  const apiCalls: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/tbz/v2/')) apiCalls.push(new URL(r.url()).pathname); });
  await page.goto('./');
  await page.getByTestId('hero-book').click();
  await expect(page).toHaveURL(/\/tbz-app\/movie\//);
  await page.locator('[data-testid^="show-"]').first().click();
  await expect(page).toHaveURL(/\/tbz-app\/show\//);
  await expect(page.getByTestId('best-seats')).toBeVisible();
  await page.getByTestId('count-3').click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('hold').click();
  await page.getByTestId('confirm').click();
  await expect(page.getByTestId('booking-ref')).toHaveText(/TBZ-[0-9A-F]{10}/);
  expect(apiCalls.some((p) => p.endsWith('/tbz/v2/holds'))).toBe(true);
  expect(apiCalls.every((p) => p.startsWith('/wp-json/tbz/v2/'))).toBe(true);
  await expect(page.getByTestId('ticket-qr')).toHaveAttribute('data-qr-value', /^TBZ:TBZ-[0-9A-F]{10}$/);
  await page.screenshot({ path: info.outputPath('wp-ticket.png') });
  // 0.7.13 (T-032): the ticket is saved on the device; My bookings lists it after a reload under /tbz-app/.
  const reference = (await page.getByTestId('booking-ref').textContent())!.trim();
  await page.getByTestId('nav-bookings').filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/tbz-app\/bookings$/);
  await page.reload();
  await page.getByTestId(`booking-${reference}`).click();
  await expect(page).toHaveURL(new RegExp(`/tbz-app/ticket/${reference}$`));
  await expect(page.getByTestId('ticket-qr')).toBeVisible();
});

test('3D view from seat loads its lazy three.js chunk under /tbz-app/ and renders the hall', async ({ page }) => {
  const chunks: { url: string; status: number }[] = [];
  page.on('response', (r) => { if (r.url().includes('/_expo/static/')) chunks.push({ url: new URL(r.url()).pathname, status: r.status() }); });
  await page.goto('./');
  await page.getByTestId('hero-book').click();
  await page.locator('[data-testid^="show-"]').first().click();
  await expect(page.getByTestId('best-seats')).toBeVisible();
  const before = chunks.length;
  await page.getByTestId('count-2').click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('view-from-seat').click();
  await expect(page.getByTestId('seatview')).toBeVisible();
  const canvas = page.getByTestId('seatview-canvas');
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => Number(await canvas.getAttribute('data-frames')), { timeout: 30_000 }).toBeGreaterThan(5);
  await expect(page.getByTestId('seatview-facts-0')).toContainText(/Screen fills \d+°/);
  const lazy = chunks.slice(before);
  expect(lazy.length, 'a lazily loaded chunk for the 3D view').toBeGreaterThan(0);
  expect(lazy.every((c) => c.url.startsWith('/tbz-app/_expo/static/') && c.status === 200), JSON.stringify(lazy)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('seatview')).toHaveCount(0);
});

test('Real Hall view opens under /tbz-app/ with the synthetic hall', async ({ page }) => {
  // In CI the primary ZIP is installed on its own. Release verification can use the installed asset plugin.
  const installedHall = process.env.WP_HALL_ASSETS === 'installed';
  const hallsDir = join(__dirname, '../app/public/halls');
  const served: string[] = [];
  if (installedHall) {
    page.on('response', (response) => {
      const pathname = new URL(response.url()).pathname;
      const root = '/tbz-booking-demo-hall/halls/';
      if (response.ok() && pathname.includes(root)) served.push(pathname.split(root)[1]);
    });
  } else {
    await page.route('**/tbz-app/halls/**', async (route) => {
      const rel = new URL(route.request().url()).pathname.replace(/^.*\/tbz-app\/halls\//, '');
      const type = rel.endsWith('.json') ? 'application/json' : rel.endsWith('.webp') ? 'image/webp' : 'application/octet-stream';
      served.push(rel);
      await route.fulfill({ status: 200, contentType: type, body: readFileSync(join(hallsDir, rel)) });
    });
  }
  const theatre = await (await page.request.get(`${api}/theatres/demo-tbz-imax-hyderabad`)).json();
  const showId = theatre.shows?.[0]?.id;
  expect(showId, 'an upcoming show at the demo IMAX').toBeTruthy();
  await page.goto(`./show/${showId}`);
  await page.getByTestId('count-2').click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('view-from-seat').click();
  await expect(page.getByTestId('realhall')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __tbzTest?: { realHall?: { state(): { phase: string; frames: number } } } }).__tbzTest?.realHall?.state().phase ?? 'none'), { timeout: 120_000 }).toMatch(/coarse|detail|full/);
  expect(served).toContain('demo-tbz-imax-hyderabad-s1/manifest.json');
  expect(served).toContain('demo-tbz-imax-hyderabad-s1/coarse.spz');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('realhall')).toHaveCount(0);
});

test('a directory cinema opens its seat map; deep links survive a reload', async ({ page }) => {
  await page.goto('cinemas');
  await page.getByTestId('cinema-search').fill('ravi');
  await page.locator(cinemaCards).filter({ hasText: 'Ravi Theatre' }).first().click();
  await expect(page).toHaveURL(/\/tbz-app\/cinema\//);
  await expect(page.locator('[data-testid^="seatmap-"]').first()).toBeVisible();
  await page.reload();
  const seatMap = page.locator('[data-testid^="seatmap-"]').first();
  await expect(seatMap).toBeVisible();
  await seatMap.click();
  await expect(page).toHaveURL(/\/tbz-app\/seats\//);
  await expect(page.locator('[data-testid^="seat-"]').first()).toBeVisible();
  expect(await page.locator('[data-testid^="seat-"]').count()).toBeGreaterThan(20);
});

test('live seat updates by polling: a seat held elsewhere turns taken within seconds', async ({ page, request }) => {
  const theatre = await (await request.get(`${api}/theatres/demo-tbz-cinemas-kadapa`)).json();
  const show = theatre.shows.at(-1);
  const seats = (await (await request.get(`${api}/shows/${show.id}/seats`)).json()).seats.filter((s: { status: string }) => s.status === 'free');
  const key = seats[Math.floor(seats.length / 2)].seat_key;
  await page.goto(`show/${show.id}`);
  const seat = page.getByTestId(`seat-${key}`);
  await expect(seat).toBeVisible();
  await expect(seat).not.toHaveAttribute('aria-disabled', 'true');
  const held = await request.post(`${api}/holds`, { data: { showId: show.id, seats: [key] } });
  expect(held.status()).toBe(201);
  const started = Date.now();
  await expect.poll(async () => (await seat.getAttribute('aria-disabled')) === 'true' || (await seat.innerText()).includes('×'), { timeout: 15_000 }).toBe(true);
  console.log(`seat ${key} shown as taken ${((Date.now() - started) / 1000).toFixed(1)} s after another customer held it`);
});

// The WordPress theme around the iframe may load third-party resources (fonts), so only errors from this site count.
plain('the [tbz_booking_app] shortcode page embeds the app', async ({ page }) => {
  plain.skip(!process.env.WP_PAGE, 'WP_PAGE not set');
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' && (m.location().url ?? '').startsWith(site)) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(process.env.WP_PAGE!);
  const frame = page.frameLocator('iframe[src*="tbz-app"], iframe[src*="tbz_app"]');
  await expect(frame.getByTestId('hero-book')).toBeVisible();
  const box = await page.locator('iframe').first().boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(880);
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('Telugu language toggle on WordPress', async ({ page }, info) => {
    await page.goto('./');
    await expect(page.getByTestId('hero-book')).toBeVisible();
    await page.getByTestId('lang-toggle').click();
    await expect(page.getByTestId('hero-book')).toHaveText(/[ఀ-౿]/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'no horizontal scroll on a phone').toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath('wp-mobile-te.png') });
  });
});

test('plain permalinks: /?tbz_app=/ books seats', async ({ page }) => {
  await page.goto(`${site}/?tbz_app=/`);
  await page.getByTestId('hero-book').click();
  await page.locator('[data-testid^="show-"]').first().click();
  await expect(page.getByTestId('best-seats')).toBeVisible();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('hold').click();
  await page.getByTestId('confirm').click();
  await expect(page.getByTestId('booking-ref')).toHaveText(/TBZ-[0-9A-F]{10}/);
});

plain('booking startup shows the exact JavaScript error when the app bundle throws', async ({ page }) => {
  await page.route('**/_expo/static/js/web/entry-*.js', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: 'throw new TypeError("TBZ startup diagnostic test");' });
  });
  await page.goto('./');
  const recovery = page.locator('#tbz-startup-error');
  await expect(recovery).toContainText('TypeError: TBZ startup diagnostic test');
  await expect(recovery.getByRole('button', { name: 'Reload booking' })).toBeVisible();
});

plain('booking startup identifies a bundle that fails to download', async ({ page }) => {
  await page.route('**/_expo/static/js/web/entry-*.js', (route) => route.abort('failed'));
  await page.goto('./');
  await expect(page.locator('#tbz-startup-error')).toContainText('Failed to load booking script: /tbz-app/_expo/static/js/web/entry-');
});

test('losing the Real Hall WebGL context shows the browser error and keeps booking usable', async ({ page }) => {
  test.skip(process.env.WP_HALL_ASSETS !== 'installed', 'Uses the installed demo hall asset plugin.');
  const theatre = await (await page.request.get(`${api}/theatres/demo-tbz-imax-hyderabad`)).json();
  await page.goto(`./show/${theatre.shows[0].id}`);
  await page.getByTestId('best-seats').click();
  await page.getByTestId('view-from-seat').click();
  const canvas = page.getByTestId('realhall-canvas');
  await expect.poll(async () => canvas.getAttribute('data-stage', { timeout: 10000 })).toMatch(/coarse|detail|full/);
  await canvas.evaluate((element) => {
    element.dispatchEvent(new WebGLContextEvent('webglcontextlost', { statusMessage: 'GPU allocation exhausted during seat preview' }));
  });
  await expect(page.getByTestId('seatview-fallback')).toContainText('WebGLContextError: GPU allocation exhausted during seat preview');
  await expect(page.getByTestId('seatview').getByText(/Screen fills \d+°/)).toBeVisible();
  await expect(page.getByTestId('seatview-canvas')).toHaveCount(0);
  await page.getByTestId('seatview-close').click();
  await expect(page.getByTestId('hold')).toBeEnabled();
});

test.describe('Apple mobile graphics safeguards', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' });
  test('waits until opening the seat preview and requests only the first Real Hall tier', async ({ page }) => {
    test.skip(process.env.WP_HALL_ASSETS !== 'installed', 'Uses the installed demo hall asset plugin.');
    const assets: string[] = [];
    page.on('request', (request) => { if (request.url().includes('tbz-booking-demo-hall/halls/')) assets.push(request.url()); });
    const theatre = await (await page.request.get(`${api}/theatres/demo-tbz-imax-hyderabad`)).json();
    await page.goto(`./show/${theatre.shows[0].id}`);
    await page.getByTestId('best-seats').click();
    expect(assets).toEqual([]);
    await page.getByTestId('view-from-seat').click();
    await expect.poll(async () => page.getByTestId('realhall-canvas').getAttribute('data-stage')).toBe('coarse');
    const first = Number(await page.getByTestId('realhall-canvas').getAttribute('data-frames'));
    await expect.poll(async () => Number(await page.getByTestId('realhall-canvas').getAttribute('data-frames'))).toBeGreaterThan(first + 8);
    expect(assets.some((url) => url.endsWith('/coarse.spz'))).toBe(true);
    expect(assets.some((url) => /\/(detail|full)\.spz$/.test(url))).toBe(false);
  });
});

plain('a React render error exposes the error detail and retry action', async ({ page }) => {
  const movies = await (await page.request.get(`${api}/movies`)).json();
  const id = movies.movies[0].id;
  const detail = `**/wp-json/tbz/v2/movies/${id}*`;
  await page.route(detail, async (route) => {
    const response = await route.fetch();
    const movie = await response.json();
    await route.fulfill({ response, json: { ...movie, shows: {} } });
  });
  await page.goto(`./movie/${id}`);
  const recovery = page.getByTestId('tbz-recovery');
  await expect(recovery).toContainText(/TypeError:.*filter/);
  await page.unroute(detail);
  await recovery.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('film-title')).toBeVisible();
  await expect(recovery).toHaveCount(0);
});

plain('an unrelated WordPress plugin script error leaves booking usable', async ({ page }) => {
  const external = `${site}/wp-content/plugins/example-plugin/diagnostic.js`;
  await page.route(external, (route) => route.fulfill({
    contentType: 'application/javascript', body: 'throw new Error("Unrelated WordPress script error");',
  }));
  await page.route(`${site}/tbz-app/`, async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    await route.fulfill({ response, body: html.replace('</head>', `<script src="${external}"></script></head>`) });
  });
  await page.goto('./');
  await expect(page.getByTestId('lang-toggle').filter({ visible: true })).toBeVisible();
  await expect(page.locator('#tbz-startup-error')).toHaveCount(0);
});
