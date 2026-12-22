// 3D view from a seat (T-030): opens from the show page, renders the hall with WebGL, compares two seats, closes on Esc.
// Screenshots of the front, middle and back rows at 1280 px and 390 px go to the test output folder
// (and to $SEATVIEW_SHOTS when set). The fixture fails any test that logs a console error.
//
// CI runners have no GPU: SwiftShader draws one 1280 px frame of the hall in several seconds there (the logged fps is 0),
// so these tests wait for rendered frames (data-frames on the canvas) instead of fixed times, hold the render loop while
// a screenshot is taken, and allow 3 minutes per test (B-006). Locally each test takes about 25 s.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { test, expect } from './fixtures.ts';

test.describe.configure({ timeout: 180_000 });

// Test-only hold on requestAnimationFrame, so a screenshot does not compete with the software renderer for the CPU.
// While held, callbacks are queued (the canvas keeps showing its last drawn frame); on release they are scheduled again.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    const caf = window.cancelAnimationFrame.bind(window);
    let held: Map<number, FrameRequestCallback> | null = null;
    let nextId = -1;
    window.requestAnimationFrame = (cb) => {
      if (!held) return raf(cb);
      held.set(nextId, cb);
      return nextId--;
    };
    window.cancelAnimationFrame = (id) => { if (id < 0) held?.delete(id); else caf(id); };
    (window as unknown as RafHold).__tbzRafHold = (on) => {
      if (on) { held ??= new Map(); return; }
      const queued = held ? [...held.values()] : [];
      held = null;
      for (const cb of queued) raf(cb);
    };

    // Counters for live WebGL contexts (L-7) and open AudioContexts (M-5).
    const probe = { gl: 0, glLost: 0, audio: [] as AudioContext[] };
    (window as unknown as Probe).__tbzProbe = probe;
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
    if (AC) {
      window.AudioContext = class extends AC {
        constructor(...args: ConstructorParameters<typeof AudioContext>) { super(...args); probe.audio.push(this); }
      };
    }
  });
});

type RafHold = { __tbzRafHold: (on: boolean) => void };
type Probe = { __tbzProbe: { gl: number; glLost: number; audio: AudioContext[] }; __tbzStats?: boolean };
const probe = (page: Page) => page.evaluate(() => {
  const p = (window as unknown as Probe).__tbzProbe;
  return { liveGl: p.gl - p.glLost, gl: p.gl, audio: p.audio.map((a) => a.state) };
});
const frames = async (canvas: Locator) => Number(await canvas.getAttribute('data-frames'));

async function openFirstShow(page: Page) {
  await page.goto('/');
  await page.getByTestId('hero-book').click();
  await page.locator('[data-testid^="show-"]').first().click();
  await expect(page.getByTestId('best-seats')).toBeVisible();
  return page.url();
}

/** Waits until the canvas has drawn frames and the centre of every view is lit (not a blank canvas). */
async function expectRendered(page: Page, views = 1) {
  const canvas = page.getByTestId('seatview-canvas');
  await expect(canvas).toBeVisible();
  // Pixel sampling (a GPU readback) is off in production and switched on here only (M-6).
  await page.evaluate(() => { (window as unknown as Probe).__tbzStats = true; });
  await expect.poll(() => frames(canvas), { timeout: 90_000 }).toBeGreaterThan(5);
  await expect.poll(async () => {
    const lit = (await canvas.getAttribute('data-lit'))?.split(',').map(Number) ?? [];
    return lit.length === views && lit.every((l) => l > 0.3);
  }, { timeout: 60_000, message: 'every view shows a lit picture' }).toBe(true);
  return canvas;
}

/** Lets the fly-in (1.8 s) finish, waits for a frame drawn after it, then screenshots with the render loop held. */
async function shot(page: Page, info: TestInfo, name: string) {
  const canvas = page.getByTestId('seatview-canvas');
  const since = Date.now();
  await expect.poll(() => Date.now() - since, { timeout: 10_000, intervals: [250] }).toBeGreaterThanOrEqual(2_000);
  const before = await frames(canvas);
  await expect.poll(() => frames(canvas), { timeout: 60_000, message: 'a frame drawn after the fly-in' }).toBeGreaterThan(before);
  await page.evaluate(() => (window as unknown as RafHold).__tbzRafHold(true));
  try {
    const opts = { animations: 'disabled', caret: 'hide', timeout: 60_000 } as const;
    await page.screenshot({ ...opts, path: info.outputPath(name) });
    const dir = process.env.SEATVIEW_SHOTS;
    if (dir) { mkdirSync(dir, { recursive: true }); await page.screenshot({ ...opts, path: join(dir, name) }); }
  } finally {
    await page.evaluate(() => (window as unknown as RafHold).__tbzRafHold(false));
  }
  const held = await frames(canvas);
  await expect.poll(() => frames(canvas), { timeout: 60_000, message: 'rendering resumes after the screenshot' }).toBeGreaterThan(held);
}

