// Real Hall View (RH-02..RH-05, platform/docs/REAL-HALL-VIEW.md): the synthetic sample hall on the demo IMAX screen.
// Opens from "View from seat": still frame first, then the splat canvas; lights-up toggle; dark-room screen light
// (a red trailer frame makes seats near the screen redder than seats far from it); spatial audio (offline gain and
// live listener orientation); gyroscope events rotate the camera within one frame and are clamped; Esc closes;
// 10 open/close cycles leave no live WebGL context or AudioContext; a hall without a manifest falls back.
// Test hooks: window.__tbzTest.realHall (contract shared with the QA harness RH-06, docs/TESTING.md).
// Screenshots go to $REALHALL_SHOTS when set. The shared fixture fails any test that logs a console error.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures.ts';

test.describe.configure({ timeout: 240_000 });

const API = `http://127.0.0.1:${process.env.E2E_API_PORT ?? 8797}`;
const SCREEN = 'demo-tbz-imax-hyderabad-s1';

type Hooks = {
  state(): { phase: string; seat: string; frames: number; camera: { x: number; y: number; z: number; yaw: number; pitch: number }; gyro: boolean; lightsUp: boolean; tier: string; timings: Record<string, number> };
  setSeat(k: string): void; look(y: number, p: number): void; resetLook(): void; lean(dx: number, dz: number): void;
  setGyro(on: boolean): Promise<boolean>; setLightsUp(up: boolean): void; setTrailerColor(c: number[] | null): void;
  project(x: number, y: number, z: number): { x: number; y: number } | null; seatPosition(k: string): { x: number; y: number; z: number } | null;
  measureAudioTurn(yaw: number): Promise<{ left: number; right: number; difference: number }>;
  audioGraph(): { state: string; listener: { position: number[]; forward: number[]; up: number[] }; panners: { position: number[]; model: string }[] } | null;
};
type W = { __tbzTest?: { realHall?: Hooks; forceTier?: string }; __tbzProbe: { gl: number; glLost: number; audio: AudioContext[] } };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as W).__tbzTest = {};
    // Counters for live WebGL contexts (L-7) and AudioContexts (M-5), as in seatview.spec.ts.
    const probe = { gl: 0, glLost: 0, audio: [] as AudioContext[] };
    (window as unknown as W).__tbzProbe = probe;
    const seen = new WeakSet<object>();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      const ctx = (getContext as (...a: unknown[]) => unknown).call(this, type, ...rest);
      if (ctx && /webgl/.test(type) && !seen.has(ctx)) {
        seen.add(ctx);
        probe.gl++;
        this.addEventListener('webglcontextlost', () => { probe.glLost++; }, { once: true });
      }
      return ctx;
    } as typeof getContext;
    const AC = window.AudioContext;
    if (AC) window.AudioContext = class extends AC { constructor(...a: ConstructorParameters<typeof AudioContext>) { super(...a); probe.audio.push(this); } };
    // Desktop Chromium needs no motion permission; make sure no prompt path is taken.
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: unknown } }).DeviceOrientationEvent;
    if (DOE && 'requestPermission' in DOE) delete DOE.requestPermission;
  });
});

async function imaxShow(page: Page): Promise<string> {
  const r = await page.request.get(`${API}/v1/theatres/demo-tbz-imax-hyderabad`);
  const t = await r.json();
  expect(t.screens.some((s: { id: string }) => s.id === SCREEN)).toBe(true);
  return t.shows[0].id;
}

const hooks = (page: Page) => page.evaluate(() => !!(window as unknown as W).__tbzTest?.realHall);
const state = (page: Page) => page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.state());
const framesNow = async (page: Page) => (await state(page)).frames;
async function nextFrames(page: Page, n = 2) {
  const f = await framesNow(page);
  await expect.poll(() => framesNow(page), { timeout: 90_000 }).toBeGreaterThanOrEqual(f + n);
}

async function openRealHall(page: Page, showId: string, { seats = 2 } = {}) {
  await page.goto(`/show/${showId}`);
  await page.getByTestId(`count-${seats}`).click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('view-from-seat').click();
  await expect(page.getByTestId('realhall')).toBeVisible();
  await expect.poll(() => hooks(page), { timeout: 60_000 }).toBe(true);
  await expect.poll(async () => (await state(page)).phase, { timeout: 120_000 }).not.toBe('still');
  await nextFrames(page, 2);
}

