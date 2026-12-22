import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { seatViewPair } from '../src/seat-view.ts';

test('seat view compares distinct seats from the current selection', () => {
  assert.deepEqual(seatViewPair(['A4', 'C5', 'E8'], 'C5', 'E8'), {
    primary: 'C5', secondary: 'E8', alternatives: ['A4', 'E8'],
  });
  assert.deepEqual(seatViewPair(['A4', 'E8'], 'E8', 'E8'), {
    primary: 'E8', secondary: 'A4', alternatives: ['A4'],
  });
});

test('seat view discards stale choices after availability or show changes', () => {
  assert.deepEqual(seatViewPair(['C1', 'C3'], 'E8', 'B1'), {
    primary: 'C1', secondary: 'C3', alternatives: ['C3'],
  });
  assert.deepEqual(seatViewPair(['C1'], 'E8', 'B1'), {
    primary: 'C1', secondary: undefined, alternatives: [],
  });
  assert.deepEqual(seatViewPair([], 'E8', 'B1'), {
    primary: undefined, secondary: undefined, alternatives: [],
  });
});