/** Central free seat of the first, middle and last row, read from the seat map. */
async function referenceSeats(page: Page) {
  const ids = await page.locator('[data-testid^="seat-"]').evaluateAll((els) => els.map((e) => ({
    id: e.getAttribute('data-testid')!.slice(5),
    free: e.getAttribute('aria-disabled') !== 'true' && !(e as HTMLButtonElement).disabled,
  })));
  const rows = new Map<string, { id: string; free: boolean }[]>();
  for (const s of ids) {
    const row = s.id.match(/^[A-Z]+/)![0];
    rows.set(row, [...(rows.get(row) ?? []), s]);
  }
  const labels = [...rows.keys()];
  const middleRow = Math.floor((labels.length - 1) / 2);
  // A small audience in the two rows in front of the middle seat, so its view shows heads.
  const audience = [labels[middleRow - 1], labels[middleRow - 2]].flatMap((row) => {
    const seats = rows.get(row)!;
    const mid = Math.floor(seats.length / 2);
    return seats.slice(mid - 4, mid + 4).filter((s, i) => s.free && i !== 2 && i !== 5).map((s) => s.id);
  });
  const pick = (row: string) => {
    const seats = rows.get(row)!;
    const mid = (seats.length - 1) / 2;
    return [...seats].filter((s) => s.free).sort((a, b) => Math.abs(seats.indexOf(a) - mid) - Math.abs(seats.indexOf(b) - mid))[0].id;
  };
  return { refs: { front: pick(labels[0]), middle: pick(labels[middleRow]), back: pick(labels[labels.length - 1]) }, audience };
}

test('best seats → view from seat renders the hall → compare two seats → Esc closes', async ({ page }, info) => {
  await openFirstShow(page);
  await expect(page.getByTestId('view-from-seat')).toHaveCount(0); // only once a seat is chosen
  await page.getByTestId('count-3').click();
  await page.getByTestId('best-seats').click();
  await page.getByTestId('view-from-seat').click();

  await expect(page.getByTestId('seatview')).toBeVisible();
  const canvas = await expectRendered(page);
  await expect(canvas).toHaveAttribute('aria-label', /View from seat [A-Z]+\d+: Screen fills \d+°/);
  const facts = page.getByTestId('seatview-facts-0');
  await expect(facts).toContainText(/Row [A-Z]+ · Seat \d+/);
  await expect(facts).toContainText(/\d+\.\d m to the screen/);
  await expect(facts).toContainText(/Screen fills \d+°/);
  await expect(facts).toContainText(/Heads in front: (Yes|No)/);
  await shot(page, info, 'seatview-best-1280.png');

  // Keyboard look-around and seat switcher.
  await canvas.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  const seatChips = page.locator('[data-testid^="seatview-seat-"]');
  await expect(seatChips).toHaveCount(3);
  await seatChips.nth(2).click();
  await expect(facts).toContainText(/Seat \d+/);

  // Compare mode: two views on one canvas, two facts cards.
  await page.getByTestId('seatview-compare').click();
  await expect(page.getByTestId('seatview-facts-1')).toBeVisible();
  const back = page.locator('[data-testid^="seatview-compare-"]').filter({ hasText: /Back/ });
  await back.click();
  await expectRendered(page, 2);
  await shot(page, info, 'seatview-compare-1280.png');
  const fronts = Number((await facts.textContent())!.match(/Screen fills (\d+)/)![1]);
  const backs = Number((await page.getByTestId('seatview-facts-1').textContent())!.match(/Screen fills (\d+)/)![1]);
  expect(backs, 'the back row sees a smaller screen').toBeLessThan(fronts);

  // Sound switch: plain name "Sound", state only in aria-checked (L-8). Off and close both stop the sound (M-5).
  const sound = page.getByRole('switch', { name: 'Sound', exact: true });
  await expect(sound).toHaveAttribute('aria-checked', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await probe(page)).audio).toEqual([expect.stringMatching(/running|suspended/)]);
  await sound.click(); // off
  await expect(sound).toHaveAttribute('aria-checked', 'false');
  await expect.poll(async () => (await probe(page)).audio).toEqual(['closed']);
  await sound.click(); // on again, then two quick taps: never more than one context playing
  await sound.click();
  await sound.click();
  await expect.poll(async () => (await probe(page)).audio.filter((s) => s !== 'closed')).toEqual([expect.stringMatching(/running|suspended/)]);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('seatview')).toHaveCount(0);
  await expect.poll(async () => (await probe(page)).audio.every((s) => s === 'closed'), { message: 'closing the view stops the sound' }).toBe(true);
  await expect.poll(async () => (await probe(page)).liveGl, { message: 'closing the view releases its WebGL context' }).toBe(0);
  await expect(page.getByTestId('hold')).toBeVisible();
  info.annotations.push({ type: 'fps', description: 'see seatview-fps' });
});