/** Mean RGB of small patches of a canvas screenshot (decoded in the page). */
async function patches(page: Page, points: { x: number; y: number }[], r = 5) {
  const png = await page.getByTestId('realhall-canvas').screenshot({ animations: 'disabled', timeout: 60_000 });
  return page.evaluate(async ([b64, pts, rad]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const scale = img.width / (document.querySelector('[data-testid="realhall-canvas"]') as HTMLElement).clientWidth;
    return (pts as { x: number; y: number }[]).map((p) => {
      const d = ctx.getImageData(Math.round(p.x * scale) - (rad as number), Math.round(p.y * scale) - (rad as number), (rad as number) * 2 + 1, (rad as number) * 2 + 1).data;
      const m = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) { m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; }
      return m.map((v) => v / (d.length / 4));
    });
  }, [png.toString('base64'), points, r] as const);
}

async function shot(page: Page, name: string) {
  const dir = process.env.REALHALL_SHOTS;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await nextFrames(page, 2);
  await page.screenshot({ path: join(dir, name), animations: 'disabled', timeout: 60_000 });
}

test('View from seat opens the Real Hall: still frame first, then the splat canvas at seated eye level; Esc closes', async ({ page }) => {
  const showId = await imaxShow(page);
  // Seat-map idle time prefetches the first-tier asset before a seat is opened.
  const prefetched = page.waitForRequest((r) => r.url().includes(`/halls/${SCREEN}/coarse.spz`), { timeout: 60_000 });
  await page.goto(`/show/${showId}`);
  await page.getByTestId('count-2').click();
  await page.getByTestId('best-seats').click();
  await prefetched;
  const t0 = Date.now();
  await page.getByTestId('view-from-seat').click();
  await expect(page.getByTestId('realhall')).toBeVisible();
  // The still is shown first (its load time is recorded by the view); then the canvas takes over.
  await expect.poll(() => page.evaluate(() => (window as unknown as { __tbzTest?: { realHallStillMs?: number } }).__tbzTest?.realHallStillMs ?? -1), { timeout: 30_000 }).toBeGreaterThanOrEqual(0);
  const stillMs = await page.evaluate(() => (window as unknown as { __tbzTest: { realHallStillMs: number } }).__tbzTest.realHallStillMs);
  const clickMs = Date.now() - t0;
  await expect.poll(async () => (await state(page)).phase, { timeout: 120_000 }).not.toBe('still');
  await expect(page.getByTestId('realhall-still')).toHaveCount(0);
  await expect.poll(async () => (await state(page)).phase, { timeout: 120_000 }).toMatch(/detail|full/);
  const s = await state(page);
  console.log(`[realhall] still shown ${stillMs.toFixed(0)} ms after the tap (page clock; ${clickMs} ms test clock); stages ${JSON.stringify(s.timings)}; tier ${s.tier}`);
  expect(s.frames).toBeGreaterThan(0);
  // Seated eye: row floor + 1.12 m, seat x, row distance − 0.10 m.
  const seat = (await page.evaluate((k) => (window as unknown as W).__tbzTest!.realHall!.seatPosition(k), s.seat))!;
  expect([1.12, 1.18].some((eyeHeight) => Math.abs(s.camera.y - seat.y - eyeHeight) < 0.01)).toBe(true);
  expect(Math.abs(s.camera.x - seat.x)).toBeLessThan(0.001);
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
  await page.getByTestId('realhall-comfort-toggle').focus();
  await page.getByTestId('realhall-comfort-toggle').press('Enter');
  await expect(page.getByTestId('realhall-comfort')).toContainText(/Look (up|down) \d+°/);
  await expect(page.getByTestId('realhall-comfort')).toContainText(/Heads in front hide \d+%/);
  await expect(page.getByTestId('realhall-canvas')).toHaveAttribute('aria-label', /Real hall · View from seat [A-Z]+\d+: Screen fills \d+°/);
  await shot(page, 'realhall-1280-middle.png');
  // Lean is limited to ±0.15 m.
  await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.lean(1, 0));
  expect((await state(page)).camera.x - seat.x).toBeCloseTo(0.15, 3);
  // Focus starts on Close; Esc closes.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('realhall')).toHaveCount(0);
  expect(await page.evaluate(() => !!(window as unknown as W).__tbzTest?.realHall)).toBe(false);
});

