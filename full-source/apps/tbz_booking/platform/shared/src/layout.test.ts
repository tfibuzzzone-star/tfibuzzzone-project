import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capacity, illustrativeLayout, rowLabel, seats, validateLayout } from './layout.ts';

test('row labels skip I and O and continue past Z', () => {
  assert.equal(rowLabel(0), 'A');
  assert.equal(rowLabel(7), 'H');
  assert.equal(rowLabel(8), 'J');
  assert.equal(rowLabel(23), 'Z');
  assert.equal(rowLabel(24), 'AA');
});

for (const reported of [40, 120, 300, 464, 900, 1400]) {
  test(`illustrative layout for ${reported} reported seats is valid and matches capacity`, () => {
    const layout = illustrativeLayout(`test-${reported}`, reported);
    assert.deepEqual(validateLayout(layout), []);
    assert.equal(capacity(layout), reported);
    assert.equal(layout.illustrative, true);
    const keys = seats(layout).map((s) => s.key);
    assert.equal(new Set(keys).size, keys.length);
    // Seats in every row sit left to right and never overlap.
    for (const row of layout.rows) {
      const xs = row.positions.flatMap((p) => (p.kind === 'seat' ? [p.x] : []));
      for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 0.55, `row ${row.label} overlap`);
    }
  });
}

test('rows move away from the screen and rise', () => {
  const layout = illustrativeLayout('rise', 300);
  for (let i = 1; i < layout.rows.length; i++) {
    assert.ok(layout.rows[i].distance > layout.rows[i - 1].distance);
    assert.ok(layout.rows[i].eyeHeight > layout.rows[i - 1].eyeHeight);
  }
});

test('validation reports duplicate keys', () => {
  const layout = illustrativeLayout('dup', 60);
  const first = layout.rows[0].positions.find((p) => p.kind === 'seat');
  layout.rows[1].positions.push({ ...first! });
  assert.ok(validateLayout(layout).some((e) => e.includes('used twice')));
});
