const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');

const base = 'http://127.0.0.1:3087';
const index = base + '/wp-admin/tools.php?page=tbz-seating-charts';
const accounts = JSON.parse(readFileSync('/tmp/tbz-wordpress-pilot/accounts.json', 'utf8'));
const header = 'section,section_order,row_label,row_order,group_order,position,seat_label,kind,aisle_before_row';
const valid = [
  header,
  'Stalls,1,B,2,1,1,01,recliner,yes',
  'Stalls,1,A,1,1,1,01,standard,no',
  'Stalls,1,A,1,1,2,,gap,no',
  'Stalls,1,A,1,2,4,W1,wheelchair,no',
].join('\r\n') + '\r\n';
const screenId = 'qa-screen-' + Date.now();

async function login(browser, account) {
  const context = await browser.newContext();
  await context.request.get(base + '/wp-login.php');
  const login = await context.request.post(base + '/wp-login.php', {
    form: { log: account.login, pwd: account.password, testcookie: '1', 'wp-submit': 'Log In', redirect_to: base + '/wp-admin/' },
    maxRedirects: 0,
  });
  assert.equal(login.status(), 302, 'Test reviewer could not sign in.');
  const page = await context.newPage();
  return page;
}

async function submit(page, csv, date = '2026-12-04', lane = 'test', measurements) {
  await page.goto(index);
  await page.getByLabel('Venue ID').fill('cbc-TH20140009790');
  await page.getByLabel('Operator screen ID').fill(screenId);
  await page.getByLabel('Screen name').fill('QA Screen');
  await page.getByLabel('Layout effective date').fill(date);
  await page.getByLabel('Source chart date').fill('2026-12-04');
  await page.getByLabel('Screen orientation').fill('Screen at the front, rows in order.');
  await page.getByLabel('Source reference').fill('Fictional chart made for the isolated QA site');
  await page.getByLabel('Chart type').selectOption(lane);
  await page.getByLabel('Licensed capacity').fill('3');
  await page.getByLabel('Seating chart CSV').setInputFiles({ name: 'qa-layout.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  if (measurements) {
    await page.getByLabel('Auditorium measurements JSON').setInputFiles({
      name: 'measurements.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(measurements)),
    });
  }
  await page.getByRole('button', { name: 'Save draft layout' }).click();
  await page.locator('.tbz-layout-admin .notice').first().waitFor();
  return new URL(page.url()).searchParams.get('layout');
}

async function approve(page) {
  await page.getByRole('checkbox', { name: /compared the printed labels/ }).check();
  const measurements = page.getByRole('checkbox', { name: /compared the screen and seat measurements/ });
  if (await measurements.isVisible()) await measurements.check();
  await page.getByRole('button', { name: 'Approve layout version' }).click();
}

async function createShow(page, date, operatorReference, price = '180.50') {
  await page.getByLabel('Film title').fill('QA feature');
  await page.getByLabel('Operator show reference').fill(operatorReference);
  await page.getByLabel('Show date').fill(date);
  await page.getByLabel('Showtime in India Standard Time').fill('14:45');
  await page.getByLabel('Test price in INR').fill(price);
  await page.getByRole('button', { name: 'Save pilot show draft' }).click();
}

async function checkCustomerCheckout(browser, admin, { later, endpoint, verifyEndpoint, setStatus }) {
  const route = base + '/wp-admin/admin.php?page=tbz-pilot-checkout';
  const operatorRoute = base + '/wp-admin/admin.php?page=tbz-box-office';
  const customer = await login(browser, accounts.customer);
  const operator = await login(browser, accounts.operator);
  const customerContext = customer.context();
  await customer.setViewportSize({ width: 390, height: 844 });
  assert.equal((await customer.goto(route)).status(), 403);
  assert.equal((await operator.goto(route)).status(), 403);

  await admin.goto(index + '&layout=' + later);
  await createShow(admin, '2027-01-02', 'CUSTOMER-CHECKOUT-SHOW');
  await admin.getByRole('listitem').filter({ hasText: 'CUSTOMER-CHECKOUT-SHOW' })
    .getByRole('link', { name: 'Open checkout rehearsal' }).click();
  await admin.getByLabel('Operator test allocation reference').fill('Private customer QA allocation');
  await admin.getByRole('checkbox', { name: 'Stalls row A seat 01' }).check();
  await admin.getByRole('checkbox', { name: 'Stalls row A seat W2' }).check();
  await admin.getByRole('button', { name: 'Save test allocation' }).click();
  const adminUrl = admin.url();
  const checkoutShow = new URL(adminUrl).searchParams.get('pilot_show');
  const adminPost = base + '/wp-admin/admin-post.php';
  const grant = { action: 'tbz_checkout_access', show_id: checkoutShow, tester_login: accounts.customer.login, access_action: 'assign' };
  assert.equal((await admin.request.post(adminPost, { form: grant })).status(), 403);
  assert.equal((await customer.request.post(adminPost, { form: grant })).status(), 403);

  await admin.getByLabel('Customer tester WordPress username').fill(accounts.editor.login);
  await admin.getByRole('button', { name: 'Assign checkout tester' }).click();
  await admin.getByText(/Choose a separate customer tester account/).waitFor();
  await admin.getByLabel('Customer tester WordPress username').fill(accounts.customer.login);
  await admin.getByRole('button', { name: 'Assign checkout tester' }).click();
  await admin.getByText('Checkout access assigned for this show.').waitFor();
  await admin.getByLabel('Operator WordPress username').fill(accounts.customer.login);
  await admin.getByRole('button', { name: 'Assign operator' }).click();
  await admin.getByText(/eligible WordPress operator account/).waitFor();

  assert.equal((await customer.goto(route)).status(), 200);
  assert.equal((await operator.goto(route)).status(), 403);
  assert.equal((await customer.request.get(operatorRoute)).status(), 403);
  assert.equal((await customer.request.get(adminUrl)).status(), 403);
  const app = customer.locator('[data-tbz-pilot]');
  assert.equal(await customer.getByText('Private customer QA allocation').count(), 0);
  assert.equal(await customer.getByRole('button', { name: 'Request full test refund' }).count(), 0);
  assert.equal(await app.locator('[data-ticket-form]').count(), 0);
  const ownEndpoint = await app.getAttribute('data-availability');
  const nonce = await app.getAttribute('data-nonce');
  const headers = { 'X-WP-Nonce': nonce };
  assert.equal((await customer.request.get(ownEndpoint, { headers })).status(), 200);
  assert.equal((await customer.request.get(endpoint, { headers })).status(), 403);
  assert.equal((await customer.request.post(verifyEndpoint, { headers, data: { reference: 'TBZ-DEMO-00000000000000000000' } })).status(), 403);
  assert.equal((await customer.request.post(ownEndpoint, { data: { action: 'hold' } })).status(), 401);
  assert.equal((await customer.request.post(ownEndpoint, {
    headers: { ...headers, 'X-TBZ-Hold': randomBytes(32).toString('hex') },
    data: { action: 'hold', seats: ['000100020001'] },
  })).status(), 400);

  let native;
  let repairNative;
  let expireNative;
  let nativeEndpoint;
  let nativeHeaders;
  if (process.env.TBZ_TEST_NATIVE_PILOT === '1') {
    const { createPilotClient, pilotPairingScope } = await import('../../mobile/src/staging.ts');
    const routePath = '/tbz/v1/mobile/pilot-shows/' + checkoutShow + '/checkout';
    nativeEndpoint = base + '/?rest_route=' + encodeURIComponent(routePath);
    const pairingForm = { pilot_pairing_action: 'pair' };
    assert.equal((await customer.request.post(route, { form: pairingForm })).status(), 403);
    assert.equal((await fetch(nativeEndpoint)).status, 403);
    const generate = async () => {
      await customer.getByRole('button', { name: 'Create pilot pairing' }).click();
      return customer.getByLabel('Pilot pairing code').inputValue();
    };
    const previousCode = await generate();
    const code = await generate();
    assert.notEqual(code, previousCode);
    const headersFor = (key) => ({ 'X-TBZ-Mobile': key.split('-').slice(1).join('-') });
    assert.equal((await fetch(nativeEndpoint, { headers: headersFor(previousCode) })).status, 403);
    nativeHeaders = headersFor(code);
    const otherShow = new URL(nativeEndpoint);
    otherShow.searchParams.set('rest_route', '/tbz/v1/mobile/pilot-shows/99999/checkout');
    assert.equal((await fetch(otherShow, { headers: nativeHeaders })).status, 403);
    const transport = (url, options) => {
      const requestUrl = new URL(url);
      assert.equal(requestUrl.origin, 'https://staging.tfibuzzzone.com');
      assert.equal(requestUrl.searchParams.get('rest_route'), routePath);
      assert.equal(options.redirect, 'error');
      const forwarded = new Headers(options.headers);
      assert.equal(forwarded.get('Authorization'), 'Basic ' + Buffer.from('fixture-reviewer:fixture-browser').toString('base64'));
      forwarded.delete('Authorization');
      return fetch(base + '/' + requestUrl.search, { ...options, headers: forwarded });
    };
    native = createPilotClient(code, 'fixture-reviewer', 'fixture-browser', transport);
    expireNative = () => {
      const owner = pilotPairingScope(code).split('-')[1];
      assert.match(owner, /^\d+$/);
      execFileSync('docker', ['exec', 'tbz-pilot-db', 'sh', '-c',
        'MYSQL_PWD="$MARIADB_PASSWORD" mariadb --user="$MARIADB_USER" "$MARIADB_DATABASE" -e "UPDATE wp_options SET option_value = UNIX_TIMESTAMP() - 1 WHERE option_name = \'_transient_timeout_tbz-mobile-pilot-' + owner + '\'"']);
    };
    repairNative = async () => {
      const replacement = await generate();
      assert.equal(pilotPairingScope(replacement), pilotPairingScope(code));
      assert.throws(() => createPilotClient(replacement.replace(/^\d+/, '99999'), 'fixture-reviewer', 'fixture-browser',
        transport, pilotPairingScope(code)), /same WordPress account and show/);
      nativeHeaders = headersFor(replacement);
      return createPilotClient(replacement, 'fixture-reviewer', 'fixture-browser', transport, pilotPairingScope(code));
    };
    const snapshot = await native();
    assert.equal(snapshot.show.priceMinor, 18050);
    assert.deepEqual(snapshot.show.rows.map((row) => row.seats.map((seat) => seat.label)), [['01', 'W2']]);
    assert.equal(snapshot.show.startsAt, '2027-01-02T09:15:00Z');
    assert.equal(snapshot.show.paymentMode, setStatus ? 'razorpay_test' : 'simulation');
    assert.equal(snapshot.attempt, null);
    const ownApiReply = await fetch(nativeEndpoint, { headers: nativeHeaders });
    assert.equal(ownApiReply.headers.get('Cache-Control'), 'private, no-store');
    assert(!JSON.stringify(await ownApiReply.json()).includes('Private customer QA allocation'));
    const seatKey = snapshot.show.rows[0].seats[0].key;
    const ownHold = await native(snapshot.nextHoldKey, { action: 'hold', seats: [seatKey] });
    assert.deepEqual(ownHold.attempt.seats, [seatKey]);
    const webAvailability = await customer.request.get(ownEndpoint, { headers: { 'X-WP-Nonce': await app.getAttribute('data-nonce') } });
    assert((await webAvailability.json()).unavailable.includes(seatKey));
    assert.equal((await native(snapshot.nextHoldKey, { action: 'release' })).attempt.state, 'released');
    await app.getByRole('button', { name: 'Refresh availability' }).click();
  }

  await app.getByRole('button', { name: 'Stalls row A seat 01' }).click();
  await app.getByRole('button', { name: 'Stalls row A seat W2' }).click();
  await app.getByRole('button', { name: 'Hold test seats' }).click();
  await app.getByText(/Test hold active/).waitFor();
  await customer.reload();
  await app.getByText(/Test hold active/).waitFor();
  if (native) {
    const token = await customer.evaluate(() => Object.entries(sessionStorage).find(([key]) => key.startsWith('tbz-pilot:'))?.[1]);
    assert.match(token, /^[a-f0-9]{64}$/);
    expireNative();
    await assert.rejects(native(token), (error) => error.code === 'tbz_mobile_pilot_pairing');
    const replacement = await repairNative();
    await assert.rejects(native(token), (error) => error.code === 'tbz_mobile_pilot_pairing');
    native = replacement;
    const held = await native(token);
    assert.equal(held.attempt.state, 'held');
    assert.equal((await native(randomBytes(32).toString('hex'))).attempt, null);
    if (setStatus) {
      await setStatus('created');
      const prepared = await native(token, { action: 'start_gateway' });
      assert.equal(prepared.payment.url, 'https://rzp.io/test-fixture');
      assert.equal(prepared.payment.amountMinor, 36100);
      await setStatus('paid');
      const paid = await native(token, { action: 'check_gateway' });
      assert.equal(paid.attempt.state, 'confirmed');
      assert.equal((await native(token, { action: 'check_gateway' })).attempt.reference, paid.attempt.reference);
      assert.equal(paid.payment.id, undefined);
    } else {
      assert.equal((await native(token, { action: 'confirm' })).attempt.state, 'confirmed');
    }
    await customer.reload();
  } else if (setStatus) {
    await setStatus('created');
    await app.getByRole('button', { name: 'Prepare Razorpay test payment' }).click();
    await app.getByRole('link', { name: 'Open hosted Test Mode checkout' }).waitFor();
    await setStatus('paid');
    await app.getByRole('button', { name: 'Verify Razorpay test payment' }).click();
    await app.getByText('Test capture verified.', { exact: true }).waitFor();
  } else {
    await app.getByRole('button', { name: 'Confirm test booking' }).click();
  }
  const receipt = app.getByRole('region', { name: 'Test booking receipt' });
  await receipt.waitFor();
  const reference = await receipt.locator('[data-receipt-reference]').innerText();
  assert.match(reference, /^TBZ-DEMO-[A-F0-9]{20}$/);
  await receipt.getByText(/seat 01.*seat W2/).waitFor();
  await customer.reload();
  await receipt.getByText(reference).waitFor();

  await admin.getByLabel('Operator WordPress username').fill(accounts.operator.login);
  await admin.getByRole('button', { name: 'Assign operator' }).click();
  await operator.goto(operatorRoute);
  await operator.getByLabel('Test booking reference').fill(reference);
  await operator.getByRole('button', { name: 'Verify and record test ticket' }).click();
  await operator.getByText(/Test ticket verified .*seat 01/).waitFor();
  await admin.reload();
  await admin.getByRole('listitem').filter({ hasText: reference }).waitFor();
  await admin.getByLabel('Operator WordPress username').fill(accounts.operator.login);
  await admin.getByRole('button', { name: 'Revoke operator' }).click();

  const lastNonce = await app.getAttribute('data-nonce');
  await receipt.getByRole('button', { name: 'Start another test booking' }).click();
  await receipt.waitFor({ state: 'hidden' });
  assert(await app.getByRole('button', { name: 'Stalls row A seat 01' }).isDisabled());
  await admin.getByLabel('Customer tester WordPress username').fill(accounts.customer.login);
  await admin.getByRole('button', { name: 'Revoke checkout tester' }).click();
  await admin.getByText('Checkout access removed for this account and show.').waitFor();
  assert.equal((await customer.request.get(ownEndpoint, { headers: { 'X-WP-Nonce': lastNonce } })).status(), 403);
  assert.equal((await customer.goto(route)).status(), 403);
  if (native) {
    assert.equal((await fetch(nativeEndpoint, { headers: nativeHeaders })).status, 403);
    console.log('Passed native pilot pairing rotation and expiry, show binding, shared hold and payment recovery, and access revocation.');
  }
  await customerContext.close();
  await operator.context().close();
  console.log('Passed customer checkout with a separate staging account, scoped REST access, a repeatable receipt and independent box-office verification.');
}

async function checkBoxOffice(browser, admin, editor, { later, rehearsalUrl, reference, endpoint, setStatus }) {
  const route = base + '/wp-admin/admin.php?page=tbz-box-office';
  const operator = await login(browser, accounts.operator);
  assert.equal((await operator.goto(route)).status(), 403);
  assert.equal((await editor.request.get(route)).status(), 403);

  const access = async (action, login = accounts.operator.login) => {
    await admin.getByLabel('Operator WordPress username').fill(login);
    await admin.getByRole('button', { name: action + ' operator' }).click();
  };
  await access('Assign', accounts.admin.login);
  await admin.getByText(/eligible WordPress operator account/).waitFor();
  await access('Assign');
  await admin.getByText('Box-office access assigned for this rehearsal show.').waitFor();
  assert.equal((await operator.goto(route)).status(), 200);
  assert.equal((await operator.request.get(index)).status(), 403);
  assert([401, 403].includes((await operator.request.get(endpoint)).status()));
  const nonceFailure = await operator.request.post(route, { form: { ticket_reference: reference } });
  assert.equal(nonceFailure.status(), 403);

  const scan = async (value) => {
    await operator.getByLabel('Test booking reference').fill(value);
    await operator.getByRole('button', { name: 'Verify and record test ticket' }).click();
  };
  await scan('TBZ-DEMO-00000000000000000000');
  await operator.getByText('No confirmed test ticket matches this rehearsal show.').waitFor();
  if (setStatus) {
    await setStatus('refunded');
    await scan(reference);
    await operator.getByText(/full test refund.*verification failed/).waitFor();
    await admin.reload();
    assert.equal(await admin.getByRole('heading', { name: 'Recent box-office checks' }).count(), 0);
    await setStatus('paid');
  }
  const nonce = await operator.locator('form').filter({
    has: operator.getByRole('button', { name: 'Verify and record test ticket' }),
  }).locator('[name="_wpnonce"]').inputValue();
  const contenders = await Promise.all([reference, reference.toLowerCase()].map((testReference) => operator.request.post(route, {
    form: { ticket_reference: testReference, _wpnonce: nonce, _wp_http_referer: '/wp-admin/admin.php?page=tbz-box-office' },
  })));
  for (const reply of contenders) {
    assert.equal(reply.status(), 200);
    assert.match(await reply.text(), /Box-office check first recorded at/);
  }
  await scan(reference.toLowerCase());
  await operator.getByText(/Test ticket verified .*seat 01.*seat W2/).waitFor();
  const result = operator.getByText(/Box-office check first recorded at/);
  const recorded = await result.innerText();
  assert.match(recorded, setStatus ? /Razorpay test capture verified/ : /No linked Razorpay test payment/);
  await scan(reference);
  await result.waitFor();
  assert.equal(await result.innerText(), recorded);
  if (setStatus) {
    await setStatus('partial_refund');
    await scan(reference);
    await operator.getByText(/partial test refund.*verification failed/).waitFor();
  }

  await admin.goto(rehearsalUrl);
  assert.equal(await admin.getByRole('listitem').filter({ hasText: reference }).count(), 1);
  await admin.goto(index + '&layout=' + later);
  await createShow(admin, '2027-01-02', 'BOX-OFFICE-OTHER-SHOW');
  await admin.getByRole('listitem').filter({ hasText: 'BOX-OFFICE-OTHER-SHOW' })
    .getByRole('link', { name: 'Open checkout rehearsal' }).click();
  await admin.getByLabel('Operator test allocation reference').fill('Second fictional allocation');
  await admin.getByRole('checkbox', { name: 'Stalls row A seat 01' }).check();
  await admin.getByRole('button', { name: 'Save test allocation' }).click();
  const other = admin.url();
  await access('Assign');
  await admin.getByText(/assigned to another rehearsal show/).waitFor();

  await admin.goto(rehearsalUrl);
  await access('Revoke');
  await admin.getByText('Box-office access is removed for this account and show.').waitFor();
  assert.equal((await operator.goto(route)).status(), 403);
  assert.equal(await admin.getByRole('listitem').filter({ hasText: reference }).count(), 1);
  await admin.goto(other);
  await access('Assign');
  await admin.getByText('Box-office access assigned for this rehearsal show.').waitFor();
  await operator.goto(route);
  await operator.getByText(/Show BOX-OFFICE-OTHER-SHOW/).waitFor();
  await scan(reference);
  await operator.getByText('No confirmed test ticket matches this rehearsal show.').waitFor();
  await admin.reload();
  assert.equal(await admin.getByRole('heading', { name: 'Recent box-office checks' }).count(), 0);
  console.log(setStatus
    ? 'Passed staging box-office access, show binding, nonce, repeat recording, refund handling and revocation.'
    : 'Passed staging box-office access, show binding, nonce, simulated ticket recording and revocation.');
}

async function test() {
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  try {
    const editor = await login(browser, accounts.editor);
    assert.equal((await editor.goto(index)).status(), 403);
    const admin = await login(browser, accounts.admin);
    await submit(admin, valid + 'Stalls,1,A,1,2,4,W1,wheelchair,no\n');
    await admin.getByText(/duplicated in this row/).waitFor();

    const first = await submit(admin, '\ufeff' + valid);
    assert(first);
    await admin.getByText('Draft layout is ready for review.').waitFor();
    assert.deepEqual(await admin.locator('.tbz-chart-row-label').allTextContents(), ['A', 'B']);
    assert.equal(await admin.locator('.tbz-chart-position').count(), 4);
    assert.equal((await admin.locator('.tbz-chart-wheelchair').innerText()).trim(), 'W1');
    assert.equal((await admin.locator('.tbz-chart-standard').innerText()).trim(), '01');
    assert.equal(await admin.locator('.tbz-chart-row-aisle').count(), 1);
    const link = await admin.getByRole('link', { name: 'Download original CSV as text' }).getAttribute('href');
    const response = await admin.request.get(link);
    assert.equal(response.status(), 200);
    assert.deepEqual(await response.body(), Buffer.from('\ufeff' + valid));
    assert.equal((await editor.request.get(link)).status(), 403);

    assert.equal(await submit(admin, '\ufeff' + valid), first);
    await approve(admin);
    await admin.getByText('Approved layout version saved.').waitFor();
    assert.equal(await admin.getByRole('button', { name: 'Approve layout version' }).count(), 0);
    assert.equal(await admin.getByRole('button', { name: 'Save pilot show draft' }).count(), 0);

    const revision = await submit(admin, valid.replace('W1,wheelchair', 'W2,wheelchair'));
    assert.notEqual(revision, first);
    await approve(admin);
    await admin.getByText('Another version is already approved for this screen and effective date.').waitFor();

    const measured = {
      source: 'Isolated QA measurement sheet',
      screen: { width_m: 12, height_m: 5, bottom_m: 2 },
      seats: [{ section_order: 1, row_order: 1, position: 1, x_m: -1, distance_m: 10, eye_height_m: 1.2 }],
    };
    const invalid = { ...measured, seats: [{ ...measured.seats[0], position: 2 }] };
    await submit(admin, valid.replace('W1,wheelchair', 'W2,wheelchair'), '2027-01-01', 'operator', invalid);
    await admin.getByText('Measurements must match unique seats or wheelchair spaces in the chart.').waitFor();
    const later = await submit(admin, valid.replace('W1,wheelchair', 'W2,wheelchair'), '2027-01-01', 'operator', measured);
    await admin.getByText('Isolated QA measurement sheet').waitFor();
    assert.notEqual(later, first);
    await approve(admin);
    await admin.getByText(/Explain how the licensed capacity was reconciled/).waitFor();
    await admin.getByLabel('Review notes').fill('Isolated QA fixture. Capacity includes one wheelchair space.');
    await approve(admin);
    await admin.getByText('Approved layout version saved.').waitFor();
    await createShow(admin, '2027-01-02', 'SHOW-EXAMPLE');
    await admin.getByText('Pilot show draft saved.').waitFor();
    await admin.getByText('QA feature · 2027-01-02 14:45 IST · ₹180.50 · SHOW-EXAMPLE').waitFor();
    await createShow(admin, '2027-01-02', 'SHOW-EXAMPLE');
    await admin.getByText('Pilot show draft saved.').waitFor();
    assert.equal(await admin.getByText('QA feature · 2027-01-02 14:45 IST · ₹180.50 · SHOW-EXAMPLE').count(), 1);
    await createShow(admin, '2027-01-02', 'SHOW-EXAMPLE', '181.50');
    await admin.getByText(/reference is already saved with different show details/).waitFor();

    await admin.getByRole('link', { name: 'Open checkout rehearsal' }).click();
    await admin.getByLabel('Operator test allocation reference').fill('Fictional box office test grant');
    await admin.getByRole('checkbox', { name: 'Stalls row A seat 01' }).check();
    await admin.getByRole('checkbox', { name: 'Stalls row A seat W2' }).check();
    await admin.getByRole('button', { name: 'Save test allocation' }).click();
    const rehearsalUrl = admin.url();
    const rehearsal = admin.locator('[data-tbz-pilot]');
    const endpoint = await rehearsal.getAttribute('data-availability');
    const nonce = await rehearsal.getAttribute('data-nonce');
    const forbidden = await editor.request.get(endpoint, {
      headers: { 'X-WP-Nonce': await editor.evaluate(() => window.wpApiSettings?.nonce || '') },
    });
    assert([401, 403].includes(forbidden.status()));
    const deniedSeat = await admin.request.post(endpoint, {
      headers: { 'X-WP-Nonce': nonce, 'X-TBZ-Hold': randomBytes(32).toString('hex') },
      data: { action: 'hold', seats: ['000100020001'] },
    });
    assert.equal(deniedSeat.status(), 400);
    assert.equal(await rehearsal.getByRole('button', { name: 'Stalls row B seat 01' }).count(), 0);
    await rehearsal.getByRole('button', { name: 'Stalls row A seat 01' }).click();
    await rehearsal.getByText(/10.0 m from screen/).waitFor();
    await rehearsal.locator('[data-screen-view]').waitFor();
    await rehearsal.getByRole('button', { name: 'Stalls row A seat W2' }).click();
    await rehearsal.getByText('The operator did not supply measurements for this seat.').waitFor();
    await rehearsal.getByRole('button', { name: 'Hold test seats' }).click();
    const hostedMode = process.env.TBZ_TEST_RAZORPAY === '1';
    const advance = rehearsal.getByRole('button', { name: hostedMode ? 'Prepare Razorpay test payment' : 'Confirm test booking' });
    await advance.waitFor();

    const competitor = await login(browser, accounts.admin);
    await competitor.goto(rehearsalUrl);
    const competingEndpoint = await competitor.locator('[data-tbz-pilot]').getAttribute('data-availability');
    const competingNonce = await competitor.locator('[data-tbz-pilot]').getAttribute('data-nonce');
    const competingHold = await competitor.request.post(competingEndpoint, {
      headers: { 'X-WP-Nonce': competingNonce, 'X-TBZ-Hold': randomBytes(32).toString('hex') },
      data: { action: 'hold', seats: ['000100010001'] },
    });
    assert.equal(competingHold.status(), 409);
    await admin.reload();
    let setStatus;
    let retryCapture;
    let recoveredReference;
    if (hostedMode) {
      const fixtureUrl = new URL(endpoint);
      if (fixtureUrl.searchParams.has('rest_route')) {
        fixtureUrl.searchParams.set('rest_route', '/tbz-fixture/v1/razorpay');
      } else {
        fixtureUrl.pathname = '/wp-json/tbz-fixture/v1/razorpay';
      }
      const currentNonce = await rehearsal.getAttribute('data-nonce');
      const fixtureState = async (status) => {
        const response = await admin.request.post(fixtureUrl.href, {
          headers: { 'X-WP-Nonce': currentNonce }, data: { status },
        });
        assert.equal(response.status(), 200);
        return response.json();
      };
      setStatus = async (status) => (await fixtureState(status)).created;
      const verifyPayment = rehearsal.getByRole('button', { name: 'Verify Razorpay test payment' });
      const hostedLink = rehearsal.getByRole('link', { name: 'Open hosted Test Mode checkout' });
      const preparePayment = async () => {
        const pending = admin.waitForResponse((response) => response.url() === endpoint
          && response.request().method() === 'POST' && response.request().postDataJSON()?.action === 'start_gateway');
        await advance.click();
        const reply = await pending;
        assert.equal(reply.status(), 200, await reply.text());
        return (await reply.json()).payment.reference;
      };
      const releasedReference = await preparePayment();
      await hostedLink.waitFor();
      assert.equal(await hostedLink.getAttribute('href'), 'https://rzp.io/test-fixture');
      await preparePayment();
      await hostedLink.waitFor();
      assert.equal(await setStatus('created'), 1);
      await verifyPayment.click();
      await rehearsal.getByText(/Razorpay test status .*created/).waitFor();
      await rehearsal.getByRole('button', { name: 'Release hold' }).click();
      await setStatus('paid');
      await verifyPayment.click();
      await rehearsal.getByText(/hold has ended.*no ticket was issued/).waitFor();
      const recovery = await login(browser, accounts.admin);
      const recoveryAction = base + '/wp-admin/admin-post.php';
      const recoveryForm = { action: 'tbz_recover_gateway', show_id: new URL(rehearsalUrl).searchParams.get('pilot_show'), provider_reference: releasedReference };
      assert.equal((await editor.request.post(recoveryAction, { form: recoveryForm })).status(), 403);
      assert.equal((await recovery.request.post(recoveryAction, { form: recoveryForm })).status(), 403);
      const recover = async (providerReference, requestRefund = false, confirmRefund = false) => {
        await recovery.goto(rehearsalUrl);
        await recovery.getByLabel('Saved test payment reference').selectOption(providerReference);
        if (confirmRefund) await recovery.getByLabel('Confirm full Test Mode refund for an ended hold').check();
        await recovery.getByRole('button', { name: requestRefund ? 'Request full test refund' : 'Reconcile test payment' }).click();
        return recovery.locator('.tbz-layout-admin .notice').first();
      };
      await (await recover(releasedReference)).getByText(/hold has ended and no ticket was issued/).waitFor();
      await (await recover(releasedReference, true)).getByText(/Confirm that you want a full Test Mode refund/).waitFor();
      assert.equal((await fixtureState('refund_interrupted')).refund_requests, 0);
      await (await recover(releasedReference, true, true)).getByText(/test refund status could not be confirmed/).waitFor();
      assert.equal((await fixtureState('refund_interrupted')).refunds, 1);
      await (await recover(releasedReference, true, true)).getByText(/Razorpay test refund pending .*rfnd_fixture1/).waitFor();
      const retriedRefund = await fixtureState('refund_processed');
      assert.equal(retriedRefund.refunds, 1);
      assert.equal(retriedRefund.refund_requests, 2);
      await (await recover(releasedReference, true, true)).getByText(/full test refund.*No new ticket was issued/).waitFor();
      assert.equal((await fixtureState('created')).refund_requests, 2);
      await setStatus('created');
      await rehearsal.getByRole('button', { name: 'Stalls row A seat 01' }).click();
      await rehearsal.getByRole('button', { name: 'Stalls row A seat W2' }).click();
      await rehearsal.getByRole('button', { name: 'Hold test seats' }).click();
      await setStatus('create_interrupted');
      await advance.click();
      await rehearsal.getByText(/Razorpay could not complete the test request/).waitFor();
      await recovery.goto(rehearsalUrl);
      const heldReference = await recovery.getByLabel('Saved test payment reference').inputValue();
      assert.notEqual(heldReference, releasedReference);
      assert.equal(await setStatus('created'), 2);
      assert.equal(await preparePayment(), heldReference);
      await hostedLink.waitFor();
      await setStatus('paid');
      await (await recover(heldReference, true, true)).getByText(/only after an unconfirmed hold ends/).waitFor();
      assert.equal((await fixtureState('paid')).refund_requests, 2);
      assert.equal(await setStatus('refunded'), 2);
      await verifyPayment.click();
      await rehearsal.getByText(/Review the capture or refund status/).waitFor();
      await (await recover(heldReference)).getByText(/full test refund.*No new ticket was issued/).waitFor();
      await setStatus('paid');
      const recovered = (await recover(heldReference)).getByText(/Test payment reconciled/);
      await recovered.waitFor();
      recoveredReference = (await recovered.innerText()).match(/TBZ-DEMO-[A-F0-9]{20}/)?.[0];
      assert(recoveredReference);
      await (await recover(heldReference)).getByText('Test payment reconciled · ' + recoveredReference).waitFor();
      await (await recover(heldReference, true, true)).getByText(/only after an unconfirmed hold ends/).waitFor();
      assert.equal((await fixtureState('paid')).refund_requests, 2);
      console.log('Passed explicit refund consent, interrupted refund retry, single provider refund and active or booked hold denial.');
      const hold = await admin.evaluate((url) => {
        const route = new URL(url);
        return sessionStorage.getItem('tbz-pilot:' + route.pathname + route.search + ':gateway');
      }, endpoint);
      assert.match(hold, /^[a-f0-9]{64}$/);
      retryCapture = async () => {
        const response = await admin.request.post(endpoint, {
          headers: { 'X-WP-Nonce': currentNonce, 'X-TBZ-Hold': hold },
          data: { action: 'check_gateway' },
        });
        assert.equal(response.status(), 200);
        return (await response.json()).attempt.reference;
      };
      await verifyPayment.click();
      await rehearsal.getByText(/Test capture verified .*pay_fixture/).waitFor();
    } else {
      const confirm = rehearsal.getByRole('button', { name: 'Confirm test booking' });
      const outcome = rehearsal.getByLabel('Test outcome');
      await rehearsal.getByText(/Test amount .*361/).waitFor();
      await outcome.selectOption('declined');
      await confirm.click();
      await rehearsal.getByText(/Simulated payment declined/).waitFor();
      await outcome.selectOption('pending');
      await confirm.click();
      await rehearsal.getByText(/Simulated payment pending/).waitFor();
      await outcome.selectOption('approved');
      await confirm.click();
    }
    await rehearsal.getByText(/Test booking confirmed · TBZ-DEMO-/).waitFor();

    const ticket = rehearsal.getByLabel('Test booking reference');
    const reference = await ticket.inputValue();
    assert.match(reference, /^TBZ-DEMO-[A-F0-9]{20}$/);
    const verify = rehearsal.getByRole('button', { name: 'Verify test ticket' });
    await verify.click();
    await rehearsal.getByText(/Confirmed rehearsal ticket .*SHOW-EXAMPLE.*seat 01.*seat W2.*No admission value/).waitFor();
    if (hostedMode) {
      await rehearsal.getByText(/Razorpay test capture verified/).waitFor();
      assert.equal(reference, recoveredReference);
      assert.equal(await retryCapture(), reference);
      for (const [status, message] of [
        ['partial_refund', /partial test refund.*verification failed/],
        ['refunded', /full test refund.*verification failed/],
        ['unavailable', /Razorpay test payment could not be verified/],
      ]) {
        await setStatus(status);
        await verify.click();
        await rehearsal.getByText(message).waitFor();
      }
      const inventory = await admin.request.get(endpoint, {
        headers: { 'X-WP-Nonce': await rehearsal.getAttribute('data-nonce') },
      });
      assert.equal(inventory.status(), 200);
      assert((await inventory.json()).unavailable.includes('000100010001'));
    }
    await ticket.fill('TBZ-DEMO-00000000000000000000');
    await verify.click();
    await rehearsal.getByText('No confirmed test ticket matches this rehearsal show.').waitFor();
    const verifyEndpoint = await rehearsal.getAttribute('data-verify-ticket');
    const verifyForbidden = await editor.request.post(verifyEndpoint, {
      headers: { 'X-WP-Nonce': await editor.evaluate(() => window.wpApiSettings?.nonce || '') },
      data: { reference },
    });
    assert([401, 403].includes(verifyForbidden.status()));

    if (process.env.TBZ_TEST_CUSTOMER === '1') {
      await checkCustomerCheckout(browser, admin, { later, endpoint, verifyEndpoint, setStatus });
      await admin.goto(rehearsalUrl);
    }

    if (process.env.TBZ_TEST_BOX_OFFICE === '1') {
      await checkBoxOffice(browser, admin, editor, { later, rehearsalUrl, reference, endpoint, setStatus });
    }

    const newer = await submit(admin, valid.replace('W1,wheelchair', 'W3,wheelchair'), '2027-01-02', 'operator');
    assert.notEqual(newer, later);
    await admin.getByLabel('Review notes').fill('Isolated QA fixture. Capacity includes one wheelchair space.');
    await approve(admin);
    await admin.getByText('Approved layout version saved.').waitFor();
    await admin.goto(index + '&layout=' + later);
    await admin.getByText('QA feature · 2027-01-02 14:45 IST · ₹180.50 · SHOW-EXAMPLE').waitFor();
    await createShow(admin, '2027-01-03', 'SECOND-SHOW');
    await admin.getByText('Use the approved layout that is effective on this show date.').waitFor();

    await admin.goto(index + '&layout=' + first);
    assert.equal((await admin.locator('.tbz-chart-wheelchair').innerText()).trim(), 'W1');
    await admin.goto(rehearsalUrl);
    assert.equal(await admin.locator('[data-tbz-pilot]').getByRole('button', { name: 'Stalls row A seat W2' }).count(), 1);
    console.log(hostedMode
      ? 'Passed hosted Razorpay fixture checkout, cross-session recovery, retries, partial and full refunds, provider outage, and rehearsal ticket verification.'
      : 'Passed chart and measurements approval, show pinning, administrator-only access, hold contention and reload, simulated payment outcomes, and rehearsal ticket verification.');
  } finally {
    await browser.close();
  }
}

test().catch(error => { console.error(error); process.exitCode = 1; });