test('lights-up toggle and dark-room screen light: a red frame makes seats near the screen redder than far seats', async ({ page }) => {
  const showId = await imaxShow(page);
  await openRealHall(page, showId);
  const rows = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[data-testid^="seat-"]')].map((e) => e.getAttribute('data-testid')!.slice(5));
    const labels = [...new Set(ids.map((i) => i.replace(/\d+$/, '')))];
    const centre = (row: string) => { const r = ids.filter((i) => i.replace(/\d+$/, '') === row); return r[Math.floor(r.length / 2)]; };
    return { second: centre(labels[1]), front: labels[0], back: centre(labels[labels.length - 1]), beforeBack: labels[labels.length - 2] };
  });

  /** Sits in `viewer`, looks down at the backrest of the seat straight in front (row `row`) and returns where it is. */
  const lookAtBackrestInFront = async (viewer: string, row: string) => {
    await page.evaluate((key) => (window as unknown as W).__tbzTest!.realHall!.setSeat(key), viewer);
    await nextFrames(page, 2);
    await expect.poll(async () => (await state(page)).timings.switchMs ?? 0).toBeGreaterThan(0);
    return page.evaluate(([v, row]) => {
    const r = (window as unknown as W).__tbzTest!.realHall!;
    r.resetLook();
    r.look(0, -22);
    const me = r.seatPosition(v)!;
    let best: { x: number; y: number; z: number } | null = null;
    for (let i = 1; i < 80; i++) { const q = r.seatPosition(row + i); if (q && (!best || Math.abs(q.x - me.x) < Math.abs(best.x - me.x))) best = q; }
    return r.project(best!.x, best!.y + 0.92, best!.z + 0.27);
    }, [viewer, row] as const);
  };
  const redGain = async (point: { x: number; y: number }) => {
    await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.setTrailerColor([0, 0, 0]));
    await nextFrames(page, 3);
    const [black] = await patches(page, [point], 4);
    await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.setTrailerColor([1, 0, 0]));
    await nextFrames(page, 3);
    const [red] = await patches(page, [point], 4);
    return { black, red, gain: red[0] - black[0], green: red[1] - black[1] };
  };

  // Dark room: a red frame lights the front rows (near the screen) much more than the back rows.
  const nearPoint = await lookAtBackrestInFront(rows.second, rows.front);
  expect(nearPoint).not.toBeNull();
  await nextFrames(page, 2);
  const near = await redGain(nearPoint!);
  await shot(page, 'realhall-1280-front-red.png');
  const farPoint = await lookAtBackrestInFront(rows.back, rows.beforeBack);
  expect(farPoint).not.toBeNull();
  await nextFrames(page, 2);
  const far = await redGain(farPoint!);
  console.log(`[realhall] red-frame gain on the backrest in front: near the screen (${rows.second} → row ${rows.front}) +${near.gain.toFixed(1)}, far (${rows.back} → row ${rows.beforeBack}) +${far.gain.toFixed(1)}`);
  expect(near.gain).toBeGreaterThan(far.gain * 2);
  expect(near.gain).toBeGreaterThan(20);
  expect(Math.abs(near.green)).toBeLessThan(near.gain / 4); // the green channel does not follow a red picture

  // Lights up: the hall brightens a lot (back-row view), and the toggle restores the dark room.
  await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.setTrailerColor(null));
  const wallPoint = await page.evaluate(() => { const r = (window as unknown as W).__tbzTest!.realHall!; r.resetLook(); return r.project(-9.5, 4, 14); });
  expect(wallPoint).not.toBeNull();
  await nextFrames(page, 3);
  await shot(page, 'realhall-1280-back-dark.png');
  const [darkWall] = await patches(page, [wallPoint!]);
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
  await page.getByTestId('realhall-lights').click();
  await expect(page.getByTestId('realhall-lights')).toHaveAttribute('aria-checked', 'true');
  expect((await state(page)).lightsUp).toBe(true);
  await nextFrames(page, 3);
  const [litWall] = await patches(page, [wallPoint!]);
  await shot(page, 'realhall-1280-back-lightsup.png');
  const sum = (c: number[]) => c[0] + c[1] + c[2];
  console.log(`[realhall] wall brightness dark ${sum(darkWall).toFixed(1)} → lights up ${sum(litWall).toFixed(1)}`);
  expect(sum(litWall)).toBeGreaterThan(sum(darkWall) * 3);
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
  await page.getByTestId('realhall-lights').click();
  await expect(page.getByTestId('realhall-lights')).toHaveAttribute('aria-checked', 'false');
  await nextFrames(page, 3);
  const [again] = await patches(page, [wallPoint!]);
  expect(sum(again)).toBeLessThan(sum(litWall) / 2);
});

