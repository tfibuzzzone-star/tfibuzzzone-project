const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { chromium, request } = require('playwright');

const base = 'http://127.0.0.1:3087';
const accounts = JSON.parse(readFileSync('/tmp/tbz-wordpress-pilot/accounts.json', 'utf8'));
const token = () => randomBytes(32).toString('hex');

async function reviewer(browser, account) {
  const context = await browser.newContext();
  await context.request.get(base + '/wp-login.php');
  const login = await context.request.post(base + '/wp-login.php', {
    form: { log: account.login, pwd: account.password, testcookie: '1', 'wp-submit': 'Log In', redirect_to: base + '/wp-admin/' },
    maxRedirects: 0,
  });
  assert.equal(login.status(), 302, 'Test reviewer could not sign in.');
  const page = await context.newPage();
  await page.goto(base + '/?page_id=' + accounts.page + '&preview=true');
  assert.equal(await page.locator('body.tbz-preview-page').count(), 1);
  const appWidth = await page.locator('[data-tbz-app]').evaluate((app) => app.clientWidth);
  assert.equal(appWidth, page.viewportSize().width, 'The WordPress draft must use the full viewport.');
  const config = await page.evaluate(() => window.tbzDemo);
  assert.equal(config.mode, 'server');

  async function call(show, attempt, action, seats) {
    const headers = { 'X-WP-Nonce': config.nonce };
    if (attempt) headers['X-TBZ-Hold'] = attempt;
    const url = config.restBase + show;
    const response = action
      ? await context.request.post(url, { headers, data: { action, seats } })
      : await context.request.get(url, { headers });
    return { status: response.status(), body: await response.json(), headers: response.headers() };
  }

  return { page, config, call };
}

