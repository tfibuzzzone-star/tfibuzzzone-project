const { chromium } = require('playwright');
// Usage: API on :8787, web export served on :8081 (node scripts/serve.mjs dist 8081), then: node e2e/booking.e2e.cjs [screenshotDir]
const S = process.argv[2] ?? require('node:os').tmpdir();
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:8081/'); await p.getByTestId('hero-book').waitFor();
  await p.screenshot({ path: S + '/home.png' });
  await p.getByTestId('hero-book').click(); await p.locator('[data-testid^="show-"]').first().waitFor();
  await p.screenshot({ path: S + '/movie.png' });
  await p.locator('[data-testid^="show-"]').first().click(); await p.getByTestId('best-seats').waitFor();
  await p.getByTestId('count-3').click(); await p.getByTestId('best-seats').click();
  await p.screenshot({ path: S + '/show.png' });
  await p.getByTestId('hold').click(); await p.getByTestId('confirm').waitFor();
  await p.getByTestId('confirm').click(); await p.getByTestId('booking-ref').waitFor();
  console.log('ref', await p.getByTestId('booking-ref').textContent());
  await p.screenshot({ path: S + '/ticket.png' });
  // Bug fix: directory theatre → seat map, not the government link
  await p.goto('http://localhost:8081/cinemas'); await p.getByTestId('cinema-search').fill('ravi');
  await p.waitForTimeout(800); await p.locator('[data-testid^="cinema-"]').nth(1).click();
  await p.locator('[data-testid^="seatmap-"]').first().waitFor(); await p.screenshot({ path: S + '/cinema.png', fullPage: true });
  await p.locator('[data-testid^="seatmap-"]').first().click(); await p.locator('[data-testid^="seat-"]').first().waitFor();
  await p.screenshot({ path: S + '/preview.png' });
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await m.goto('http://localhost:8081/'); await m.getByTestId('lang-toggle').click(); await m.waitForTimeout(800);
  await m.screenshot({ path: S + '/mobile-te.png' });
  console.log('errors', errs); if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(async e => { console.error('FAIL', e.message); process.exit(1); });
