import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOOKINGS_KEY, MAX_SAVED_BOOKINGS, parseBookings, serializeBookings, splitBookings, ticketQrPayload, upsertBooking, type SavedBooking } from './bookings.ts';

const base: SavedBooking = {
  reference: 'TBZ-0A1B2C3D4E', showId: 'show-1', title: 'Godavari Express', titleTe: 'గోదావరి ఎక్స్‌ప్రెస్',
  theatre: 'TBZ Cinemas Kadapa', screen: 'Screen 1', startsAt: '2026-12-07T13:30:00.000Z',
  seats: ['F7', 'F8', 'F9'], total: 750, createdAt: '2026-12-06T10:00:00.000Z',
};
const make = (over: Partial<SavedBooking>): SavedBooking => ({ ...base, ...over });

test('serialise then parse gives the same bookings (Telugu title included)', () => {
  const list = [base, make({ reference: 'TBZ-FFFFFFFFFF', titleTe: undefined })];
  delete (list[1] as Partial<SavedBooking>).titleTe;
  const raw = serializeBookings(list);
  assert.equal(JSON.parse(raw).v, 1);
  assert.deepEqual(parseBookings(raw), list);
  assert.equal(BOOKINGS_KEY, 'tbz.bookings.v1');
});

test('parse never throws: empty, corrupt or foreign data gives an empty list', () => {
  for (const raw of [null, undefined, '', '{', 'null', '42', '"x"', '{"v":2,"bookings":[]}', '{"bookings":"no"}']) {
    assert.deepEqual(parseBookings(raw as string | null | undefined), [], String(raw));
  }
});

test('parse skips invalid entries and duplicate references', () => {
  const raw = JSON.stringify({ v: 1, bookings: [
    base,
    make({ reference: '' }),
    make({ reference: 'TBZ-2', seats: [] }),
    make({ reference: 'TBZ-3', total: -1 }),
    make({ reference: 'TBZ-4', startsAt: 'not a date' }),
    { ...base, reference: 'TBZ-5', seats: [1, 2] },
    base,
    make({ reference: 'TBZ-6', extra: 'dropped' } as Partial<SavedBooking>),
  ] });
  const parsed = parseBookings(raw);
  assert.deepEqual(parsed.map((b) => b.reference), ['TBZ-0A1B2C3D4E', 'TBZ-6']);
  assert.equal('extra' in parsed[1], false);
});

test('upsert replaces the same reference, keeps newest first and caps the list', () => {
  let list: SavedBooking[] = [];
  list = upsertBooking(list, base);
  list = upsertBooking(list, make({ reference: 'TBZ-NEW', createdAt: '2026-12-06T11:00:00.000Z' }));
  list = upsertBooking(list, make({ total: 900 }));
  assert.deepEqual(list.map((b) => [b.reference, b.total]), [['TBZ-NEW', 750], ['TBZ-0A1B2C3D4E', 900]]);
  for (let i = 0; i < MAX_SAVED_BOOKINGS + 5; i++) list = upsertBooking(list, make({ reference: `TBZ-${i}`, createdAt: new Date(Date.UTC(2027, 0, 1, 0, i)).toISOString() }));
  assert.equal(list.length, MAX_SAVED_BOOKINGS);
  assert.equal(list[0].reference, `TBZ-${MAX_SAVED_BOOKINGS + 4}`);
});

test('split: upcoming soonest first, past most recent first; a running show is still upcoming', () => {
  const now = Date.parse('2026-12-07T12:00:00.000Z');
  const list = [
    make({ reference: 'later', startsAt: '2026-12-09T10:00:00.000Z' }),
    make({ reference: 'running', startsAt: '2026-12-07T10:30:00.000Z' }),
    make({ reference: 'old', startsAt: '2026-12-01T10:00:00.000Z' }),
    make({ reference: 'yesterday', startsAt: '2026-12-06T10:00:00.000Z' }),
    make({ reference: 'soon', startsAt: '2026-12-07T15:00:00.000Z' }),
  ];
  const { upcoming, past } = splitBookings(list, now);
  assert.deepEqual(upcoming.map((b) => b.reference), ['running', 'soon', 'later']);
  assert.deepEqual(past.map((b) => b.reference), ['yesterday', 'old']);
});

test('QR payload is TBZ:<reference>', () => {
  assert.equal(ticketQrPayload('TBZ-0A1B2C3D4E'), 'TBZ:TBZ-0A1B2C3D4E');
});
