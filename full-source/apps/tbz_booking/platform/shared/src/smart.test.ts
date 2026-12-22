import { test } from 'node:test';
import assert from 'node:assert/strict';
import { illustrativeLayout, seats } from './layout.ts';
import { bestSeats, viewAngle } from './smart.ts';

const layout = illustrativeLayout('t', 250);

test('best seats are adjacent, free and in one row', () => {
  const [pick] = bestSeats(layout, () => true, 4);
  assert.equal(pick.keys.length, 4);
  assert.ok(pick.keys.every((k) => k.startsWith(pick.row)));
  const nums = pick.keys.map((k) => Number(k.slice(pick.row.length)));
  nums.forEach((n, i) => i && assert.equal(n, nums[i - 1] + 1));
});

test('best seats avoid taken seats', () => {
  const [first] = bestSeats(layout, () => true, 2);
  const taken = new Set(first.keys);
  const [next] = bestSeats(layout, (k) => !taken.has(k), 2);
  assert.ok(next.keys.every((k) => !taken.has(k)));
});

test('front rows give a wider view than back rows', () => {
  const front = layout.rows[0].distance;
  const back = layout.rows[layout.rows.length - 1].distance;
  assert.ok(viewAngle(layout, front, 0) > viewAngle(layout, back, 0));
});

test('a full hall returns no suggestion', () => {
  assert.deepEqual(bestSeats(layout, () => false, 2), []);
  assert.ok(seats(layout).length > 0);
});
