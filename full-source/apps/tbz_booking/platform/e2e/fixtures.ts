// Shared Playwright fixture: every test fails if the page logs a console error or throws an uncaught exception.
import { test as base, expect } from '@playwright/test';

export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await use(errors);
    expect(errors, 'no console errors or uncaught exceptions').toEqual([]);
  }, { auto: true }],
});

export { expect };

/** Cinema result cards (the search box also has a testID starting with "cinema-"). */
export const cinemaCards = '[data-testid^="cinema-"]:not([data-testid="cinema-search"])';