async function sharedMobile(first, second) {
  const { createStagingClient } = await import('../../mobile/src/staging.ts');
  const endpoint = base + '/?rest_route=/tbz/v1/mobile/drafts/' + accounts.page + '/shows/ruby-v1';
  const tools = base + '/wp-admin/tools.php?page=tbz-mobile-staging';
  assert.equal((await second.page.context().request.get(tools)).status(), 403);
  await first.page.goto(tools);
  await first.page.getByLabel('Booking draft page ID').fill(String(accounts.page));
  await first.page.getByRole('button', { name: 'Create pairing key' }).click();
  const pairing = await first.page.getByLabel('Pairing key', { exact: true }).inputValue();
  assert.match(pairing, /^[1-9][0-9]*-[a-f0-9]{64}$/);
  const key = pairing.slice(pairing.indexOf('-') + 1);
  assert.equal((await fetch(endpoint)).status, 403);
  assert.equal((await fetch(endpoint.replace('/drafts/' + accounts.page, '/drafts/99999'), { headers: { 'X-TBZ-Mobile': key } })).status, 403);
  const proxy = process.env.TBZ_TEST_MOBILE_PROXY;
  if (proxy) {
    const query = new URL(endpoint).search;
    assert.equal((await fetch(proxy + '/' + query, { headers: { 'X-TBZ-Mobile': key } })).status, 401);
    const browserOnly = await fetch(proxy + '/' + query, {
      headers: { Authorization: 'Basic ' + Buffer.from('fixture-reviewer:fixture-browser').toString('base64') },
    });
    assert.equal(browserOnly.status, 403);
    assert.equal((await browserOnly.json()).code, 'tbz_mobile_pairing');
  }

  const client = createStagingClient(pairing, 'fixture-reviewer', 'fixture-browser', async (url, options) => {
    const target = new URL(url);
    assert.equal(target.origin, 'https://staging.tfibuzzzone.com');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    const headers = new Headers(options.headers);
    assert.equal(headers.get('Authorization'), 'Basic ' + Buffer.from('fixture-reviewer:fixture-browser').toString('base64'));
    if (!proxy) headers.delete('Authorization');
    return fetch((proxy || base) + '/' + target.search, { ...options, headers });
  });
  const fresh = await client('ruby-v1');
  assert.equal(fresh.attempt, null);
  assert(!fresh.unavailable.includes('D1'));
  const held = await client('ruby-v1', fresh.nextHoldKey, { action: 'hold', seats: ['D1'] });
  assert.equal(held.attempt.state, 'held');
  assert.equal((await second.call('ruby-v1', token(), 'hold', ['D1'])).status, 409);
  assert.equal((await client('amber-v1', fresh.nextHoldKey)).attempt, null);
  const booked = await client('ruby-v1', fresh.nextHoldKey, { action: 'confirm' });
  assert.match(booked.attempt.reference, /^TBZ-DEMO-[A-F0-9]{20}$/);
  assert.equal((await client('ruby-v1', fresh.nextHoldKey, { action: 'confirm' })).attempt.reference, booked.attempt.reference);
  assert((await first.call('ruby-v1')).body.unavailable.includes('D1'));
  const next = await client('ruby-v1', booked.nextHoldKey, { action: 'hold', seats: ['D2'] });
  assert.equal(next.attempt.state, 'held');
  assert.equal((await client('ruby-v1', booked.nextHoldKey, { action: 'release' })).attempt.state, 'released');
  const reset = await fetch(endpoint, {
    method: 'POST', headers: { 'X-TBZ-Mobile': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reset' }),
  });
  assert.equal(reset.status, 400);
  await first.page.getByRole('button', { name: 'Create pairing key' }).click();
  let rotated = (await first.page.getByLabel('Pairing key', { exact: true }).inputValue()).split('-')[1];
  await assert.rejects(client('ruby-v1'), /invalid, expired or revoked/);
  assert.equal((await fetch(endpoint, { headers: { 'X-TBZ-Mobile': rotated } })).status, 200);
  assert(Number.isSafeInteger(accounts.page) && accounts.page > 0);
  execFileSync('docker', ['exec', 'tbz-pilot-db', 'sh', '-c',
    `MYSQL_PWD="$MARIADB_PASSWORD" mariadb --user="$MARIADB_USER" "$MARIADB_DATABASE" -e "UPDATE wp_options SET option_value = UNIX_TIMESTAMP() - 1 WHERE option_name = '_transient_timeout_tbz-mobile-staging-${accounts.page}'"`],
  { stdio: 'pipe' });
  assert.equal((await fetch(endpoint, { headers: { 'X-TBZ-Mobile': rotated } })).status, 403);
  await first.page.getByRole('button', { name: 'Create pairing key' }).click();
  rotated = (await first.page.getByLabel('Pairing key', { exact: true }).inputValue()).split('-')[1];
  await first.page.getByRole('button', { name: 'Revoke pairing key' }).click();
  assert.equal((await fetch(endpoint, { headers: { 'X-TBZ-Mobile': rotated } })).status, 403);
  console.log('Passed mobile pairing, rotation, expiry and revocation, browser contention, recovery and shared seat confirmation.');
}

async function test() {
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  try {
    const first = await reviewer(browser, accounts.admin);
    const second = await reviewer(browser, accounts.editor);
    const anonymous = await request.newContext();
    const forbidden = await anonymous.get(first.config.restBase + 'ruby-v1');
    assert.equal(forbidden.status(), 401);
    await anonymous.dispose();

    const seats = ['B5', 'B6', 'B7', 'B8'];
    const entries = [first, second].map((person) => ({ person, key: token() }));
    const race = await Promise.all(entries.map(({ person, key }) => person.call('ruby-v1', key, 'hold', seats)));
    assert.deepEqual(race.map((result) => result.status).sort(), [200, 409], JSON.stringify(race));
    const winnerIndex = race.findIndex((result) => result.status === 200);
    const { person: winner, key } = entries[winnerIndex];
    const loser = entries[1 - winnerIndex].person;
    const held = race[winnerIndex];
    assert.match(held.headers['cache-control'], /no-store/);
    assert.deepEqual(held.body.attempt.seats, seats);
    assert(held.body.attempt.expiresAt > held.body.serverNow);

    const repeatHold = await winner.call('ruby-v1', key, 'hold', seats);
    assert.equal(repeatHold.body.attempt.expiresAt, held.body.attempt.expiresAt);
    assert.equal((await winner.call('ruby-v1', key, 'hold', ['A4'])).status, 409);
    assert.equal((await loser.call('ruby-v1', key)).body.attempt, null);
    assert.equal((await loser.call('ruby-v1', key, 'confirm')).status, 404);
    assert.equal((await loser.call('ruby-v1', token(), 'hold', ['B5', 'C2'])).status, 409);

    const released = await winner.call('ruby-v1', key, 'release');
    assert.equal(released.body.attempt.state, 'released');
    assert(!released.body.unavailable.includes('B5'));
    assert(!released.body.unavailable.includes('C2'));
    assert.equal((await winner.call('ruby-v1', key, 'release')).status, 200);
    assert.equal((await winner.call('ruby-v1', key, 'confirm')).status, 409);

    const expiredKey = token();
    assert.equal((await first.call('ruby-v1', expiredKey, 'hold', ['C1'])).status, 200);
    execFileSync('docker', ['exec', 'tbz-pilot-db', 'sh', '-c',
      'MYSQL_PWD="$MARIADB_PASSWORD" mariadb --user="$MARIADB_USER" "$MARIADB_DATABASE" -e "UPDATE wp_tbz_demo_holds SET expires_at=UNIX_TIMESTAMP()-1 WHERE state=\x27held\x27; UPDATE wp_tbz_demo_seats SET hold_until=UNIX_TIMESTAMP()-1 WHERE hold_hash IS NOT NULL"'],
      { stdio: 'pipe' });
    const expired = await first.call('ruby-v1', expiredKey);
    assert.equal(expired.body.attempt.state, 'expired');
    assert(!expired.body.unavailable.includes('C1'));
    assert.equal((await first.call('ruby-v1', expiredKey, 'confirm')).status, 409);
    const newKey = token();
    assert.equal((await second.call('ruby-v1', newKey, 'hold', ['C1'])).status, 200);
    assert.equal((await first.call('ruby-v1', expiredKey, 'release')).status, 200);
    assert((await first.call('ruby-v1')).body.unavailable.includes('C1'));

    const confirmed = await second.call('ruby-v1', newKey, 'confirm');
    assert.equal(confirmed.body.attempt.state, 'confirmed');
    assert.match(confirmed.body.attempt.reference, /^TBZ-DEMO-/);
    const retry = await second.call('ruby-v1', newKey, 'confirm');
    assert.equal(retry.body.attempt.reference, confirmed.body.attempt.reference);
    assert.equal((await first.call('ruby-v1', token(), 'hold', ['C1'])).status, 409);
    assert(!(await second.call('amber-v1')).body.unavailable.includes('C1'));

    const page = first.page;
    await page.getByRole('button', { name: 'Try booking demo' }).click();
    const toggle = page.getByRole('button', { name: 'View from seat' });
    assert(await toggle.isDisabled());
    await page.getByRole('button', { name: 'Seat A4', exact: true }).click();
    await toggle.click();
    await page.getByText('View from seat A4 · Ruby Screen').waitFor();
    const canvas = page.locator('[data-primary-view] [data-view-canvas]');
    const front = await canvas.evaluate((surface) => surface.toDataURL());
    await page.getByRole('button', { name: 'Seat E8', exact: true }).click();
    await page.getByText('View from seat E8 · Ruby Screen').waitFor();
    assert.notEqual(await canvas.evaluate((surface) => surface.toDataURL()), front);
    await page.getByRole('button', { name: 'Compare two seats' }).click();
    const comparison = page.locator('[data-secondary-view]');
    await comparison.getByText('View from seat A4 · Ruby Screen').waitFor();
    const comparisonPixels = await comparison.locator('canvas').evaluate((surface) => surface.toDataURL());
    assert.equal(comparisonPixels, front);
    await page.getByRole('button', { name: 'Seat B1', exact: true }).click();
    await page.getByRole('combobox', { name: 'Seat to compare' }).selectOption('E8');
    await comparison.getByText('View from seat E8 · Ruby Screen').waitFor();
    await page.getByRole('button', { name: 'Hide seat view' }).click();
    await page.getByRole('button', { name: 'Find 4 together' }).click();
    await page.getByRole('button', { name: 'Hold demo seats' }).click();
    await page.getByRole('button', { name: 'Confirm demo booking' }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Try booking demo' }).click();
    await page.getByRole('button', { name: 'Confirm demo booking' }).click();
    await page.getByText(/Demo booking confirmed · TBZ-DEMO-/).waitFor();
    await page.setViewportSize({ width: 320, height: 800 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    const seatGridFits = await page.locator('[data-seat-grid]').evaluate((grid) => grid.scrollWidth <= grid.clientWidth);
    assert(seatGridFits, 'The mobile draft must show the full seat map without clipping.');
    console.log('Passed full-width WordPress desktop and mobile UI, editor permissions, concurrent holds, atomic rollback, idempotent retries, release, expiry, cross-show isolation and reload recovery.');
    if (process.env.TBZ_TEST_STAGING === '1') {
      assert.equal(first.config.canReset, true);
      assert.equal(second.config.canReset, false);
      assert.equal((await second.call('ruby-v1', token(), 'reset')).status, 403);
      const otherShowKey = token();
      assert.equal((await first.call('amber-v1', otherShowKey, 'hold', ['C1'])).status, 200);
      assert.equal((await first.call('amber-v1', otherShowKey, 'confirm')).status, 200);
      const activeKey = token();
      assert.equal((await second.call('ruby-v1', activeKey, 'hold', ['A4'])).status, 200);
      page.once('dialog', (dialog) => dialog.accept());
      await page.getByRole('button', { name: 'Reset demo bookings for this show' }).click();
      await page.getByText('Demo seats reset for this show. You can book them again.').waitFor();
      assert((await second.call('ruby-v1')).body.unavailable.includes('A2'));
      assert.equal((await second.call('ruby-v1', activeKey)).body.attempt.state, 'held');
      assert.equal((await second.call('ruby-v1', newKey)).body.attempt.state, 'reset');
      assert.equal((await second.call('ruby-v1', newKey, 'confirm')).status, 409);
      assert((await first.call('amber-v1')).body.unavailable.includes('C1'));
      const reusableKey = token();
      assert.equal((await first.call('ruby-v1', reusableKey, 'hold', ['C1'])).status, 200);
      assert.match((await first.call('ruby-v1', reusableKey, 'confirm')).body.attempt.reference, /^TBZ-DEMO-/);
      const group = ['B5', 'B6', 'B7', 'B8'];
      for (let run = 0; run < 20; run++) {
        const key = token();
        assert.equal((await first.call('ruby-v1', key, 'hold', group)).status, 200);
        assert.equal((await first.call('ruby-v1', key, 'confirm')).status, 200);
        const reset = await first.call('ruby-v1', token(), 'reset');
        assert.equal(reset.status, 200);
        assert(group.every((seat) => !reset.body.unavailable.includes(seat)));
      }
      console.log('Passed staging administrator reset, editor denial, atomic inventory boundaries, and 20 consecutive four-seat booking and reset cycles.');
      if (process.env.TBZ_TEST_MOBILE === '1') await sharedMobile(first, second);
    } else {
      assert.equal(first.config.canReset, false);
      assert.equal((await first.call('ruby-v1', token(), 'reset')).status, 403);
      assert.equal((await fetch(base + '/?rest_route=/tbz/v1/mobile/drafts/' + accounts.page + '/shows/ruby-v1')).status, 404);
    }
  } finally {
    await browser.close();
  }
}

test().catch((error) => { console.error(error); process.exitCode = 1; });