for (const width of [1280, 390] as const) {
  test.describe(`${width} px`, () => {
    if (width === 390) test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test(`front, middle and back row views at ${width} px`, async ({ page, request }, info) => {
      const url = await openFirstShow(page);
      const { refs, audience } = await referenceSeats(page);
      const showId = url.split('/show/')[1].split(/[?#]/)[0];
      const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? 8797}`;
      for (let i = 0; i < audience.length; i += 8) {
        // Someone else holds these seats (a 409 means an earlier test already holds them: fine).
        const res = await request.post(`${api}/v1/holds`, { data: { showId, seats: audience.slice(i, i + 8) } });
        expect([200, 201, 409]).toContain(res.status());
      }
      const fill: number[] = [];
      for (const [name, key] of Object.entries(refs)) {
        await page.goto(url);
        await page.getByTestId(`seat-${key}`).click();
        await page.getByTestId('view-from-seat').click();
        const canvas = await expectRendered(page);
        await expect(page.getByTestId('seatview-facts-0')).toContainText(`Seat ${key.replace(/^[A-Z]+/, '')}`);
        if (name === 'middle') await expect(page.getByTestId('seatview-facts-0')).toContainText('Heads in front: Yes');
        fill.push(Number((await page.getByTestId('seatview-facts-0').textContent())!.match(/Screen fills (\d+)/)![1]));
        await shot(page, info, `seatview-${name}-${width}.png`);
        info.annotations.push({ type: 'fps', description: `${name} ${width}px: ${await canvas.getAttribute('data-fps')} fps` });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, 'no horizontal scroll').toBeLessThanOrEqual(1);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('seatview')).toHaveCount(0);
      }
      expect(fill[0]).toBeGreaterThan(fill[1]);
      expect(fill[1]).toBeGreaterThan(fill[2]);
      console.log(`[seatview] ${width}px screen fill front/middle/back: ${fill.join('°/')}°; ${info.annotations.filter((a) => a.type === 'fps').map((a) => a.description).join('; ')}`);
    });
  });
}

test('regression M-7 + M-4: own held seats are never "booked by someone else"; focus stays put in the 3D view', async ({ page, request }) => {
  const url = await openFirstShow(page);
  const showId = url.split('/show/')[1].split(/[?#]/)[0];
  const api = `http://127.0.0.1:${process.env.E2E_API_PORT ?? 8797}`;
  await page.getByTestId('count-2').click();
  await page.getByTestId('best-seats').click();
  // A free seat that is not ours, for "someone else" to hold after our hold.
  const other = (await page.locator('[data-testid^="seat-"][aria-checked="false"]:not([aria-disabled="true"])').last().getAttribute('data-testid'))!.slice(5);
  await page.getByTestId('hold').click();
  await expect(page.getByTestId('confirm')).toBeVisible();

  // Someone else holds a seat: the server pushes a seat event (SSE) and the page refreshes its seat status.
  // (During a hold the review step is shown and the seat map is hidden, so wait for that refresh itself.)
  let otherStatus = 'free';
  page.on('response', async (r) => {
    if (!r.url().includes(`/v1/shows/${showId}/seats`) || !r.ok()) return;
    const body = await r.json().catch(() => null);
    const seat = body?.seats?.find((s: { seat_key: string }) => s.seat_key === other);
    if (seat) otherStatus = seat.status;
  });
  const res = await request.post(`${api}/v1/holds`, { data: { showId, seats: [other] } });
  expect(res.status()).toBe(201);
  await expect.poll(() => otherStatus, { message: 'the page refreshed seat status after the other hold' }).not.toBe('free');
  await expect(page.getByTestId('review')).toBeVisible();

  await expect(page.getByTestId('notice')).toHaveCount(0);
  await expect(page.getByText(/booked by someone else/)).toHaveCount(0);
  await expect(page.getByTestId('confirm')).toBeVisible();
  await expect(page.getByTestId('view-from-seat')).toBeVisible();

  // M-4: the hold countdown re-renders the page every second; focus on a control in the 3D view must stay there.
  await page.getByTestId('view-from-seat').click();
  await expect(page.getByTestId('seatview-close')).toBeFocused();
  const compare = page.getByTestId('seatview-compare');
  await compare.focus();
  await expect(compare).toBeFocused();
  const since = Date.now();
  await expect.poll(() => Date.now() - since, { intervals: [500] }).toBeGreaterThanOrEqual(3_000);
  await expect(compare).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('seatview')).toHaveCount(0);
  await expect(page.getByTestId('confirm')).toBeVisible();
});

test('L-7: opening and closing the 3D view 10 times releases every WebGL context, no console warnings', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 480 }); // a smaller canvas is quicker on CI's software renderer
  const warnings: string[] = [];
  page.on('console', (m) => { if (m.type() === 'warning') warnings.push(m.text()); });
  await openFirstShow(page);
  await page.getByTestId('count-1').click();
  await page.getByTestId('best-seats').click();
  const canvas = page.getByTestId('seatview-canvas');
  for (let i = 1; i <= 10; i++) {
    await page.getByTestId('view-from-seat').click();
    await expect.poll(() => frames(canvas), { timeout: 60_000 }).toBeGreaterThan(0);
    expect((await probe(page)).liveGl, 'one live WebGL context while open').toBe(1);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('seatview')).toHaveCount(0);
    await expect.poll(async () => (await probe(page)).liveGl, { message: `WebGL context released after close ${i}` }).toBe(0);
  }
  expect((await probe(page)).gl, 'one context per opening').toBe(10);
  expect(warnings, 'no console warnings').toEqual([]);
});
