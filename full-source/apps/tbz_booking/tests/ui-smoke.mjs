// Exercise the shipped UI's event handlers without external dependencies.
// The DOM and API are controlled fixtures. This test does not measure rendering.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

class Element {
  children = [];
  attrs = {};
  listeners = {};
  textContent = '';
  disabled = false;
  classList = { add: () => {} };
  constructor(tag) { this.tag = tag; }
  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(name, value) { this.attrs[name] = value; }
  addEventListener(event, callback) { this.listeners[event] = callback; }
  focus() {}
  *walk() {
    yield this;
    for (const child of this.children) yield* child.walk();
  }
}

const script = readFileSync(new URL('../tbz-booking/assets/app.js', import.meta.url), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
for (const api of ['https://example.test/wp-json/tbz/v1/', 'https://example.test/?rest_route=/tbz/v1/']) {
  const root = new Element('div');
  const document = { getElementById: () => root, createElement: tag => new Element(tag) };
  const show = { id: 'test-1', title: 'Demo Film', theatre: 'Demo Theatre', city: 'Kadapa',
    state: 'Andhra Pradesh', screen: 'Screen One', time: '2026-12-05T13:30:00Z', price: 150, currency: 'INR' };
  let conflict = true;
  let token;
  const fetch = async (url, options) => {
    const route = (url.searchParams.get('rest_route') || url.pathname).split('/tbz/v1/')[1];
    const body = options.body && JSON.parse(options.body);
    let status = 200;
    let data;
    switch (route) {
      case 'shows': data = { shows: [show] }; break;
      case 'shows/test-1/seats':
        data = { seats: [{ id: 'A1', row: 'A', number: 1, status: 'available' },
          { id: 'A2', row: 'A', number: 2, status: 'booked' }], aisleAfter: 4 };
        break;
      case 'holds':
        assert.equal(options.method, 'POST');
        assert.deepEqual(body, { showId: show.id, seats: ['A1'] });
        if (conflict) {
          status = 409;
          data = { message: 'Seat availability changed.' };
          conflict = false;
        } else {
          token = 'demo-private-hold-token';
          data = { token, expiresAt: new Date(Date.now() + 60000).toISOString() };
        }
        break;
      case 'confirm':
        assert.deepEqual(body, { token });
        data = { reference: 'DEMO-0001', seats: ['A1'], showId: show.id };
        break;
      default: throw Error('Unexpected route ' + route);
    }
    return { ok: status === 200, status, json: async () => data };
  };
  const window = { location: { href: 'https://example.test/booking/' }, TBZBooking: { api } };
  runInNewContext(script, { document, window, fetch, URL, Intl, Date, setInterval, clearInterval });
  const get = predicate => {
    const match = [...root.walk()].find(predicate);
    assert.ok(match, 'Missing UI element');
    return match;
  };
  const byText = text => get(el => el.textContent === text);
  const seat = label => get(el => el.attrs['aria-label'] === label);
  const click = async element => {
    assert.equal(element.disabled, false, 'Button unexpectedly disabled');
    await element.listeners.click();
    await settle();
  };
  await settle();
  await click(byText('Choose seats'));
  assert.equal(byText('Hold selected seats').disabled, true);
  assert.equal(seat('A2, booked').disabled, true);
  await click(seat('A1, available'));
  assert.equal(seat('A1, available').attrs['aria-pressed'], 'true');
  await click(byText('Hold selected seats'));
  get(el => el.textContent.includes('Seat availability changed.'));
  await click(seat('A1, available'));
  await click(byText('Hold selected seats'));
  byText('Review your demo booking');
  await click(byText('Confirm demo booking'));
  byText('Demo booking confirmed');
  byText('DEMO-0001');
  byText('Seats A1');
  await click(byText('Browse shows'));
  byText('Choose a show');
  console.log('PASS customer journey and conflict recovery:', api);
}
