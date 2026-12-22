import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { bookingReducer as reduce, getShow, initialBooking, shows, unavailable } from '../src/booking.ts';
import { findTheatres, states } from '../src/directory.ts';

test('theatre search uses source identifiers and separates the two states', () => {
  assert.equal(findTheatres('', null).length, 1492);
  for (const state of states) {
    const matches = findTheatres('', state);
    assert(matches.length && matches.every((theatre) => theatre.state === state));
  }
  assert(findTheatres('ravi theatre kadapa', 'Andhra Pradesh').some((theatre) => theatre.id === 'cbc-TH20140009790'));
});

test('booked demo seats stay unavailable only for their show and reset restores them', () => {
  let booking = reduce(initialBooking, { type: 'seat', id: 'C1' });
  booking = reduce(booking, { type: 'hold', now: 1000 });
  assert.equal(reduce(booking, { type: 'show', id: shows[1].id }), booking);
  booking = reduce(booking, { type: 'confirm', now: 2000 });
  assert.match(booking.notice, /TBZ-APP-DEMO-0001/);
  assert(unavailable('C1', getShow(shows[0].id), booking));
  assert(!unavailable('C1', getShow(shows[1].id), booking));
  assert(!unavailable('C1', getShow(shows[0].id), reduce(booking, { type: 'reset' })));
});

test('a late confirmation releases the hold and issues no ticket', () => {
  let booking = reduce(initialBooking, { type: 'seat', id: 'C1' });
  booking = reduce(booking, { type: 'hold', now: 1000 });
  booking = reduce(booking, { type: 'confirm', now: booking.expiresAt! });
  assert.match(booking.notice, /expired/);
  assert.equal(booking.nextTicket, 1);
  assert(!unavailable('C1', getShow(shows[0].id), booking));
});

test('the same test seat can be confirmed and reset twenty times without reusing a ticket number', () => {
  const show = getShow(shows[0].id);
  let booking = initialBooking;
  for (let attempt = 1; attempt <= 20; attempt++) {
    assert(!unavailable('C1', show, booking));
    booking = reduce(booking, { type: 'seat', id: 'C1' });
    booking = reduce(booking, { type: 'hold', now: 1000 });
    booking = reduce(booking, { type: 'confirm', now: 2000 });
    assert.match(booking.notice, new RegExp(`TBZ-APP-DEMO-${String(attempt).padStart(4, '0')}$`));
    assert(unavailable('C1', show, booking));
    booking = reduce(booking, { type: 'reset' });
    assert(unavailable('A2', show, booking));
  }
  assert(!unavailable('C1', show, booking));
});

test('a seat selection cannot exceed four or include a blocked or unknown seat', () => {
  let booking = reduce(initialBooking, { type: 'seat', id: 'A2' });
  booking = reduce(booking, { type: 'seat', id: 'Z99' });
  assert.deepEqual(booking.selected, []);
  for (const seat of ['B5', 'B6', 'B7', 'B8', 'C1']) booking = reduce(booking, { type: 'seat', id: seat });
  assert.equal(booking.selected.length, 4);
});
