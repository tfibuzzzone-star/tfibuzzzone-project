import { test } from 'node:test';
import assert from 'node:assert/strict';
import { illustrativeLayout, seats, viewAngle, type Position, type SeatPosition } from '@tbz/shared';
import {
  aisleCentres, eyePosition, findSeat, hallBox, horizontalFov, lookAngles, obstruction, referenceSeats, rowFloor,
  screenCentre, screenFillAngle, screenVerticalAngle, seatFacts, verticalFov, HORIZONTAL_FOV, MAX_VERTICAL_FOV, SEATED_EYE,
} from './geometry.ts';
import { trailerLight, TRAILER_LENGTH } from './trailer.ts';

const layout = illustrativeLayout('test-hall', 250);
const central = (ps: Position[]) => ps.filter((p): p is SeatPosition => p.kind === 'seat').reduce((a, b) => (Math.abs(b.x) < Math.abs(a.x) ? b : a));
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('eye position is the seat x, the row eye height and the row distance', () => {
  const row = layout.rows[4];
  const seat = row.positions.find((p): p is SeatPosition => p.kind === 'seat')!;
  assert.deepEqual(eyePosition(row, seat), { x: seat.x, y: row.eyeHeight, z: row.distance });
  const ref = findSeat(layout, seat.key)!;
  assert.equal(ref.rowIndex, 4);
  assert.equal(findSeat(layout, 'nope'), null);
});

test('stepped floor sits a seated eye height below the eye, never below the hall floor', () => {
  near(rowFloor(layout.rows[0]), Math.max(0, layout.rows[0].eyeHeight - SEATED_EYE));
  for (let i = 1; i < layout.rows.length; i++) assert.ok(rowFloor(layout.rows[i]) >= rowFloor(layout.rows[i - 1]));
});

test('screen fill angle from the 3D edge points matches shared viewAngle for every seat', () => {
  for (const row of layout.rows) {
    for (const p of row.positions) {
      if (p.kind !== 'seat') continue;
      near(screenFillAngle(layout, eyePosition(row, p)), viewAngle(layout, row.distance, p.x), 1e-9);
    }
  }
});

test('front rows see a bigger screen than back rows, and look up more', () => {
  const ref = referenceSeats(layout);
  const front = seatFacts(layout, ref.front!, () => false)!;
  const back = seatFacts(layout, ref.back!, () => false)!;
  assert.ok(front.fill > back.fill);
  assert.ok(front.vertical > back.vertical);
  assert.ok(front.lookUp > back.lookUp);
  assert.equal(front.row, layout.rows[0].label);
  assert.equal(back.row, layout.rows.at(-1)!.label);
});

test('look angles: straight ahead is 0, a seat on the right turns left (negative yaw)', () => {
  const c = screenCentre(layout);
  const a = lookAngles({ x: 0, y: c.y, z: 10 }, c);
  near(a.yaw, 0); near(a.pitch, 0);
  const b = lookAngles({ x: 3, y: c.y, z: 3 }, c);
  near(b.yaw, -45, 1e-9);
  const up = lookAngles({ x: 0, y: c.y - 5, z: 5 }, c);
  near(up.pitch, 45, 1e-9);
});

test('vertical angle equals the angle between picture top and bottom from the eye', () => {
  const eye = { x: 0, y: layout.screen.bottom, z: layout.screen.height }; // eye level with the bottom edge
  near(screenVerticalAngle(layout, eye), 45, 1e-9);
});

test('field of view: landscape shows the human-like horizontal FOV, portrait is clamped', () => {
  near(horizontalFov(verticalFov(16 / 9), 16 / 9), HORIZONTAL_FOV, 1e-9);
  near(horizontalFov(verticalFov(1.5), 1.5), HORIZONTAL_FOV, 1e-9);
  assert.equal(verticalFov(390 / 844), MAX_VERTICAL_FOV);
});

test('heads in front: a taken seat directly ahead is in view; an empty hall has none', () => {
  const rowIndex = 6;
  const row = layout.rows[rowIndex];
  const seat = central(row.positions);
  assert.deepEqual(obstruction(layout, rowIndex, seat, () => false), { headsInFront: false, count: 0, blocked: 0 });
  const ahead = layout.rows[rowIndex - 1].positions.filter((p): p is SeatPosition => p.kind === 'seat')
    .reduce((a, b) => (Math.abs(b.x - seat.x) < Math.abs(a.x - seat.x) ? b : a));
  const o = obstruction(layout, rowIndex, seat, (k) => k === ahead.key);
  assert.equal(o.headsInFront, true);
  assert.equal(o.count, 1);
  // Stadium rake (0.18 m per row) keeps the head below the picture in an illustrative hall.
  assert.equal(o.blocked, 0);
});

test('heads in front: a flat floor lets the head block part of the picture', () => {
  const flat = structuredClone(layout);
  for (const r of flat.rows) r.eyeHeight = 1.15;
  flat.screen.bottom = 0.9;
  const seat = central(flat.rows[3].positions);
  const ahead = flat.rows[2].positions.filter((p): p is SeatPosition => p.kind === 'seat')
    .reduce((a, b) => (Math.abs(b.x - seat.x) < Math.abs(a.x - seat.x) ? b : a));
  const o = obstruction(flat, 3, seat, (k) => k === ahead.key);
  assert.ok(o.blocked > 0.05, `blocked ${o.blocked}`);
});

test('the front row never has heads in front', () => {
  const seat = layout.rows[0].positions.find((p): p is SeatPosition => p.kind === 'seat')!;
  assert.equal(obstruction(layout, 0, seat, () => true).headsInFront, false);
});

test('aisles: one centre per gap between seat blocks, clear of every seat', () => {
  const aisles = aisleCentres(layout);
  assert.ok(aisles.length >= 1);
  for (const x of aisles) for (const s of seats(layout)) assert.ok(Math.abs(s.x - x) > 0.3, `aisle ${x} hits seat ${s.key}`);
});

test('hall box contains the screen, every seat and a ceiling above the last row', () => {
  const box = hallBox(layout);
  assert.ok(box.width >= layout.screen.width);
  for (const s of seats(layout)) assert.ok(Math.abs(s.x) < box.width / 2);
  const last = layout.rows.at(-1)!;
  assert.ok(box.depth > last.distance);
  assert.ok(box.height > last.eyeHeight + 1);
  assert.ok(box.height > layout.screen.bottom + layout.screen.height);
});

test('reference seats are the most central seats of the front, middle and back rows', () => {
  const ref = referenceSeats(layout);
  assert.ok(ref.front!.startsWith(layout.rows[0].label));
  assert.ok(ref.back!.startsWith(layout.rows.at(-1)!.label));
});

test('demo trailer light loops and stays in range', () => {
  for (let t = 0; t < TRAILER_LENGTH * 2; t += 0.37) {
    const l = trailerLight(t);
    assert.ok(l.brightness >= 0 && l.brightness <= 1);
    for (const c of l.color) assert.ok(c >= 0 && c <= 1);
  }
  assert.deepEqual(trailerLight(2.5), trailerLight(2.5 + TRAILER_LENGTH));
});
