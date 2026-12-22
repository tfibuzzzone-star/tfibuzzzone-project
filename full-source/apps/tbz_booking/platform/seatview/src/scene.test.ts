import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { illustrativeLayout, seats } from '@tbz/shared';
import { buildAuditorium } from './scene.ts';
import { drawTrailerFrame } from './trailer.ts';
import { screenCentre } from './geometry.ts';

const layout = illustrativeLayout('scene-hall', 300);

test('scene: screen has the layout size and bottom height', () => {
  const hall = buildAuditorium({ layout, taken: new Set() });
  const g = hall.screen.geometry as THREE.PlaneGeometry;
  assert.equal(g.parameters.width, layout.screen.width);
  assert.equal(g.parameters.height, layout.screen.height);
  assert.equal(hall.screen.position.y, screenCentre(layout).y);
  const bb = new THREE.Box3().setFromObject(hall.screen);
  assert.ok(Math.abs(bb.min.y - layout.screen.bottom) < 1e-6);
  hall.dispose();
});

test('scene: one seat instance per seat, one person per taken seat, not on my seats', () => {
  const all = seats(layout);
  const taken = new Set(all.slice(0, 40).map((s) => s.key));
  const mine = new Set([all[0].key, all[100].key]);
  const hall = buildAuditorium({ layout, taken, mine });
  assert.equal(hall.counts.seats, all.length);
  assert.equal(hall.counts.heads, 39);
  const instanced = hall.scene.children.filter((c): c is THREE.InstancedMesh => (c as THREE.InstancedMesh).isInstancedMesh);
  assert.ok(instanced.some((m) => m.count === all.length));
  assert.ok(instanced.some((m) => m.count === 39));
  // The camera's own seat never has a person in it.
  const heads = instanced.find((m) => m.count === 39 && (m.geometry as THREE.SphereGeometry).type === 'SphereGeometry')!;
  const m = new THREE.Matrix4();
  heads.getMatrixAt(4, m);
  assert.ok(m.determinant() !== 0);
  hall.hidePeopleAt([all[5].key]); // all[5] is person index 4 (all[0] is mine)
  heads.getMatrixAt(4, m);
  assert.equal(m.determinant(), 0);
  hall.hidePeopleAt([]);
  heads.getMatrixAt(4, m);
  assert.ok(m.determinant() !== 0);
  hall.dispose();
});

test('scene: whole hall stays under 40 draw objects whatever the capacity (instancing)', () => {
  for (const cap of [60, 300, 1200]) {
    const big = illustrativeLayout(`hall-${cap}`, cap);
    const taken = new Set(seats(big).filter((_, i) => i % 2 === 0).map((s) => s.key));
    const hall = buildAuditorium({ layout: big, taken });
    assert.ok(hall.counts.drawables < 40, `${cap}: ${hall.counts.drawables}`);
    hall.dispose();
  }
});

test('scene: picture light follows the trailer colour', () => {
  const hall = buildAuditorium({ layout, taken: new Set() });
  hall.setPictureLight(1, 0.5, 0, 1);
  assert.equal(hall.glow.color.r, 1);
  assert.ok(hall.glow.intensity > 0);
  const dim = hall.glow.intensity;
  hall.setPictureLight(1, 0.5, 0, 0);
  assert.ok(hall.glow.intensity < dim);
  hall.dispose();
});

test('trailer: every scene draws without throwing and writes both titles', () => {
  const texts: string[] = [];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({ canvas: { width: 1024, height: 470 } } as Record<string, unknown>, {
    get(target, prop) {
      if (prop in target) return target[prop as string];
      if (prop === 'fillText') return (t: string) => texts.push(t);
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      return () => {};
    },
    set(target, prop, value) { target[prop as string] = value; return true; },
  });
  for (let t = 0; t < 16; t += 0.5) drawTrailerFrame(ctx as never, t, { en: 'Godavari Express', te: 'గోదావరి ఎక్స్‌ప్రెస్' });
  assert.ok(texts.includes('గోదావరి ఎక్స్‌ప్రెస్'));
  assert.ok(texts.includes('GODAVARI EXPRESS'));
  assert.ok(texts.some((t) => t.includes('TBZ')));
});

test('trailer: phones draw without canvas blur (glow off), desktop keeps it (M-6)', () => {
  const blurs = (glow: boolean) => {
    const seen: number[] = [];
    const gradient = { addColorStop() {} };
    const ctx = new Proxy({ canvas: { width: 512, height: 235 } } as Record<string, unknown>, {
      get(target, prop) {
        if (prop in target) return target[prop as string];
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
        return () => {};
      },
      set(target, prop, value) { if (prop === 'shadowBlur' && value > 0) seen.push(value); target[prop as string] = value; return true; },
    });
    for (let t = 0; t < 16; t += 0.5) drawTrailerFrame(ctx as never, t, { en: 'Godavari Express' }, { glow });
    return seen;
  };
  assert.equal(blurs(false).length, 0);
  assert.ok(blurs(true).length > 0);
});
