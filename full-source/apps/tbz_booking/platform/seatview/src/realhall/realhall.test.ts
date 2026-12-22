// Unit tests for the Real Hall view maths (platform/docs/REAL-HALL-VIEW.md sections 1–5 and 7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync, gzipSync } from 'node:zlib';
import { illustrativeLayout, seats } from '@tbz/shared';
import { decodeSplat, decodeSpz, encodeSplat, encodeSpz, prepareSplats, sortByDistance, type SplatData } from './formats.ts';
import { composeYRotation, inScreenMask, invertSimilarity, matrixRotation, multiply, parseManifest, pickStill, resolveUrl, screenQuad, transformPoint, IDENTITY, ManifestError } from './manifest.ts';
import { neutralSeatLook, clampLean, clampLook, comfort, obstructionPercent, seatedEye, seatedEyeFor, forwardVector, upVector, MAX_LEAN } from './ergonomics.ts';
import { combineLook, deviceQuaternion, GyroLook, quatFromYawPitch, slerp, smoothingFactor, yawPitchOf } from './gyro.ts';
import { detectTier, gridColours, lightPositions, receivedLight, rowBarriers, transmittance, TIERS } from './lighting.ts';
import { hallImpulse, pannerPositions, reverbSeconds } from './audio.ts';
import { syntheticHall, syntheticManifest, SYNTHETIC_TRANSFORM } from './synthetic.ts';
import { rowFloor } from '../geometry.ts';