test('spatial audio: turning 90° right puts the screen in the left ear (≥ 6 dB offline); the listener follows the camera', async ({ page }) => {
  const showId = await imaxShow(page);
  await openRealHall(page, showId);
  const ahead = await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.measureAudioTurn(0));
  const right = await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.measureAudioTurn(90));
  console.log(`[realhall] audio: facing L−R ${ahead.difference.toFixed(1)} dB; turned 90° right L−R ${right.difference.toFixed(1)} dB`);
  expect(Math.abs(ahead.difference)).toBeLessThan(3);
  expect(right.difference).toBeGreaterThanOrEqual(6);
  // Sound starts only after the tap.
  expect(await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.audioGraph())).toBeNull();
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
  await page.getByTestId('realhall-sound').click();
  await expect(page.getByTestId('realhall-sound')).toHaveAttribute('aria-checked', 'true');
  const g1 = (await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.audioGraph()))!;
  expect(g1.panners.length).toBe(3); // IMAX screen: left, centre, right
  expect(g1.panners.every((p) => p.model === 'HRTF')).toBe(true);
  const cam = (await state(page)).camera;
  expect(g1.listener.position[2]).toBeCloseTo(cam.z, 1);
  expect(g1.listener.forward[2]).toBeLessThan(-0.9);
  await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.look(90, 0));
  await nextFrames(page, 2);
  const g2 = (await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.audioGraph()))!;
  expect(g2.listener.forward[0]).toBeGreaterThan(g1.listener.forward[0] + 0.35);
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
  await page.getByTestId('realhall-sound').click();
  await expect(page.getByTestId('realhall-sound')).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__tbzProbe.audio.every((a) => a.state === 'closed'))).toBe(true);
});

