(() => {
  'use strict';

  const app = document.querySelector('[data-tbz-pilot]');
  if (!app) return;
  const url = app.dataset.availability;
  const storageKey = 'tbz-pilot:' + new URL(url, location.href).pathname + new URL(url, location.href).search
    + (app.dataset.checkoutAccount ? ':' + app.dataset.checkoutAccount : '');
  const customer = Boolean(app.dataset.checkoutAccount);
  const buttons = new Map([...app.querySelectorAll('[data-seat]')].map((button) => [button.dataset.seat, button]));
  const query = (name) => app.querySelector('[data-' + name + ']');
  const status = query('feedback');
  const view = query('measured-view');
  const measurement = view ? JSON.parse(view.dataset.measurement) : null;
  let lastMeasuredSeat;

  const hostedGateway = app.dataset.paymentMode === 'razorpay_test';
  const gatewayStorageKey = storageKey + ':gateway';
  let gatewayHold = sessionStorage.getItem(gatewayStorageKey);
  if (gatewayHold && !/^[0-9a-f]{64}$/.test(gatewayHold)) gatewayHold = null;
  let token = sessionStorage.getItem(storageKey);
  let selected = new Set();
  let unavailable = new Set();
  let expires = 0;
  let ready = false;
  let busy = false;
  let timer;
  let note = '';
  let payment = null;
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
  if (token && !/^[0-9a-f]{64}$/.test(token)) token = null;

  function storeToken(value) {
    token = value;
    if (value) sessionStorage.setItem(storageKey, value);
    else sessionStorage.removeItem(storageKey);
  }

  function renderMeasuredView() {
    if (!view) return;
    const key = [...selected].pop();
    if (key === lastMeasuredSeat) return;
    lastMeasuredSeat = key;
    const canvas = query('screen-view');
    const description = query('view-description');
    const seat = measurement.seats[key];
    canvas.hidden = true;
    if (!seat) {
      description.textContent = key
        ? 'The operator did not supply measurements for this seat.'
        : 'Select an allocated seat to check its measured screen view.';
      return;
    }
    const { width_m: width, height_m: height, bottom_m: bottom } = measurement.screen;
    const radiansToDegrees = 180 / Math.PI;
    const leftAngle = Math.atan2(-width / 2 - seat.x_m, seat.distance_m);
    const rightAngle = Math.atan2(width / 2 - seat.x_m, seat.distance_m);
    const horizontalAngle = Math.round((rightAngle - leftAngle) * radiansToDegrees);
    const offset = Math.round(Math.atan2(seat.x_m, seat.distance_m) * radiansToDegrees);
    const label = buttons.get(key).getAttribute('aria-label');
    description.textContent = `${label} · ${seat.distance_m.toFixed(1)} m from screen · ${horizontalAngle}° horizontal screen view · ${offset === 0 ? 'facing the centre' : Math.abs(offset) + '° off centre'}.`;

    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.hidden = false;
    const focal = canvas.width / 2;
    const left = canvas.width / 2 + focal * (-width / 2 - seat.x_m) / seat.distance_m;
    const right = canvas.width / 2 + focal * (width / 2 - seat.x_m) / seat.distance_m;
    const top = canvas.height / 2 - focal * (bottom + height - seat.eye_height_m) / seat.distance_m;
    const lower = canvas.height / 2 - focal * (bottom - seat.eye_height_m) / seat.distance_m;
    context.fillStyle = '#151c28';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#64738a';
    context.beginPath();
    context.moveTo(0, canvas.height / 2);
    context.lineTo(canvas.width, canvas.height / 2);
    context.stroke();
    context.fillStyle = '#cee8fa';
    context.fillRect(left, top, right - left, lower - top);
  }

  function render() {
    const receiptVisible = customer && !query('booking-receipt').hidden;
    for (const [seat, button] of buttons) {
      button.disabled = !ready || busy || receiptVisible || Boolean(expires) || unavailable.has(seat);
      button.setAttribute('aria-pressed', String(selected.has(seat)));
    }
    query('selection').textContent = selected.size
      ? Array.from(selected, (key) => buttons.get(key)?.getAttribute('aria-label') || key).join(' · ')
      : 'Choose up to four allocated seats.';
    query('refresh').disabled = busy;
    query('hold').hidden = Boolean(expires) || receiptVisible;
    query('hold').disabled = busy || !ready || !selected.size || Boolean(token) || Boolean(hostedGateway && gatewayHold);
    for (const action of ['confirm', 'release']) {
      query(action).hidden = !expires || (hostedGateway && action === 'confirm');
      query(action).disabled = busy || !ready;
    }
    query('payment-controls').hidden = !expires || hostedGateway;
    if (hostedGateway) {
      query('start-gateway').disabled = busy || !ready || !expires || Boolean(gatewayHold && gatewayHold !== token);
      query('check-gateway').disabled = busy || !gatewayHold || Boolean(token && gatewayHold !== token);
      query('gateway-amount').textContent = expires && payment ? 'Test amount · ' + money.format(payment.amountMinor / 100) : '';
      if (!expires) query('hosted-payment').hidden = true;
    }
    query('payment-outcome').disabled = busy || !ready;
    query('test-amount').textContent = payment ? 'Test amount · ' + money.format(payment.amountMinor / 100) : '';
    if (customer) query('new-booking').disabled = busy;
    status.textContent = note;
    renderMeasuredView();
  }

  function tick() {
    const seconds = Math.ceil((expires - Date.now()) / 1000);
    if (seconds <= 0) {
      clearInterval(timer);
      expires = 0;
      note = 'The test hold has expired.';
      if (!busy) void run();
      return;
    }
    const countdown = 'Test hold expires in ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + '.';
    status.textContent = note ? note + ' ' + countdown : countdown;
  }

  function accept(data) {
    clearInterval(timer);
    expires = 0;
    unavailable = new Set(data.unavailable);
    const attempt = data.attempt;
    payment = data.payment ?? null;
    if (customer) query('booking-receipt').hidden = attempt?.state !== 'confirmed';
    switch (attempt?.state) {
      case 'held':
        selected = new Set(attempt.seats);
        expires = Date.now() + Math.max(0, attempt.expiresAt - data.serverNow) * 1000;
        timer = setInterval(tick, 1000);
        if (payment?.status === 'declined') return 'Simulated payment declined. You can retry while the test hold is active.';
        if (payment?.status === 'pending') return 'Simulated payment pending. No test ticket was issued.';
        return 'Test hold active.';
      case 'confirmed':
        selected.clear();
        if (customer) {
          query('receipt-reference').textContent = attempt.reference;
          query('receipt-seats').textContent = attempt.seats.map((seat) => buttons.get(seat)?.getAttribute('aria-label') || seat).join(' · ');
          query('booking-receipt').hidden = false;
        } else {
          storeToken(null);
          query('ticket-reference').value = attempt.reference;
          query('ticket-status').textContent = '';
        }
        return 'Test booking confirmed · ' + attempt.reference;
      case 'released':
      case 'expired':
        selected.clear();
        storeToken(null);
        return attempt.state === 'released' ? 'Test hold released.' : 'The test hold has expired.';
      default:
        selected = new Set([...selected].filter((seat) => !unavailable.has(seat)));
        storeToken(null);
        return '';
    }
  }

  async function send(action) {
    const headers = { 'X-WP-Nonce': app.dataset.nonce };
    if (token) headers['X-TBZ-Hold'] = token;
    const options = { headers, credentials: 'same-origin', cache: 'no-store' };
    if (action) {
      headers['Content-Type'] = 'application/json';
      options.method = 'POST';
      const data = { action, seats: [...selected] };
      if (action === 'confirm') data.payment_outcome = query('payment-outcome').value;
      options.body = JSON.stringify(data);
    }
    const response = await fetch(url, options);
    const body = await response.json();
    if (!response.ok) throw new Error(body.message || 'The inventory request failed.');
    return body;
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    render();
    try {
      note = accept(await send(action));
      ready = true;
    } catch (error) {
      ready = false;
      note = 'Could not check test inventory. Refresh to recover your selection.';
      if (action) {
        try {
          note = accept(await send()) || error.message;
          ready = true;
        } catch {
          // Keep the attempt key for recovery after a failed network request.
        }
      }
    } finally {
      busy = false;
      render();
      if (expires) tick();
    }
  }

  for (const [seat, button] of buttons) {
    button.addEventListener('click', () => {
      if (!selected.delete(seat)) {
        if (selected.size === 4) {
          note = 'Choose up to four seats.';
          render();
          return;
        }
        selected.add(seat);
      }
      note = '';
      render();
    });
  }
  query('refresh').addEventListener('click', () => void run());
  query('hold').addEventListener('click', () => {
    storeToken([...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, '0')).join(''));
    void run('hold');
  });
  query('confirm').addEventListener('click', () => void run('confirm'));
  query('release').addEventListener('click', () => void run('release'));
  if (hostedGateway) {
    const gatewayFeedback = query('gateway-feedback');
    const hostedLink = query('hosted-payment');
    if (gatewayHold) gatewayFeedback.textContent = 'A previous test payment link is available to verify.';

    async function runGateway(action) {
      if (busy) return;
      const prepare = action === 'start_gateway';
      const hold = prepare ? token : gatewayHold;
      if (!hold) return;
      if (prepare) {
        gatewayHold = hold;
        sessionStorage.setItem(gatewayStorageKey, hold);
      }
      busy = true;
      render();
      gatewayFeedback.textContent = prepare ? 'Preparing a Razorpay test link…' : 'Checking Razorpay Test Mode…';
      try {
        const response = await fetch(url, {
          method: 'POST', credentials: 'same-origin', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': app.dataset.nonce, 'X-TBZ-Hold': hold },
          body: JSON.stringify({ action }),
        });
        const result = await response.json();
        if (!response.ok) {
          if (result.code === 'tbz_gateway_late' || (!prepare && result.code === 'tbz_gateway_missing' && !expires)) {
            gatewayHold = null;
            sessionStorage.removeItem(gatewayStorageKey);
          }
          throw new Error(result.message || 'Razorpay Test Mode is temporarily unavailable.');
        }
        hostedLink.hidden = !result.payment.url;
        if (result.payment.url) hostedLink.href = result.payment.url;
        if (result.payment.status === 'approved') {
          note = accept(result);
          gatewayFeedback.textContent = result.payment.id
            ? 'Test capture verified · ' + result.payment.id
            : 'Test capture verified.';
        } else if (result.payment.url) {
          gatewayFeedback.textContent = 'Open the hosted link, then verify the payment here.';
        } else {
          gatewayFeedback.textContent = 'Razorpay test status · ' + result.payment.status + '. No new ticket was issued.';
        }
        if (['approved', 'expired', 'cancelled'].includes(result.payment.status)) {
          gatewayHold = null;
          sessionStorage.removeItem(gatewayStorageKey);
        }
      } catch (error) {
        gatewayFeedback.textContent = error.message;
      } finally {
        busy = false;
        render();
      }
    }

    query('start-gateway').addEventListener('click', () => void runGateway('start_gateway'));
    query('check-gateway').addEventListener('click', () => void runGateway('check_gateway'));
  }
  query('new-booking')?.addEventListener('click', () => {
    if (busy) return;
    storeToken(null);
    selected.clear();
    query('booking-receipt').hidden = true;
    void run();
  });
  query('ticket-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const reference = query('ticket-reference');
    const output = query('ticket-status');
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    reference.disabled = true;
    output.textContent = 'Checking test ticket…';
    try {
      const response = await fetch(app.dataset.verifyTicket, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': app.dataset.nonce },
        body: JSON.stringify({ reference: reference.value.trim().toUpperCase() }),
      });
      const ticket = await response.json();
      if (!response.ok) throw new Error(ticket.message || 'The test ticket could not be verified.');
      output.textContent = 'Confirmed rehearsal ticket · Show ' + ticket.operatorShow + ' · ' + ticket.seats.join(' · ') + '. No admission value.';
      output.textContent += ticket.paymentStatus === 'captured'
        ? ' Razorpay test capture verified.'
        : ' No Razorpay test payment is linked to this reference.';
    } catch (error) {
      output.textContent = error.message;
    } finally {
      submit.disabled = false;
      reference.disabled = false;
    }
  });
  void run();
})();