const layout = illustrativeLayout('demo-tbz-imax-hyderabad-s1-v1', 486);
const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b} (±${eps})`);

function sample(n = 5): SplatData {
  const d: SplatData = { count: n, positions: new Float32Array(n * 3), scales: new Float32Array(n * 3), rotations: new Float32Array(n * 4), colors: new Uint8Array(n * 4) };
  for (let i = 0; i < n; i++) {
    d.positions.set([i * 0.37 - 1, 1.5 - i * 0.11, 3 + i * 0.5], i * 3);
    d.scales.set([0.05 + i * 0.01, 0.02, 0.003 + i * 0.001], i * 3);
    const a = i * 0.4;
    const q = [Math.sin(a / 2) * 0.6, Math.sin(a / 2) * 0.8, 0, Math.cos(a / 2)];
    d.rotations.set(q, i * 4);
    d.colors.set([40 + i * 30, 200 - i * 20, 90, 120 + i * 20], i * 4);
  }
  return d;
}

test('SPZ v3 and v2 round-trip positions, colours, scales and rotations within quantisation', () => {
  const d = sample();
  for (const version of [2, 3] as const) {
    const file = gzipSync(encodeSpz(d, { version }));
    const back = decodeSpz(new Uint8Array(gunzipSync(file)));
    assert.equal(back.count, d.count);
    for (let i = 0; i < d.count * 3; i++) close(back.positions[i], d.positions[i], 1 / 4096);
    for (let i = 0; i < d.count * 3; i++) close(Math.log(back.scales[i]), Math.log(d.scales[i]), 1 / 32 + 1e-6);
    for (let i = 0; i < d.count; i++) {
      close(back.colors[i * 4 + 3], d.colors[i * 4 + 3], 0);
      for (let c = 0; c < 3; c++) close(back.colors[i * 4 + c], d.colors[i * 4 + c], 2);
      const q = d.rotations.subarray(i * 4, i * 4 + 4);
      const r = back.rotations.subarray(i * 4, i * 4 + 4);
      const dot = Math.abs(q[0] * r[0] + q[1] * r[1] + q[2] * r[2] + q[3] * r[3]);
      assert.ok(dot > 0.999, `rotation ${i} v${version}: |q·r| = ${dot}`);
    }
  }
});

test('SPZ rejects other files; .splat round-trips', () => {
  assert.throws(() => decodeSpz(new Uint8Array(32)), /Not an SPZ/);
  const d = sample(3);
  const back = decodeSplat(encodeSplat(d));
  assert.equal(back.count, 3);
  for (let i = 0; i < 9; i++) close(back.positions[i], d.positions[i], 1e-6);
  for (let i = 0; i < 3; i++) {
    const q = d.rotations.subarray(i * 4, i * 4 + 4);
    const r = back.rotations.subarray(i * 4, i * 4 + 4);
    assert.ok(Math.abs(q[0] * r[0] + q[1] * r[1] + q[2] * r[2] + q[3] * r[3]) > 0.995);
  }
  assert.throws(() => decodeSplat(new Uint8Array(33)), /multiple of 32/);
});

test('manifest: validation, URL resolution, transform maths', () => {
  const m = syntheticManifest(layout, 'demo-tbz-imax-hyderabad-s1', { coarse: { bytes: 1, count: 1 }, full: { bytes: 1, count: 1 }, stills: [{ row: 'A', url: 'still-A.webp' }] });
  const parsed = parseManifest(JSON.parse(JSON.stringify(m)));
  assert.equal(parsed.screenId, 'demo-tbz-imax-hyderabad-s1');
  assert.equal(parsed.capture.synthetic, true);
  parsed.transform.forEach((v, i) => close(v, SYNTHETIC_TRANSFORM[i], 1e-6)); // row-major on disk, column-major inside
  assert.equal(parsed.rows!.A.back, Math.round((layout.rows[0].distance + 0.1) * 1000) / 1000);
  assert.ok(parsed.lights!.exits!.length >= 2 && parsed.lights!.steps!.length > 0);
  assert.throws(() => parseManifest({ ...m, transform: { fileToHall: { rowMajor: [1, 2] } } }), ManifestError);
  assert.throws(() => parseManifest({ ...m, files: { coarse: { name: 'x.ply', format: 'ply' } }, coarseUrl: null }), ManifestError);
  assert.throws(() => parseManifest({ ...m, seatedEyeHeight: 3 }), ManifestError);
  assert.throws(() => parseManifest({ ...m, schemaVersion: 2 }), ManifestError);
  assert.equal(resolveUrl('coarse.spz', '/tbz-app/halls/x/manifest.json'), '/tbz-app/halls/x/coarse.spz');
  assert.equal(resolveUrl('https://cdn.example/a.spz', '/halls/x/manifest.json'), 'https://cdn.example/a.spz');
  assert.equal(resolveUrl('coarse.spz', 'https://h.example/halls/x/manifest.json'), 'https://h.example/halls/x/coarse.spz');
  const t = composeYRotation(0.7, 1.3, [1, 2, 3]);
  const inv = invertSimilarity(t);
  const p: [number, number, number] = [0.4, -2, 5];
  const back = transformPoint(inv, transformPoint(t, p));
  p.forEach((v, i) => close(back[i], v, 1e-9));
  multiply(t, inv).forEach((v, i) => close(v, IDENTITY[i], 1e-9));
  const q = matrixRotation(composeYRotation(Math.PI / 2, 2, [0, 0, 0]));
  close(Math.abs(q[1]), Math.SQRT1_2, 1e-9);
});

test('alignment: the synthetic capture lands on the layout through the manifest transform; the screen is masked', () => {
  const d = syntheticHall(layout, { spacing: 0.5 });
  const m = parseManifest(syntheticManifest(layout, 's', { coarse: { bytes: 1, count: 1 }, full: { bytes: 1, count: 1 }, stills: [] }));
  const quad = screenQuad(m.screen.corners);
  const prepared = prepareSplats(d, { transform: SYNTHETIC_TRANSFORM, mask: { ...quad, margin: 0.12 } });
  assert.ok(prepared.masked > 50, `masked ${prepared.masked} screen splats`);
  assert.equal(prepared.count + prepared.masked, d.count);
  // Every remaining splat sits inside the hall box and none on the screen.
  const W = layout.hallWidth;
  for (let i = 0; i < prepared.count; i++) {
    const x = prepared.centers[i * 3], y = prepared.centers[i * 3 + 1], z = prepared.centers[i * 3 + 2];
    assert.ok(Math.abs(x) <= W / 2 + 1.5 && y >= -0.1 && z >= -0.1, `splat ${i} at ${x},${y},${z} is in the hall`);
    assert.ok(!inScreenMask(quad, [x, y, z], 0.1));
  }
  // Raw capture coordinates are NOT in hall space (the transform does real work).
  assert.ok(Math.abs(d.positions[2] - prepared.centers[2]) > 0.5 || Math.abs(d.positions[0] - prepared.centers[0]) > 0.5);
  // Normal of a floor splat points up after the transform.
  const words = prepared.packed;
  let floorChecked = false;
  for (let i = 0; i < prepared.count && !floorChecked; i++) {
    const y = prepared.centers[i * 3 + 1];
    const z = prepared.centers[i * 3 + 2];
    if (y < 0.02 && z < 1) {
      const n = words[i * 8 + 7];
      const s10 = (v: number) => ((v & 0x3ff) << 22 >> 22) / 511;
      const ny = s10(n >>> 10);
      assert.ok(Math.abs(ny) > 0.9, `floor normal y ${ny}`);
      floorChecked = true;
    }
  }
  assert.ok(floorChecked);
});

test('draw order is back to front by distance from the eye', () => {
  const centers = Float32Array.from([0, 0, 1, 0, 0, 10, 0, 0, 5, 3, 0, 0]);
  const order = Array.from(sortByDistance(centers, 4, [0, 0, 0]));
  assert.deepEqual(order, [1, 2, 3, 0]);
});

test('seated eye = row floor + 1.12 m standard / 1.18 m recliner; depth: layout distance (eye) or manifest seat back − 0.10 m', () => {
  const manifest = parseManifest(syntheticManifest(layout, 's', { coarse: { bytes: 1, count: 1 }, full: { bytes: 1, count: 1 }, stills: [] }));
  for (const row of layout.rows) for (const p of row.positions) {
    if (p.kind !== 'seat') continue;
    const eye = seatedEye(row, p);
    close(eye.y, rowFloor(row) + (p.tier === 'recliner' ? 1.18 : 1.12), 0.01);
    close(eye.x, p.x, 1e-9);
    close(eye.z, row.distance, 1e-9); // layout.ts: distance is screen → eye
    const m = seatedEye(row, p, manifest);
    close(m.y, manifest.rows![row.label].floor! + (p.tier === 'recliner' ? 1.18 : 1.12), 0.01);
    close(m.z, manifest.rows![row.label].back! - 0.1, 1e-9); // manifest: distance is screen → seat back
  }
  // A measured floor and seat-back distance in the manifest win over the layout.
  const row = layout.rows[3];
  const seat = row.positions.find((p) => p.kind === 'seat')! as { key: string };
  const e = seatedEyeFor(layout, seat.key, { rows: { [row.label]: { floor: 0.5, back: 12, seats: { [seat.key]: 0.25 } } } })!;
  assert.deepEqual([e.x, e.y, e.z], [0.25, 0.5 + 1.12, 12 - 0.1]);
  assert.deepEqual(clampLean({ x: 0.4, y: -0.3, z: 0.05 }), { x: MAX_LEAN, y: -MAX_LEAN, z: 0.05 });
  assert.deepEqual(clampLook(130, 80), { yaw: 100, pitch: 50 });
  assert.deepEqual(clampLook(-130, -80), { yaw: -100, pitch: -35 });
  const f = forwardVector(0, 0);
  close(f.z, -1); close(upVector(30, 20).x * f.x + upVector(30, 20).y * f.y, upVector(30, 20).y * 0 + upVector(30, 20).y, 1);
  const f2 = forwardVector(30, 20), u2 = upVector(30, 20);
  close(f2.x * u2.x + f2.y * u2.y + f2.z * u2.z, 0, 1e-9);
});

test('comfort: front rows look up more than back rows; turn angle for side seats; heads in front obstruct', () => {
  const front = layout.rows[0];
  const back = layout.rows[layout.rows.length - 1];
  const centre = (row: typeof front) => (row.positions.filter((p) => p.kind === 'seat') as { key: string; x: number }[]).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0].key;
  const side = (row: typeof front) => (row.positions.filter((p) => p.kind === 'seat') as { key: string; x: number }[]).sort((a, b) => a.x - b.x)[0].key;
  const none = () => false;
  const cf = comfort(layout, centre(front), none)!;
  const cb = comfort(layout, centre(back), none)!;
  assert.ok(cf.lookUp > cb.lookUp, `front ${cf.lookUp} > back ${cb.lookUp}`);
  assert.ok(cf.fill > cb.fill);
  assert.ok(cf.turn < 3);
  const cs = comfort(layout, side(front), none)!;
  assert.ok(cs.turn > 10 && cs.turnSide === 'right', `side seat turns ${cs.turn} ${cs.turnSide}`);
  assert.ok(cs.notes.some((n) => n.key === 'noteTurn'));
  assert.ok(cf.notes.some((n) => n.key.startsWith('noteLookUp')));
  assert.equal(cb.obstruction, 0);
  assert.ok(cb.notes.some((n) => n.key === 'noteClear'));
  // Fill every seat of the row in front of a middle seat.
  const mid = Math.floor(layout.rows.length / 2);
  const ahead = new Set(seats(layout).filter((s) => s.key.replace(/\d+$/, '') === layout.rows[mid - 1].label).map((s) => s.key));
  // The stadium rake keeps heads below the picture; a flat-floor hall with a low screen does not.
  const flat = { ...layout, screen: { ...layout.screen, bottom: 0.9 }, rows: layout.rows.map((r) => ({ ...r, eyeHeight: 1.15 })) };
  const eye = seatedEyeFor(flat, centre(flat.rows[mid]))!;
  const pct = obstructionPercent(flat, eye, (k) => ahead.has(k));
  assert.ok(pct > 1 && pct < 60, `obstruction ${pct}%`);
  assert.ok(obstructionPercent(layout, seatedEyeFor(layout, centre(layout.rows[mid]))!, (k) => ahead.has(k)) < pct);
  const cm = comfort(flat, centre(flat.rows[mid]), (k) => ahead.has(k))!;
  assert.ok(cm.notes.some((n) => n.key === 'noteHeads'));
});

test('gyroscope: phone upright looks ahead; turning the phone turns the camera; clamps; smoothing; drag adds', () => {
  const upright = yawPitchOf(deviceQuaternion(0, 90, 0));
  close(upright.pitch, 0, 1e-6);
  // Rotating the phone to the right about the vertical axis (alpha decreases) turns the view right.
  const right = yawPitchOf(deviceQuaternion(-30, 90, 0));
  close(right.yaw - upright.yaw, 30, 1e-6);
  // Tilting the top of the phone back (beta > 90) looks up.
  assert.ok(yawPitchOf(deviceQuaternion(0, 110, 0)).pitch > 15);
  // Landscape (screen turned 90°): the phone's long side is horizontal; still looks ahead.
  close(yawPitchOf(deviceQuaternion(0, 0, -90, 90)).pitch, 0, 1e-6);

  const g = new GyroLook();
  assert.equal(g.reading(null, null, null), false);
  g.reading(10, 90, 0); // first reading = straight ahead
  close(g.step(16).yaw, 0, 1e-6);
  g.reading(10 - 40, 90, 0);
  const first = g.step(16);
  assert.ok(first.yaw > 5, `one frame later the camera has turned (${first.yaw}°)`);
  for (let i = 0; i < 60; i++) g.step(16);
  close(g.offset().yaw, 40, 0.5);
  g.reading(10 - 170, 90, 0); // beyond what a seated person can turn: clamped once, on the final direction
  for (let i = 0; i < 120; i++) g.step(16);
  close(combineLook({ yaw: 2, pitch: 8 }, g.offset(), { yaw: 0, pitch: 0 }).yaw, 37, 1e-9);
  g.reading(10, 0, 0); // phone flat, screen up: far down
  for (let i = 0; i < 120; i++) g.step(16);
  // The screen centre is 8° above the eye; pitching down still reaches the −35° limit (not −35° + 8°).
  close(combineLook({ yaw: 0, pitch: 8 }, g.offset(), { yaw: 0, pitch: 0 }).pitch, -12, 1e-9);
  g.reading(10, 170, 0); // far up
  for (let i = 0; i < 120; i++) g.step(16);
  close(combineLook({ yaw: 0, pitch: 8 }, g.offset(), { yaw: 0, pitch: 0 }).pitch, 28, 1e-9);
  g.recentre();
  g.reading(77, 90, 0);
  close(g.step(16).yaw, 0, 1e-6);
  assert.deepEqual(combineLook({ yaw: 5, pitch: 10 }, { yaw: 30, pitch: 0 }, { yaw: 80, pitch: 50 }), { yaw: 40, pitch: 30 });
  const q = slerp(quatFromYawPitch(0, 0), quatFromYawPitch(60, 0), 0.5);
  close(yawPitchOf(q).yaw, 30, 1e-6);
  assert.ok(smoothingFactor(16) > 0 && smoothingFactor(16) < 1);
});

test('screen light: 8×4 grid colours, light positions, inverse-square falloff, facing and seat-back occlusion', () => {
  const img = new Uint8Array(16 * 8 * 4);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) img.set(x < 8 ? [255, 0, 0, 255] : [0, 0, 255, 255], (y * 16 + x) * 4);
  const g = gridColours(img, 16, 8, 8, 4);
  assert.deepEqual([g[0], g[1], g[2]], [1, 0, 0]);
  assert.deepEqual([g[7 * 3], g[7 * 3 + 1], g[7 * 3 + 2]], [0, 0, 1]);
  const m = parseManifest(syntheticManifest(layout, 's', { coarse: { bytes: 1, count: 1 }, full: { bytes: 1, count: 1 }, stills: [] }));
  const quad = screenQuad(m.screen.corners);
  close(quad.normal[2], 1, 1e-9); // the screen faces the seats (+z)
  const { positions, area } = lightPositions(quad, 8, 4);
  assert.equal(positions.length, 32);
  assert.ok(positions[0][0] < 0 && positions[0][1] > positions[31][1], 'row 0 = top-left');
  close(area * 32, layout.screen.width * layout.screen.height, 1e-6);
  const red = new Float32Array(32 * 3);
  for (let i = 0; i < 32; i++) red[i * 3] = 1;
  const near = receivedLight([0, 1, 4], null, quad, positions, red, area, null);
  const far = receivedLight([0, 3, 20], null, quad, positions, red, area, null);
  assert.ok(near[0] > far[0] * 4, `near ${near[0]} ≫ far ${far[0]}`);
  assert.equal(near[1], 0);
  // A surface facing the screen gets more light than one edge-on.
  const facing = receivedLight([0, 2, 8], [0, 0, -1], quad, positions, red, area, null)[0];
  const edgeOn = receivedLight([0, 2, 8], [1, 0, 0], quad, positions, red, area, null)[0];
  const away = receivedLight([0, 2, 8], [0, 0, 1], quad, positions, red, area, null)[0];
  assert.ok(facing > edgeOn * 2, `facing ${facing} > edge-on ${edgeOn}`);
  // The back of a seat (the face turned away from the screen) gets no screen light.
  assert.equal(away, 0);
  // Seat backs shadow the floor of a back row from the bottom of the screen, not a point high on the wall.
  const barriers = rowBarriers(layout);
  const back = layout.rows[layout.rows.length - 1];
  assert.ok(transmittance([0, layout.screen.bottom, 0.04], [0, rowFloor(back) + 0.05, back.distance + 0.1], barriers) < 0.5);
  assert.equal(transmittance([0, layout.screen.bottom, 0.04], [0, 9, back.distance], barriers), 1);
});

test('device tiers and audio layout', () => {
  assert.equal(detectTier({ small: true, cores: 4, memoryGb: 2 }), 'low');
  assert.equal(detectTier({ small: false, cores: 8, renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' }), 'low');
  assert.equal(detectTier({ small: true, cores: 8, memoryGb: 8, renderer: 'Adreno (TM) 730' }), 'high');
  assert.deepEqual(TIERS.low.grid, { cols: 4, rows: 2 });
  assert.equal(TIERS.low.occlusion, false);
  assert.equal(TIERS.low.bloom, false);
  const m = parseManifest(syntheticManifest(layout, 's', { coarse: { bytes: 1, count: 1 }, full: { bytes: 1, count: 1 }, stills: [] }));
  const quad = screenQuad(m.screen.corners);
  const pans = pannerPositions(quad);
  assert.equal(pans.length, quad.width / quad.height >= 2 ? 3 : 1);
  const narrow = pannerPositions({ ...quad, width: quad.height * 1.85 });
  assert.equal(narrow.length, 1);
  const wide = pannerPositions({ ...quad, width: quad.height * 2.39 });
  assert.deepEqual(wide.map((p) => p.name), ['left', 'centre', 'right']);
  assert.ok(wide[0].position[0] < 0 && wide[2].position[0] > 0);
  const [l, r] = hallImpulse(8000, reverbSeconds(2000));
  const energy = (a: Float32Array, from: number, to: number) => a.slice(from, to).reduce((s, v) => s + v * v, 0);
  assert.ok(energy(l, 0, 800) > energy(l, l.length - 800, l.length) * 20, 'the impulse decays');
  assert.notDeepEqual(Array.from(l.slice(200, 210)), Array.from(r.slice(200, 210)), 'left and right are decorrelated');
});

test('stills: the nearest rendered row is shown first', () => {
  const labels = layout.rows.map((r) => r.label);
  const stills = [{ row: labels[0], url: 'a' }, { row: labels[10], url: 'b' }, { row: labels[labels.length - 1], url: 'c' }];
  assert.equal(pickStill(stills, labels, labels[1])!.url, 'a');
  assert.equal(pickStill(stills, labels, labels[9])!.url, 'b');
  assert.equal(pickStill(undefined, labels, labels[1]), null);
});

test('the RH-01 sample manifest (halls/sample) parses: row-major transform, corner object, seat-back rows; unhosted files are refused', async () => {
  const { readFileSync } = await import('node:fs');
  const raw = JSON.parse(readFileSync(new URL('../../../../halls/sample/manifest.json', import.meta.url), 'utf8'));
  assert.throws(() => parseManifest(raw), /not hosted yet/);
  const hosted = { ...raw, coarseUrl: 'https://example.test/sample-coarse.spz', fullUrl: 'https://example.test/sample-full.spz' };
  const m = parseManifest(hosted);
  assert.equal(m.screenId, 'sample');
  assert.equal(m.splats.coarse.count, 70000);
  // File TV centre (x −9.4, floor y −0.01, wall z −8.06) lands at the hall origin.
  const o = transformPoint(m.transform, [-9.4, -0.01, -8.06]);
  o.forEach((v) => close(v, 0, 1e-9));
  // A file point below the floor (PLY Y down: larger y is lower) maps below the hall floor.
  assert.ok(transformPoint(m.transform, [-9.4, 0.5, -8.06])[1] < 0);
  const q = screenQuad(m.screen.corners);
  close(q.width, 2.6, 1e-9); close(q.height, 1.09, 1e-9); close(q.normal[2], 1, 1e-9);
  assert.equal(m.rows!.B.back, 4.5);
  assert.equal(m.lights!.exits!.length, 1);
  const sampleLayout = { ...layout, rows: raw.rows.map((r: { label: string; distance: number; seats: { key: string; label: string; x: number }[] }) => ({ label: r.label, distance: r.distance - 0.1, eyeHeight: 1.15, positions: r.seats.map((s) => ({ kind: 'seat', key: s.key, label: s.label, tier: 'classic', x: s.x })) })) };
  const eye = seatedEyeFor(sampleLayout, 'B3', m)!;
  assert.deepEqual([eye.x, eye.y, Math.round(eye.z * 1000) / 1000], [0, 1.12, 4.4]);
});

test('C14, P2, P18 and Z15 interpolate separately through measured block geometry', () => {
  const rowSeats = [
    { label: 'C', keys: ['C1', 'C14', 'C24'] },
    { label: 'P', keys: ['P2', 'P10', 'P18'] },
    { label: 'Z', keys: ['Z1', 'Z15', 'Z24'] },
  ];
  const calibrated: typeof layout = {
    ...layout,
    rows: rowSeats.map(({ label, keys }) => ({
      label, distance: 0, eyeHeight: 0,
      positions: keys.map((key) => ({ kind: 'seat', key, label: key.slice(1), tier: label === 'Z' ? 'recliner' : 'classic', x: 0 })),
    })),
  };
  const source = syntheticManifest(calibrated, 'geometry-reference', { coarse: { bytes: 1, count: 1 }, full: { bytes: 1, count: 1 }, stills: [] });
  const manifest = parseManifest({ ...source, seatingBlocks: [
    { rows: ['C', 'P'], seats: rowSeats.slice(0, 2).map((row) => row.keys), corners: [[-6, 0, 8], [6, 0.2, 8], [-8, 2, 21], [8, 2.4, 22]] },
    { rows: ['Z'], seats: [rowSeats[2].keys], kind: 'balcony', corners: [[-8, 5, 30], [8, 5.2, 30], [-8, 5, 30], [8, 5.2, 30]] },
  ] });
  const centre = { x: 0, y: 4, z: 0 };
  const references = [
    ['C14', { x: 0, y: 1.22, z: 7.9 }, 14],
    ['P2', { x: -8, y: 3.12, z: 20.9 }, 0],
    ['P18', { x: 8, y: 3.52, z: 21.9 }, 0],
    ['Z15', { x: 0, y: 6.28, z: 29.9 }, -12],
  ] as const;
  const yaws = new Set();
  for (const [key, expected, pitch] of references) {
    const eye = seatedEyeFor(calibrated, key, manifest)!;
    const pose = neutralSeatLook(calibrated, key, eye, centre, manifest);
    for (const axis of ['x', 'y', 'z'] as const) close(eye[axis], expected[axis], 0.001);
    close(pose.pitch, pitch, 0.001);
    yaws.add(pose.yaw);
  }
  assert.equal(yaws.size, 3);
});