test('gyroscope: simulated device orientation turns the camera within one frame, is clamped, and adds to drag', async ({ page }) => {
  const showId = await imaxShow(page);
  await openRealHall(page, showId);
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
  await expect(page.getByTestId('realhall-gyro')).toBeVisible();
  const on = await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.setGyro(true));
  expect(on).toBe(true);
  await expect(page.getByTestId('realhall-gyro')).toHaveAttribute('aria-checked', 'true');
  const send = (alpha: number, beta: number, gamma = 0) => page.evaluate(([a, b, g]) => {
    window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: a, beta: b, gamma: g, absolute: false }));
  }, [alpha, beta, gamma]);
  await send(20, 90); // phone upright: straight ahead
  await nextFrames(page, 2);
  const { yaw: base, pitch: neutralPitch } = (await state(page)).camera;
  // Turn the phone 40° to the right, then measure after exactly one rendered frame.
  const f0 = await framesNow(page);
  await send(-20, 90);
  await expect.poll(() => framesNow(page), { timeout: 60_000, intervals: [16] }).toBeGreaterThanOrEqual(f0 + 1);
  const oneFrame = (await state(page)).camera.yaw;
  console.log(`[realhall] gyro: yaw ${base.toFixed(1)}° → ${oneFrame.toFixed(1)}° one frame after a 40° turn`);
  expect(oneFrame - base).toBeGreaterThan(3);
  await expect.poll(async () => (await state(page)).camera.yaw - base, { timeout: 60_000 }).toBeGreaterThan(34);
  // Clamped: turning the phone 170° stops at ±35° yaw and ±20° pitch relative to the seat.
  await send(20 - 170, 160);
  await expect.poll(async () => (await state(page)).camera.yaw - base, { timeout: 60_000 }).toBeGreaterThan(34);
  const s = await state(page);
  expect(Math.abs(s.camera.yaw - base)).toBeLessThanOrEqual(35.001);
  expect(Math.abs(s.camera.pitch - neutralPitch)).toBeLessThanOrEqual(20.001);
  // Back to straight ahead, then drag adds an offset on top of the gyroscope.
  await send(20, 90);
  await expect.poll(async () => Math.abs((await state(page)).camera.yaw - base), { timeout: 60_000 }).toBeLessThan(1);
  await page.evaluate(() => (window as unknown as W).__tbzTest!.realHall!.look(-15, 0));
  await nextFrames(page, 2);
  expect((await state(page)).camera.yaw - base).toBeCloseTo(-15, 0);
  // Recentre (double-click / double-tap) clears the drag; switching off stops listening.
  await page.getByTestId('realhall-canvas').dblclick({ position: { x: 190, y: 280 } });
  await nextFrames(page, 2);
  expect(Math.abs((await state(page)).camera.yaw - base)).toBeLessThan(1);
  await page.getByTestId('realhall-gyro').click();
  await expect(page.getByTestId('realhall-gyro')).toHaveAttribute('aria-checked', 'false');
});

test('10 open/close cycles with sound leave no WebGL context and no AudioContext; seat switch is fast', async ({ page }) => {
  const showId = await imaxShow(page);
  await openRealHall(page, showId);
  // Measure the deliberate 400 ms camera glide on the software renderer.
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
  const other = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="realhall-seat-"]')].map((e) => e.getAttribute('data-testid')!.slice(14)));
  await page.getByTestId(`realhall-seat-${other[1]}`).click();
  await expect.poll(async () => (await state(page)).timings.switchMs ?? 0, { timeout: 60_000 }).toBeGreaterThan(0);
  console.log(`[realhall] seat switch ${(await state(page)).timings.switchMs!.toFixed(0)} ms`);
  await page.keyboard.press('Escape');
  for (let i = 0; i < 10; i++) {
    await page.getByTestId('view-from-seat').click();
    await expect(page.getByTestId('realhall')).toBeVisible();
    await expect.poll(() => hooks(page), { timeout: 60_000 }).toBe(true);
    await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
    await page.getByTestId('realhall-sound').click();
    if (i % 3 === 0) await expect.poll(async () => (await state(page)).phase, { timeout: 120_000 }).not.toBe('still');
    await page.getByTestId('realhall-close').click();
    await expect(page.getByTestId('realhall')).toHaveCount(0);
  }
  const p = await page.evaluate(() => { const q = (window as unknown as W).__tbzProbe; return { live: q.gl - q.glLost, gl: q.gl, audio: q.audio.map((a) => a.state) }; });
  console.log(`[realhall] after 11 opens: ${p.gl} WebGL contexts created, ${p.live} live; audio ${p.audio.join(',')}`);
  expect(p.live).toBe(0);
  expect(p.audio.length).toBeGreaterThanOrEqual(10);
  expect(p.audio.every((s) => s === 'closed')).toBe(true);
});

