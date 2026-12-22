// Accessibility checks with axe-core (WCAG 2.0/2.1 A and AA rules).
// A page fails on any serious or critical violation, except the known open bugs listed in KNOWN_BUGS.
// Each known bug has its own test.fixme below: when the App developer fixes it, remove its entry from
// KNOWN_BUGS and change test.fixme to test so the page check covers that rule again.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, cinemaCards } from './fixtures.ts';

type PageName = 'home' | 'movie' | 'cinemas' | 'cinema' | 'show' | 'review' | 'bookings' | 'ticket' | 'search';

/** Open accessibility bugs: rule id → bug id and the pages it affects. None open right now. */
const KNOWN_BUGS: Record<string, { bug: string; pages: PageName[] }> = {};

/** Fixed accessibility bugs, kept as regression tests (rule id → bug id and pages). */
const FIXED_BUGS: Record<string, { bug: string; pages: PageName[] }> = {
  // B-001: header logo link accessible name "TBZ Cinemas, home" contains its visible text.
  'label-content-name-mismatch': { bug: 'B-001', pages: ['home', 'movie', 'cinemas', 'cinema', 'show', 'bookings'] },
  // B-002: seats (role="checkbox") carry aria-checked.
  'aria-required-attr': { bug: 'B-002', pages: ['show'] },
  // B-003: seat numbers (colors.seatText) reach ≥ 4.5:1 on every tier colour.
  'color-contrast': { bug: 'B-003', pages: ['show'] },
};

/** Two tickets saved on the device (one upcoming, one past) for the My bookings and ticket pages (T-032). */
const SAVED = JSON.stringify({ v: 1, bookings: [
  { reference: 'TBZ-A11Y000001', showId: 'demo', title: 'Accessibility Demo', titleTe: 'యాక్సెసిబిలిటీ డెమో', theatre: 'TBZ Cinemas Kadapa', screen: 'Screen 1',
    startsAt: new Date(Date.now() + 86_400_000).toISOString(), seats: ['F7', 'F8'], total: 500, createdAt: new Date().toISOString() },
  { reference: 'TBZ-A11Y000002', showId: 'demo', title: 'Accessibility Demo', theatre: 'TBZ Cinemas Kadapa', screen: 'Screen 2',
    startsAt: new Date(Date.now() - 7 * 86_400_000).toISOString(), seats: ['C3'], total: 200, createdAt: new Date(Date.now() - 8 * 86_400_000).toISOString() },
] });
const seedBookings = (page: Page) => page.addInitScript((raw) => { try { localStorage.setItem('tbz.bookings.v1', raw); } catch {} }, SAVED);

const open: Record<PageName, (page: Page) => Promise<void>> = {
  home: async (page) => {
    await page.goto('/');
    await expect(page.getByTestId('hero-book')).toBeVisible();
  },
  movie: async (page) => {
    await open.home(page);
    await page.getByTestId('hero-book').click();
    await expect(page.locator('[data-testid^="show-"]').first()).toBeVisible();
  },
  cinemas: async (page) => {
    await page.goto('/cinemas');
    await expect(page.locator(cinemaCards).first()).toBeVisible();
  },
  cinema: async (page) => {
    await page.goto('/cinemas');
    await page.getByTestId('cinema-search').fill('ravi');
    await page.locator(cinemaCards).filter({ hasText: 'Ravi Theatre' }).first().click();
    await expect(page.locator('[data-testid^="seatmap-"]').first()).toBeVisible();
  },
  show: async (page) => {
    await open.movie(page);
    await page.locator('[data-testid^="show-"]').first().click();
    await expect(page.getByTestId('best-seats')).toBeVisible();
  },
  review: async (page) => {
    await open.show(page);
    await page.getByTestId('best-seats').click();
    await page.getByTestId('hold').click();
    await expect(page.getByTestId('confirm')).toBeEnabled();
  },
  bookings: async (page) => {
    await seedBookings(page);
    await page.goto('/bookings');
    await expect(page.getByTestId('bookings-past')).toBeVisible();
  },
  ticket: async (page) => {
    await seedBookings(page);
    await page.goto('/ticket/TBZ-A11Y000001');
    await expect(page.getByTestId('ticket-qr')).toBeVisible();
  },
  // G-07: chips, relaxed notice and all three result groups on one page.
  search: async (page) => {
    await page.goto('/search?q=' + encodeURIComponent('Telugu IMAX after 6 pm near Kadapa'));
    await expect(page.getByTestId('chip-place')).toBeVisible();
    await expect(page.locator('[data-testid^="result-show-"]').first()).toBeVisible();
  },
};

async function blockingViolations(page: Page, name: PageName, onlyRule?: string) {
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (onlyRule) builder = builder.withRules([onlyRule]);
  const results = await builder.analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .filter((v) => onlyRule || !KNOWN_BUGS[v.id]?.pages.includes(name))
    .map((v) => `${v.impact} ${v.id} on ${name}: ${v.help} (${v.nodes.length} element(s), e.g. ${v.nodes[0]?.target.join(' ')})`);
}

for (const name of Object.keys(open) as PageName[]) {
  test(`${name} page has no serious or critical violations (except known bugs)`, async ({ page }) => {
    await open[name](page);
    expect(await blockingViolations(page, name), `accessibility violations on ${name}`).toEqual([]);
  });
}

for (const [rule, { bug, pages }] of Object.entries(FIXED_BUGS)) {
  test(`${bug}: ${rule} is fixed on ${pages.join(', ')}`, async ({ page }) => {
    for (const name of pages) {
      await open[name](page);
      expect(await blockingViolations(page, name, rule), `${bug} on ${name}`).toEqual([]);
    }
  });
}

for (const [rule, { bug, pages }] of Object.entries(KNOWN_BUGS)) {
  // Fails today; tracked as a bug for the App developer. Change to `test` once fixed.
  // Run them anyway with A11Y_KNOWN=1 to check a fix.
  (process.env.A11Y_KNOWN === '1' ? test : test.fixme)(`${bug}: ${rule} is fixed on ${pages.join(', ')}`, async ({ page }) => {
    for (const name of pages) {
      await open[name](page);
      expect(await blockingViolations(page, name, rule), `${bug} on ${name}`).toEqual([]);
    }
  });
}