test('phone (390 px), Telugu labels, and a hall whose manifest is missing falls back to the drawn 3D view', async ({ page }) => {
  const showId = await imaxShow(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/show/${showId}`);
  await page.getByTestId('lang-toggle').click();
  await page.getByTestId('count-2').click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('view-from-seat').click();
  await expect(page.getByTestId('realhall')).toBeVisible();
  await expect.poll(() => hooks(page), { timeout: 60_000 }).toBe(true);
  await expect.poll(async () => (await state(page)).phase, { timeout: 120_000 }).not.toBe('still');
  await nextFrames(page, 2);
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
  await expect(page.getByTestId('realhall-close')).toBeVisible();
  await expect(page.getByTestId('realhall-lights')).toContainText('లైట్లు');
  await page.getByTestId('realhall-comfort-toggle').focus();
  await page.getByTestId('realhall-comfort-toggle').press('Enter');
  await expect(page.getByTestId('realhall-comfort')).toContainText(/[\u0C00-\u0C7F]/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await shot(page, 'realhall-390-middle.png');
  for (const [row, name] of [['front', 'realhall-390-front.png'], ['back', 'realhall-390-back.png']] as const) {
    await page.evaluate((which) => {
      const ids = [...document.querySelectorAll('[data-testid^="seat-"]')].map((e) => e.getAttribute('data-testid')!.slice(5));
      const rows = [...new Set(ids.map((i) => i.replace(/\d+$/, '')))];
      const r = which === 'front' ? rows[0] : rows[rows.length - 1];
      const inRow = ids.filter((i) => i.replace(/\d+$/, '') === r);
      (window as unknown as W).__tbzTest!.realHall!.setSeat(inRow[Math.floor(inRow.length / 2)]);
    }, row);
    await shot(page, name);
  }
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 280 } });
  await page.getByTestId('realhall-close').click();

  // No manifest for this screen: the drawn 3D view opens with a short note.
  // (Served like a static host's single-page fallback: HTML instead of JSON, so no 404 is logged.)
  await page.route(`**/halls/${SCREEN}/manifest.json`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>TBZ</title>' }));
  await page.goto(`/show/${showId}`);
  await page.getByTestId('count-2').click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('view-from-seat').click();
  await expect(page.getByTestId('seatview')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('seatview-fallback')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('seatview')).toHaveCount(0);
});

test('mobile Slow 4G first-tier budget, static sorting, and booking from the comparison HUD', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const showId = await imaxShow(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750, connectionType: 'cellular4g',
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // Keep Tier 0 on screen long enough to measure that tier independently of download and GPU upload of Tier 1.
  await page.route('**/halls/**/detail.spz', (route) => route.fulfill({ status: 200, body: '' }));
  await page.goto(`/show/${showId}`);
  await page.waitForFunction(() => performance.getEntriesByName('tbz-realhall-prefetched').length > 0, undefined, { timeout: 90_000 });
  await page.evaluate(() => { (window as unknown as W).__tbzTest!.forceTier = 'low'; });
  await page.getByTestId('count-2').click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('view-from-seat').click();
  await expect.poll(() => hooks(page), { timeout: 30_000 }).toBe(true);
  await expect.poll(async () => (await state(page)).phase, { timeout: 30_000 }).toBe('coarse');

  const sample = () => page.evaluate(() => {
    const hooks = (window as unknown as W).__tbzTest!.realHall as unknown as { metrics(): { tierZeroFrames: number; tierZeroMs: number; sortCount: number } };
    return hooks.metrics();
  });
  await expect.poll(async () => (await sample()).tierZeroMs, { timeout: 30_000 }).toBeGreaterThan(1000);
  const { tierZeroFrames, tierZeroMs, sortCount } = await sample();
  const fps = (tierZeroFrames - 1) * 1000 / tierZeroMs;
  const coarseMs = (await state(page)).timings.coarse!;
  console.log(`[realhall/mobile] Slow 4G, 4× CPU: Tier 0 ${coarseMs.toFixed(0)} ms, ${fps.toFixed(1)} fps`);

  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 270 } });
  expect((await sample()).sortCount).toEqual(sortCount);
  const first = await state(page);
  await page.getByTestId('realhall-compare').click();
  await expect.poll(async () => (await state(page)).seat).not.toBe(first.seat);
  const compared = await state(page);
  expect(compared.camera.x).not.toEqual(first.camera.x);
  await page.getByTestId('realhall-canvas').click({ position: { x: 190, y: 270 } });
  const book = page.getByTestId('realhall-book');
  expect((await book.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await book.click();
  await expect(page.getByTestId('realhall')).toHaveCount(0);
  await expect(page.getByText('Review your booking', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  expect.soft(coarseMs, 'Tier 0 presentation after tap').toBeLessThan(500);
  expect.soft(fps, 'Tier 0 frame rate').toBeGreaterThanOrEqual(30);
});
