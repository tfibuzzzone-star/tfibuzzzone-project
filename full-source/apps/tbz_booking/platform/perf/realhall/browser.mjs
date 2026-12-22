// RH-06 · Browser half of the Real Hall View harness (called by perf/realhall/run.mjs when a viewer is present).
// Everything is observed from outside the product: perf/realhall/probe.js counts WebGL/Audio/Worker objects and
// times the loading phases; the viewer's window.__tbzTest hooks are read for camera state and driven for seat, look,
// lean, lights and trailer colour. See docs/TESTING.md → "Real Hall View" for the hook contract.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { PNG } from 'pngjs';
import { chromium } from '@playwright/test';
import { startStack, perfConfig } from '../support/stack.mjs';
import { PG_BASE } from '../../e2e/support/db.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const PROBE = readFileSync(`${here}probe.js`, 'utf8');
const CHROME = process.env.PERF_CHROME_PATH ?? process.env.PW_CHROMIUM_PATH ?? chromium.executablePath();
// Mid-range Android: the speed suite's Moto G Power profile (412×823 @1.75×), 4× CPU slowdown.
const PHONE = { viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36' };
const CPU_SLOWDOWN = 4;
// Plan section 2/7 profile: 20 Mbit/s down, 40 ms RTT. CDP adds `latency` to every request (≈ RTT).
const NET_20 = { offline: false, latency: 40, downloadThroughput: (20 * 1e6) / 8, uploadThroughput: (10 * 1e6) / 8 };
// Lighthouse mobile 4G, packet-level (as in perf/run.mjs): information only.
const NET_LH = { offline: false, latency: 562.5, downloadThroughput: (1474.56 * 1024) / 8, uploadThroughput: (675 * 1024) / 8 };
const OWNER_APP = '4 App developer';

const median = (v) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const pct = (v, p) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))] : NaN; };
const ms = (v) => (Number.isFinite(v) ? `${v.toFixed(0)} ms` : '–');
const fix = (v, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : '–');

export async function measureBrowser({ halls, calibration, add, bug, TARGETS, RUNS, LH_RUNS, ENFORCE_TIMING, outDir }) {
  const report = { device: `Moto G Power profile 412×823 @1.75×, ${CPU_SLOWDOWN}× CPU slowdown`, network: '20 Mbit/s down, 40 ms RTT (CDP)', renderer: '?', loads: [], lh: [], notes: [] };
  const f = calibration?.factor ?? 1;
  const gate = (target) => target * f;
  const timingStatus = (pass) => (pass ? 'pass' : ENFORCE_TIMING ? 'FAIL' : 'info');
  const missing = (check, hook) => { add(check, 'test hook', `window.__tbzTest hook "${hook}" missing`, 'FAIL'); bug(check, `hook ${hook} missing`, 'the viewer does not expose the agreed test hook (docs/TESTING.md → Real Hall View)', OWNER_APP); };

  const stack = await startStack(perfConfig);
  const browser = await chromium.launch({ executablePath: CHROME, args: [
    '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc',
  ] });
  try {
    const show = await findShow(halls);
    report.show = { id: show.id, screen_id: show.screen_id };
    const showUrl = `${stack.web}/show/${show.id}`;
    console.log(`Test hall ${show.screen_id}: show ${show.id} (${showUrl})`);

    const newPage = async ({ net = null, cpu = 1, phone = true, reducedMotion = 'no-preference' } = {}) => {
      const context = await browser.newContext({ ...(phone ? PHONE : { viewport: { width: 1280, height: 900 } }), reducedMotion });
      await context.addInitScript(PROBE);
      const page = await context.newPage();
      page.on('pageerror', (e) => report.notes.push(`page error: ${e.message}`));
      const cdp = await context.newCDPSession(page);
      if (net) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', net); }
      if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      return { context, page, cdp };
    };

    /** Show page → choose seats → tap "View from seat" (Real Hall entry). Returns the seat keys on the seat map. */
    const openView = async (page, { goto = true, count = 2 } = {}) => {
      if (goto) {
        await page.goto(showUrl, { waitUntil: 'commit' });
        await page.getByTestId('best-seats').waitFor({ timeout: 120_000 });
        await page.getByTestId(`count-${count}`).click();
        await page.getByTestId('best-seats').click();
      }
      const seats = await page.locator('[data-testid^="seat-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').slice(5)));
      const entry = page.locator('[data-testid="realhall-open"], [data-testid="view-real-hall"], [data-testid="view-from-seat"]').first();
      await entry.waitFor({ timeout: 30_000 });
      await page.evaluate(() => window.__rh.start());
      await entry.click();
      return seats.filter((k) => /^[A-Z]+\d+$/.test(k));
    };
    const waitMark = (page, mark, timeout) => page.waitForFunction((m) => window.__rh.marks[m] != null, mark, { timeout, polling: 'raf' }).then(() => true, () => false);
    const state = (page) => page.evaluate(() => { const s = window.__rh.state(); return s && { ...s, raw: undefined }; });
    const hasHook = (page, name) => page.evaluate((n) => typeof window.__rh.hall()?.[n] === 'function', name);
    const call = (page, name, ...args) => page.evaluate(async ([n, a]) => window.__rh.hall()[n](...a), [name, args]);
    /** Waits until the camera has not moved for `still` consecutive viewer frames (smoothing finished). */
    const settle = (page, still = 4, timeout = 8000) => page.evaluate(([n, t]) => new Promise((resolve) => {
      let last = null; let same = 0; let lastFrame = -1; const end = performance.now() + t;
      const tick = () => {
        const s = window.__rh.state();
        if (s && s.frames !== lastFrame) {
          lastFrame = s.frames;
          const key = [s.cam.x, s.cam.y, s.cam.z, s.cam.yaw, s.cam.pitch].map((v) => (v ?? 0).toFixed(4)).join();
          same = key === last ? same + 1 : 0; last = key;
        }
        if (same >= n || performance.now() > end) resolve(s && { ...s, raw: undefined }); else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }), [still, timeout]);
    const close = async (page) => {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('[data-testid="realhall"]'), null, { timeout: 10_000 }).catch(() => {});
    };

    // -----------------------------------------------------------------------------------------------------------------
    // A. Loading times (cold cache, 20 Mbit/s, 4× CPU): still, coarse interactive, full. Then seat switch and fps.
    for (let i = 0; i < RUNS; i++) {
      const { context, page } = await newPage({ net: NET_20, cpu: CPU_SLOWDOWN });
      await openView(page);
      await waitMark(page, 'detail', 60_000);
      const marks = await page.evaluate(() => ({ ...window.__rh.marks, phases: window.__rh.phaseSeen, hook: window.__rh.state()?.marks ?? null }));
      if (i === 0) report.renderer = await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        return `WebGL renderer: ${ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl ? gl.getParameter(gl.RENDERER) : 'none'}`;
      });
      // Interactive = it answers input once coarse is drawn: one arrow key turns the camera.
      if (i === 0 && marks.coarse != null) {
        const before = await state(page);
        await page.locator('[data-testid="realhall-canvas"], [data-testid="realhall"] canvas').first().focus().catch(() => {});
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(400);
        const after = await state(page);
        marks.respondsToInput = Math.abs((after?.cam.yaw ?? 0) - (before?.cam.yaw ?? 0)) > 0.1;
      }
      report.loads.push(marks);
      console.log(`Load run ${i + 1}/${RUNS}: still ${ms(marks.still)} · coarse ${ms(marks.coarse)} · full ${ms(marks.full)}${marks.hook ? ` · viewer marks ${JSON.stringify(marks.hook)}` : ''}`);

      if (i === 0) {
        // B. Seat-to-seat switch (same throttling, full detail loaded): 5 switches to seats in other rows.
        report.switches = await seatSwitches(page, await page.locator('[data-testid^="seat-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').slice(5))).catch(() => []));
        // C. Frame rate: rAF over 10 s, with full detail and the trailer playing.
        report.fps = await frameRate(page);
        await page.screenshot({ path: `${outDir}/realhall-phone-full.png` }).catch(() => {});
      }
      await context.close();
    }
    const loadRow = (key, target, label) => {
      const vals = report.loads.map((l) => l[key]);
      const m = median(vals);
      const pass = Number.isFinite(m) && m <= gate(target);
      add(label, `≤ ${ms(target)}${f > 1 ? ` (gate × ${f.toFixed(2)} = ${ms(gate(target))})` : ''}`, `median ${ms(m)} (runs ${vals.map(ms).join(', ')})`, timingStatus(pass));
      if (!pass) bug(label, `median ${ms(m)}`, key === 'still' ? 'still WebP not shown before the splat/viewer code loads (not preloaded, or waits for the lazy viewer chunk)' :
        key === 'coarse' ? 'coarse splat download + worker decode + first SwiftShader draw too slow; or the coarse level is not loaded first' :
          'full splat download/decode exceeds the budget (file size, no streaming, or main-thread decode)', OWNER_APP);
    };
    loadRow('still', TARGETS.still, 'First frame (still)');
    loadRow('coarse', TARGETS.coarse, 'Coarse interactive');
    loadRow('detail', TARGETS.full, 'Tier 1 detail loaded');
    if (report.loads[0]?.respondsToInput === false) { add('Coarse view answers input', 'arrow key turns the camera', 'no camera change', 'FAIL'); bug('Coarse interactive (input)', 'arrow key did not turn the camera', 'keyboard look-around not wired in the Real Hall view', OWNER_APP); }

    if (report.switches?.missing) missing('Seat-to-seat switch', 'setSeat');
    else if (report.switches) {
      const m = median(report.switches.settled);
      const pass = Number.isFinite(m) && m <= gate(TARGETS.switch);
      add('Seat-to-seat switch', `≤ ${ms(TARGETS.switch)}${f > 1 ? ` (gate ${ms(gate(TARGETS.switch))})` : ''}`, `median ${ms(m)}, max ${ms(Math.max(...report.switches.settled))} (first camera move median ${ms(median(report.switches.firstMove))}; ${report.switches.settled.length} switches)`, timingStatus(pass));
      if (!pass) bug('Seat-to-seat switch', `median ${ms(m)}`, 'switch reloads splats or waits for a new still / long camera tween', OWNER_APP);
    }
    if (report.fps) {
      const { p50, p10, viewerFps } = report.fps;
      add('Frame rate (SwiftShader software proxy, not a real phone)', `≥ ${TARGETS.fps} fps on a mid-range phone`, `p50 ${fix(p50, 1)} fps, p10 ${fix(p10, 1)} fps (viewer ${fix(viewerFps, 1)} frames/s over 10 s, 4× CPU)`, 'info',
        p50 >= TARGETS.fps ? 'proxy meets the target' : 'proxy below target: CPU rasteriser; confirm on a real mid-range Android');
    }

    // Lighthouse 4G profile, information only.
    for (let i = 0; i < LH_RUNS; i++) {
      const { context, page } = await newPage({ net: NET_LH, cpu: CPU_SLOWDOWN });
      await openView(page);
      await waitMark(page, 'detail', 150_000);
      const marks = await page.evaluate(() => ({ ...window.__rh.marks }));
      report.lh.push(marks);
      await context.close();
    }
    if (LH_RUNS) add('Load on Lighthouse 4G (1.47 Mbit/s, 562.5 ms RTT, 4× CPU)', 'reported only', `still ${ms(median(report.lh.map((l) => l.still)))} · coarse ${ms(median(report.lh.map((l) => l.coarse)))} · full ${ms(median(report.lh.map((l) => l.full)))}`, 'info');

    // -----------------------------------------------------------------------------------------------------------------
    // Functional checks on an unthrottled phone page.
    {
      const { context, page } = await newPage();
      const seats = await openView(page);
      await waitMark(page, 'detail', 60_000) || await waitMark(page, 'coarse', 30_000);

      // D. Seated eye height for every row, then lean clamp.
      await eyeHeight(page, seats);
      // E. Gyroscope.
      await gyro(page);
      // F. Dark room.
      await darkRoom(page, seats);
      // G. Spatial audio, then cleanup on close.
      await audio(page);
      await context.close();
    }
    {
      // Reduced motion: gyroscope off by default.
      const { context, page } = await newPage({ reducedMotion: 'reduce' });
      await openView(page);
      await waitMark(page, 'coarse', 60_000);
      const s = await state(page);
      add('Gyroscope off with prefers-reduced-motion', 'gyro disabled by default', s ? `gyro ${s.gyro ? 'ON' : 'off'}` : 'no state hook', s && !s.gyro ? 'pass' : 'FAIL');
      if (!s || s.gyro) bug('Gyroscope off with prefers-reduced-motion', s ? 'gyro on' : 'no state', 'reduced-motion preference not read before enabling the gyroscope', OWNER_APP);
      await context.close();
    }
    // H. Memory: 10 open/close cycles.
    await memory();

    return report;

    // ----------------------------------------------------------------------------------------------------------------
    async function seatSwitches(page, allSeats) {
      if (!(await hasHook(page, 'setSeat'))) return { missing: true };
      const rows = groupRows(allSeats);
      const labels = [...rows.keys()];
      const targets = [0.15, 0.85, 0.4, 0.65, 0.5].map((p) => { const r = rows.get(labels[Math.round(p * (labels.length - 1))]); return r[Math.floor(r.length / 2)]; });
      const settled = []; const firstMove = [];
      for (const key of targets) {
        await settle(page, 3, 4000);
        const r = await page.evaluate((k) => new Promise((resolve) => {
          const s0 = window.__rh.state(); const t = performance.now(); let moved = null; let last = null; let same = 0; let lastFrame = s0.frames; let restAt = null;
          Promise.resolve(window.__rh.hall().setSeat(k)).catch(() => {});
          const tick = () => {
            const s = window.__rh.state(); const now = performance.now() - t;
            if (s.frames !== lastFrame) {
              lastFrame = s.frames;
              const pos = [s.cam.x, s.cam.y, s.cam.z].map((v) => (v ?? 0).toFixed(4)).join();
              const differs = s.cam.x !== s0.cam.x || s.cam.z !== s0.cam.z || s.cam.y !== s0.cam.y;
              if (moved == null && differs) moved = now;
              if (moved != null) { if (pos === last) same++; else { same = 0; restAt = now; } last = pos; }
              // Settled: the new seat is active and the camera stood still for 2 more frames; time = first frame at rest.
              if (s.seat === k && moved != null && same >= 2) return resolve({ moved, settled: restAt });
            }
            if (now > 10_000) return resolve({ moved, settled: NaN });
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }), key);
        firstMove.push(r.moved); settled.push(r.settled);
      }
      return { targets, settled, firstMove };
    }

    async function frameRate(page) {
      await page.evaluate(() => { window.__rh.frameLog = []; window.__rh.f0 = window.__rh.state()?.frames ?? 0; });
      await page.waitForTimeout(10_000);
      const { log, frames } = await page.evaluate(() => { const l = window.__rh.frameLog; window.__rh.frameLog = null; return { log: l, frames: (window.__rh.state()?.frames ?? 0) - window.__rh.f0 }; });
      const fps = log.slice(1).map((t, i) => 1000 / (t - log[i]));
      return { p50: pct(fps, 0.5), p10: pct(fps, 0.1), samples: fps.length, viewerFps: frames / 10, rafFps: log.length / 10 };
    }

    async function eyeHeight(page, seats) {
      if (!(await hasHook(page, 'setSeat'))) return missing('Seated eye height', 'setSeat');
      const manifest = halls.find((h) => h.id === show.screen_id && h.manifest)?.manifest ?? halls.find((h) => h.manifest)?.manifest;
      // Row floor: the manifest's measured rowFloors; rows it does not list use the layout's stepped floor
      // (row eye height − 1.15 m, the drawn view's convention in seatview/src/geometry.ts rowFloor()).
      const manifestFloors = rowFloors(manifest) ?? {};
      const layoutFloors = Object.fromEntries((show.layout?.rows ?? []).map((r) => [r.label, Math.max(0, r.eyeHeight - 1.15)]));
      const floors = { ...layoutFloors, ...manifestFloors };
      report.floorSource = { manifestRows: Object.keys(manifestFloors).length, layoutRows: Object.keys(layoutFloors).length };
      const declaredEye = manifest?.eyeHeight ?? manifest?.seatedEyeHeight;
      if (declaredEye != null && Math.abs(declaredEye - TARGETS.eye) > 1e-6) report.notes.push(`manifest eye height ${declaredEye} m (plan default 1.12 m)`);
      const rows = groupRows(seats);
      const errors = [];
      for (const [row, keys] of rows) {
        const key = keys[Math.floor(keys.length / 2)];
        await call(page, 'setSeat', key);
        const s = await settle(page, 4, 8000);
        const floor = floors[row];
        if (floor == null) { errors.push({ row, key, err: NaN, note: 'no floor height for this row' }); continue; }
        const candidate = show.layout?.rows.find((r) => r.label === row)?.positions.find((p) => p.key === key);
        const eye = candidate?.tier === 'recliner' ? 1.18 : declaredEye ?? TARGETS.eye;
        errors.push({ row, key, y: s.cam.y, expected: floor + eye, err: s.cam.y - (floor + eye), seat: s.seat });
      }
      report.eye = errors;
      const worst = errors.reduce((a, e) => (Math.abs(e.err) > Math.abs(a.err ?? 0) || !Number.isFinite(e.err) ? e : a), { err: 0 });
      const pass = errors.length > 0 && errors.every((e) => Number.isFinite(e.err) && Math.abs(e.err) <= TARGETS.eyeTol + 1e-6);
      add('Seated eye height (every row)', 'camera Y = row floor + 1.12 m standard / 1.18 m recliner ± 1 cm', `${errors.length} rows, worst row ${worst.row ?? '–'}: ${Number.isFinite(worst.err) ? `${(worst.err * 100).toFixed(1)} cm off` : worst.note ?? '–'}`, pass ? 'pass' : 'FAIL');
      if (!pass) bug('Seated eye height', `row ${worst.row} ${Number.isFinite(worst.err) ? `${(worst.err * 100).toFixed(1)} cm off` : 'no floor'}`, 'eye not built from the manifest row floor + 1.12 m (layout rake used instead, or alignment transform applied twice)', OWNER_APP);

      // Lean: push far beyond the limit in every direction; the camera may move at most 0.15 m from the seated eye.
      const leanFn = (await hasHook(page, 'lean')) ? 'lean' : (await hasHook(page, 'setLean')) ? 'setLean' : null;
      if (!leanFn) return missing('Lean clamp', 'lean');
      const mid = rows.get([...rows.keys()][Math.floor(rows.size / 2)]);
      await call(page, 'setSeat', mid[Math.floor(mid.length / 2)]);
      if (leanFn === 'lean') await call(page, 'lean', 0, 0);
      const base = (await settle(page)).cam;
      let worstLean = 0; const leans = [];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-3, -3]]) {
        await call(page, leanFn, dx, dz);
        const c = (await settle(page)).cam;
        const d = Math.hypot(c.x - base.x, c.z - base.z);
        const axis = Math.max(Math.abs(c.x - base.x), Math.abs(c.z - base.z));
        leans.push({ dx, dz, d, axis, dy: c.y - base.y });
        worstLean = Math.max(worstLean, axis);
        if (leanFn === 'lean') await call(page, 'lean', 0, 0);
      }
      report.lean = leans;
      const movedAtAll = leans.some((l) => l.d > 0.01);
      const passLean = movedAtAll && worstLean <= TARGETS.lean + 0.005;
      add('Lean clamp', '± 0.15 m', `max ${worstLean.toFixed(3)} m per axis (asked for up to 3 m)${movedAtAll ? '' : ', lean did not move the camera'}`, passLean ? 'pass' : 'FAIL');
      if (!passLean) bug('Lean clamp', `${worstLean.toFixed(3)} m`, movedAtAll ? 'lean offset not clamped to ±0.15 m' : 'lean hook has no effect on the camera', OWNER_APP);
    }

    async function gyro(page) {
      const s0 = await state(page);
      report.gyroDefault = s0?.gyro;
      const enabled = (await hasHook(page, 'setGyro')) ? await call(page, 'setGyro', true).then(() => true)
        : await page.locator('[data-testid="realhall-gyro"]').first().click({ timeout: 5000 }).then(() => true, () => false);
      if (!enabled) return missing('Gyroscope', 'setGyro or [data-testid=realhall-gyro]');
      const fire = (a, b, g) => page.evaluate(([alpha, beta, gamma]) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha, beta, gamma, absolute: false })), [a, b, g]);
      // Reference pose: phone upright in portrait, facing the screen.
      for (let i = 0; i < 3; i++) { await fire(0, 90, 0); await page.waitForTimeout(50); }
      const ref = await settle(page);
      // Latency in frames: dispatch, then count viewer frames until the camera yaw changes.
      const lat = await page.evaluate(() => new Promise((resolve) => {
        const s0 = window.__rh.state(); const f0 = s0.frames;
        window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: -30, beta: 90, gamma: 0, absolute: false }));
        const t = performance.now();
        const tick = () => {
          const s = window.__rh.state();
          if (Math.abs((s.cam.yaw ?? 0) - (s0.cam.yaw ?? 0)) > 0.05 || Math.abs((s.cam.pitch ?? 0) - (s0.cam.pitch ?? 0)) > 0.05) return resolve({ frames: s.frames - f0, ms: performance.now() - t });
          if (performance.now() - t > 3000) return resolve({ frames: Infinity, ms: NaN });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }));
      const turned = await settle(page);
      const dYaw = (turned.cam.yaw ?? 0) - (ref.cam.yaw ?? 0);
      report.gyroLatency = lat;
      add('Gyroscope latency', 'camera moves within 1 frame of a deviceorientation event', Number.isFinite(lat.frames) ? `${lat.frames} frame(s), ${ms(lat.ms)}; 30° phone turn → ${dYaw.toFixed(1)}° yaw after smoothing` : 'camera never moved', lat.frames <= 1 ? 'pass' : 'FAIL');
      if (!(lat.frames <= 1)) bug('Gyroscope latency', Number.isFinite(lat.frames) ? `${lat.frames} frames` : 'no movement', 'orientation applied only on a later frame (throttled handler or smoothing that holds the first frame)', OWNER_APP);

      // Clamps: drive far past the limits in every direction; record the extremes over all frames.
      await page.evaluate(() => { window.__rh.ext = { yMin: Infinity, yMax: -Infinity, pMin: Infinity, pMax: -Infinity }; const t = () => { const s = window.__rh.state(); const e = window.__rh.ext; if (!e) return; e.yMin = Math.min(e.yMin, s.cam.yaw); e.yMax = Math.max(e.yMax, s.cam.yaw); e.pMin = Math.min(e.pMin, s.cam.pitch); e.pMax = Math.max(e.pMax, s.cam.pitch); requestAnimationFrame(t); }; requestAnimationFrame(t); });
      for (const [a, b, g] of [[-170, 90, 0], [170, 90, 0], [0, 179, 0], [0, 1, 0], [-120, 170, 60], [120, 5, -60], [0, 90, 0]]) {
        for (let i = 0; i < 4; i++) { await fire(a, b, g); await page.waitForTimeout(60); }
        await settle(page, 4, 4000);
      }
      const ext = await page.evaluate(() => { const e = window.__rh.ext; window.__rh.ext = null; return e; });
      ext.yMin -= ref.cam.yaw; ext.yMax -= ref.cam.yaw;
      ext.pMin -= ref.cam.pitch; ext.pMax -= ref.cam.pitch;
      report.gyroExtremes = ext;
      const tol = 0.5;
      const yawOk = ext.yMax <= TARGETS.yaw + tol && ext.yMin >= -TARGETS.yaw - tol;
      const pitchOk = ext.pMax <= TARGETS.pitchMax + tol && ext.pMin >= TARGETS.pitchMin - tol;
      const reaches = ext.yMax > TARGETS.yaw - 5 && ext.yMin < -TARGETS.yaw + 5 && ext.pMax > TARGETS.pitchMax - 5 && ext.pMin < TARGETS.pitchMin + 5;
      add('Gyroscope clamps', 'relative yaw ±35°, pitch ±20°', `yaw ${fix(ext.yMin, 1)}° … ${fix(ext.yMax, 1)}°, pitch ${fix(ext.pMin, 1)}° … ${fix(ext.pMax, 1)}°${reaches ? '' : ' (limits not reached: gyro range or mapping smaller than expected)'}`, yawOk && pitchOk ? 'pass' : 'FAIL');
      if (!(yawOk && pitchOk)) bug('Gyroscope clamps', `yaw ${fix(ext.yMin, 1)}…${fix(ext.yMax, 1)}, pitch ${fix(ext.pMin, 1)}…${fix(ext.pMax, 1)}`, 'clamp applied to drag only, or before adding the gyro rotation', OWNER_APP);
      if (!reaches) report.notes.push('gyro sweep did not reach the clamp limits; clamps are only proven not to be exceeded');

      // Drag adds on top of the gyroscope.
      for (let i = 0; i < 3; i++) { await fire(-30, 90, 0); await page.waitForTimeout(50); }
      const g = (await settle(page)).cam.yaw;
      const canvas = page.locator('[data-testid="realhall-canvas"], [data-testid="realhall"] canvas').first();
      const box = await canvas.boundingBox();
      const cx = box.x + box.width / 2; const cy = box.y + box.height / 2;
      await page.mouse.move(cx, cy); await page.mouse.down();
      for (let i = 1; i <= 10; i++) await page.mouse.move(cx + i * 12, cy);
      await page.mouse.up();
      const d = (await settle(page)).cam.yaw;
      for (let i = 0; i < 3; i++) { await fire(-30, 90, 0); await page.waitForTimeout(50); }
      const again = (await settle(page)).cam.yaw;
      for (let i = 0; i < 3; i++) { await fire(-40, 90, 0); await page.waitForTimeout(50); }
      const more = (await settle(page)).cam.yaw;
      const dragMoves = Math.abs(d - g) > 2;
      const kept = Math.abs(again - d) < 2;
      const stillGyro = Math.abs(more - again) > 3;
      report.gyroDrag = { gyro: g, afterDrag: d, gyroAgain: again, gyro10More: more };
      add('Gyroscope + drag', 'drag adds an offset on top of the gyro', `gyro ${fix(g, 1)}° → drag ${fix(d, 1)}° → same phone pose ${fix(again, 1)}° → phone +10° ${fix(more, 1)}°`, dragMoves && kept && stillGyro ? 'pass' : 'FAIL');
      if (!(dragMoves && kept && stillGyro)) bug('Gyroscope + drag', `drag moved ${dragMoves}, offset kept ${kept}, gyro still active ${stillGyro}`, !dragMoves ? 'drag ignored while the gyroscope is on' : !kept ? 'next orientation event overwrites the drag offset' : 'drag switches the gyroscope off', OWNER_APP);
      if (await hasHook(page, 'setGyro')) await call(page, 'setGyro', false);
      else await page.locator('[data-testid="realhall-gyro"]').first().click().catch(() => {});
      if (await hasHook(page, 'resetLook')) await call(page, 'resetLook');
    }

    async function darkRoom(page, seats) {
      const canvas = page.locator('[data-testid="realhall-canvas"], [data-testid="realhall"] canvas').first();
      const setLights = async (up) => {
        const toggle = page.locator('[data-testid="realhall-lights"]').first();
        const s = await state(page);
        if (s.lightsUp === up) return true;
        if (await toggle.count()) { await toggle.click(); } else if (await hasHook(page, 'setLightsUp')) { await call(page, 'setLightsUp', up); } else return false;
        await page.waitForFunction((u) => window.__rh.state().lightsUp === u, up, { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(400); await settle(page, 3, 3000);
        return (await state(page)).lightsUp === up;
      };
      const hallRegion = async () => {
        // Screen quad from the manifest, projected by the viewer, is masked out; else the lower 45 % of the canvas.
        const manifest = halls.find((h) => h.manifest)?.manifest;
        const corners = screenCorners(manifest);
        if (corners && (await hasHook(page, 'project'))) {
          const pts = await page.evaluate((cs) => cs.map((c) => window.__rh.hall().project(c.x, c.y, c.z)), corners);
          if (pts.every(Boolean)) return { mask: { x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) } };
        }
        return { lower: 0.45 };
      };
      // Middle-row seat: sees the screen, seats in front, walls.
      if (await hasHook(page, 'setSeat')) { const rows = groupRows(seats); const labels = [...rows.keys()]; const r = rows.get(labels[Math.floor(labels.length / 2)]); await call(page, 'setSeat', r[Math.floor(r.length / 2)]); await settle(page); }
      const region = { ...(await hallRegion()), cssWidth: (await canvas.boundingBox()).width };
      if (!(await setLights(false))) return missing('Dark room', 'setLightsUp or [data-testid=realhall-lights]');
      const dark = luminance(await canvas.screenshot(), region);
      if (!(await setLights(true))) return missing('Dark room', 'lights-up toggle');
      const bright = luminance(await canvas.screenshot({ path: `${outDir}/realhall-lights-up.png` }), region);
      await setLights(false);
      const darkAgain = luminance(await canvas.screenshot({ path: `${outDir}/realhall-dark.png` }), region);
      const ratio = dark / bright;
      add('Dark room: hall darkened', `hall luminance < ${TARGETS.darkRatio * 100} % of lights up`, `${(ratio * 100).toFixed(1)} % (dark ${dark.toFixed(1)}, lights up ${bright.toFixed(1)}, 0–255${region.mask ? ', screen masked' : ', lower 45 % of view'})`, ratio < TARGETS.darkRatio ? 'pass' : 'FAIL');
      if (!(ratio < TARGETS.darkRatio)) bug('Dark room luminance', `${(ratio * 100).toFixed(1)} %`, 'house-light factor not applied to the splat colour (or screen glow too strong)', OWNER_APP);
      const restores = bright > dark * 3 && Math.abs(darkAgain - dark) <= Math.max(2, dark * 0.25);
      add('Lights-up toggle', 'restores the bright hall, and back', `lights up ${bright.toFixed(1)} vs dark ${dark.toFixed(1)} → dark again ${darkAgain.toFixed(1)}`, restores ? 'pass' : 'FAIL');
      if (!restores) bug('Lights-up toggle', `up ${bright.toFixed(1)} / dark ${dark.toFixed(1)} / again ${darkAgain.toFixed(1)}`, 'toggle does not reset the house-light factor', OWNER_APP);

      // Screen light: a red trailer frame must make seats near the screen redder than seats far from it.
      const colourFn = ['setTrailerColor', 'setTrailerFrame', 'injectTrailerFrame'];
      let fn = null; for (const n of colourFn) if (await hasHook(page, n)) { fn = n; break; }
      if (!fn || !(await hasHook(page, 'project')) || !(await hasHook(page, 'seatPosition'))) return missing('Dark room: screen light (red frame)', `${fn ? '' : 'setTrailerColor, '}project, seatPosition`);
      // View from the back row, centre: near seats = first two rows (close to the screen), far = the two rows in front of the viewer.
      const rows = groupRows(seats); const labels = [...rows.keys()];
      const back = rows.get(labels[labels.length - 1]);
      await call(page, 'setSeat', back[Math.floor(back.length / 2)]); await settle(page);
      const pick = (ls) => ls.flatMap((l) => { const r = rows.get(l); const m = Math.floor(r.length / 2); return r.slice(Math.max(0, m - 3), m + 4); });
      const near = pick(labels.slice(0, 2)); const far = pick(labels.slice(-3, -1));
      const sample = async (rgb, name) => {
        await call(page, fn, rgb); await page.waitForTimeout(500); await settle(page, 3, 3000);
        const pts = await page.evaluate(([n, f]) => {
          const h = window.__rh.hall();
          const proj = (k) => { const p = h.seatPosition(k); if (!p) return null; return h.project(p.x, p.y + 0.85, p.z); }; // seat-back top
          return { near: n.map(proj).filter(Boolean), far: f.map(proj).filter(Boolean) };
        }, [near, far]);
        const png = await canvas.screenshot({ path: `${outDir}/realhall-trailer-${name}.png` });
        const cssWidth = (await canvas.boundingBox()).width;
        return { near: rgRatio(png, pts.near, cssWidth), far: rgRatio(png, pts.far, cssWidth), points: { near: pts.near.length, far: pts.far.length } };
      };
      const red = await sample([1, 0, 0], 'red');
      const white = await sample([1, 1, 1], 'white');
      await call(page, fn, null).catch(() => {});
      const nearShift = red.near / white.near; const farShift = red.far / white.far;
      report.screenLight = { red, white, nearShift, farShift };
      const pass = red.points.near > 0 && red.points.far > 0 && nearShift > farShift && red.near > red.far;
      add('Dark room: red trailer frame lights near seats', 'near seats redder (R/G) than far seats', `R/G near ${fix(red.near, 2)} vs far ${fix(red.far, 2)}; red-vs-white shift near ×${fix(nearShift, 2)} vs far ×${fix(farShift, 2)} (${red.points.near}/${red.points.far} seat points)`, pass ? 'pass' : 'FAIL');
      if (!pass) bug('Screen light (red frame)', `near ${fix(red.near, 2)} vs far ${fix(red.far, 2)}`, 'screen area lights missing or without inverse-square falloff (uniform tint)', OWNER_APP);
    }

    async function audio(page) {
      const sound = page.locator('[data-testid="realhall-sound"]').or(page.getByRole('switch', { name: /sound/i })).first();
      await page.locator('[data-testid="realhall-canvas"]').first().focus().catch(() => {});
      if (!(await sound.count())) return missing('Spatial audio', '[data-testid=realhall-sound]');
      if (await hasHook(page, 'resetLook')) await call(page, 'resetLook');
      await sound.click();
      const ok = await page.waitForFunction(() => window.__rh.panners.some((p) => p.context.state !== 'closed'), null, { timeout: 10_000 }).then(() => true, () => false);
      if (!ok) { add('Spatial audio', 'HRTF panner at the screen', 'no PannerNode created after switching sound on', 'FAIL'); bug('Spatial audio', 'no PannerNode', 'sound not routed through a PannerNode', OWNER_APP); return; }
      await settle(page);
      const facing = await replay(page);
      const liveFacing = await page.evaluate(() => window.__rh.tapLive(1500));
      // Check live listener alignment at the UI limit, and test a 90° turn in the offline audio graph.
      const lookFn = (await hasHook(page, 'look')) ? 'look' : null;
      if (!lookFn) return missing('Spatial audio', 'look');
      await call(page, 'look', 35, 0); await settle(page);
      let turned = await replay(page);
      const right = (a, b) => { const f = a.listener.forward; const u = a.listener.up; const r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; const n = Math.hypot(...r) || 1; return (r[0] * b.listener.forward[0] + r[1] * b.listener.forward[1] + r[2] * b.listener.forward[2]) / n / (Math.hypot(...b.listener.forward) || 1); };
      let dot = right(facing, turned);
      if (dot < -0.5) { await call(page, 'look', -180, 0); await settle(page); turned = await replay(page); dot = right(facing, turned); report.notes.push('look(+90) turned left; used look(-90) for a right turn (yaw sign is inverted in the hook)'); }
      const liveTurned = await page.evaluate(() => window.__rh.tapLive(1500));
      report.audio = { facing, turned, dotRight: dot, liveFacing, liveTurned };
      if (liveFacing && liveTurned) add('Spatial audio, live output (trailer sound incl. reverb)', 'reported', `L−R facing ${(liveFacing.lDb - liveFacing.rDb).toFixed(1)} dB → turned right ${(liveTurned.lDb - liveTurned.rDb).toFixed(1)} dB (context ${liveTurned.state})`, 'info');
      // Gated on broadband white noise (like trailer sound). A pure 1 kHz tone is reported: Chromium's HRTF gives only
      // about 6.6 dB at 1 kHz even for an ideal source exactly 90° to the left, so a tone gate would test the HRTF set.
      const offline = await hasHook(page, 'measureAudioTurn') ? await call(page, 'measureAudioTurn', 90) : null;
      const diff = offline?.difference ?? NaN;
      const pass = dot > 0.45 && diff >= TARGETS.audioDb;
      add('Spatial audio: turn 90° right', 'left ear ≥ 6 dB above right (OfflineAudioContext replay of the live panners + listener, white noise)',
        `L−R ${diff.toFixed(1)} dB white noise (1 kHz tone ${(turned.tone.lDb - turned.tone.rDb).toFixed(1)} dB); facing the screen L−R ${(facing.noise.lDb - facing.noise.rDb).toFixed(1)} dB; ${turned.panners.length} panner(s) ${[...new Set(turned.panners.map((p) => `${p.panningModel}/${p.distanceModel}`))].join(', ')}; listener turned ${(Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI).toFixed(0)}° from "right"`,
        pass ? 'pass' : 'FAIL');
      if (!pass) bug('Spatial audio (90° right)', `L−R ${diff.toFixed(1)} dB, listener-right alignment ${dot.toFixed(2)}`, dot <= 0.45 ? 'AudioListener orientation does not follow the camera' : 'panner not HRTF or not placed at the screen (e.g. equalpower / at the listener)', OWNER_APP);
      const models = turned.panners.every((p) => p.panningModel === 'HRTF' && p.distanceModel === 'inverse');
      if (!models) report.notes.push(`panner models ${turned.panners.map((p) => `${p.panningModel}/${p.distanceModel}`).join(', ')} (plan: HRTF/inverse)`);
      await close(page);
      const live = await page.waitForFunction(() => window.__rh.live().openAudio === 0 && window.__rh.live().liveGl === 0, null, { timeout: 5000 }).then(() => true, () => false);
      const l = await page.evaluate(() => window.__rh.live());
      add('Audio + WebGL closed after the view closes', 'every AudioContext closed, no live WebGL context', `AudioContexts ${l.audio.join(', ') || 'none'} · live WebGL ${l.liveGl} · workers alive ${l.workers} · playing media ${l.media}`, live ? 'pass' : 'FAIL');
      if (!live) bug('Cleanup after close', `open audio ${l.openAudio}, live WebGL ${l.liveGl}`, 'close does not call AudioContext.close() / renderer.forceContextLoss()', OWNER_APP);
    }

    /** Copies the live panners and listener into an OfflineAudioContext; renders a 1 kHz tone and white noise. */
    function replay(page) {
      return page.evaluate(async () => {
        const live = window.__rh.panners.filter((p) => p.context.state !== 'closed');
        const ctx = live[0].context; const L = ctx.listener;
        const v = (p, fb) => (p ? p.value : fb);
        const listener = {
          position: [v(L.positionX, 0), v(L.positionY, 0), v(L.positionZ, 0)],
          forward: [v(L.forwardX, 0), v(L.forwardY, 0), v(L.forwardZ, -1)],
          up: [v(L.upX, 0), v(L.upY, 1), v(L.upZ, 0)],
        };
        const panners = live.map((p) => ({ panningModel: p.panningModel, distanceModel: p.distanceModel, refDistance: p.refDistance, maxDistance: p.maxDistance, rolloffFactor: p.rolloffFactor,
          coneInnerAngle: p.coneInnerAngle, coneOuterAngle: p.coneOuterAngle, coneOuterGain: p.coneOuterGain,
          position: [p.positionX.value, p.positionY.value, p.positionZ.value], orientation: [p.orientationX.value, p.orientationY.value, p.orientationZ.value] }));
        const render = async (kind) => {
          const sr = 48_000; const off = new OfflineAudioContext(2, sr, sr);
          const ol = off.listener;
          ol.positionX.value = listener.position[0]; ol.positionY.value = listener.position[1]; ol.positionZ.value = listener.position[2];
          ol.forwardX.value = listener.forward[0]; ol.forwardY.value = listener.forward[1]; ol.forwardZ.value = listener.forward[2];
          ol.upX.value = listener.up[0]; ol.upY.value = listener.up[1]; ol.upZ.value = listener.up[2];
          let src;
          if (kind === 'tone') { src = off.createOscillator(); src.frequency.value = 1000; }
          else { const b = off.createBuffer(1, sr, sr); const d = b.getChannelData(0); let x = 12345; for (let i = 0; i < d.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; d[i] = (x / 0x7fffffff) * 2 - 1; } src = off.createBufferSource(); src.buffer = b; }
          for (const c of panners) {
            const p = new PannerNode(off, { panningModel: c.panningModel, distanceModel: c.distanceModel, refDistance: c.refDistance, maxDistance: c.maxDistance, rolloffFactor: c.rolloffFactor,
              coneInnerAngle: c.coneInnerAngle, coneOuterAngle: c.coneOuterAngle, coneOuterGain: c.coneOuterGain,
              positionX: c.position[0], positionY: c.position[1], positionZ: c.position[2], orientationX: c.orientation[0], orientationY: c.orientation[1], orientationZ: c.orientation[2] });
            src.connect(p).connect(off.destination);
          }
          src.start();
          const out = await off.startRendering();
          const rms = (ch) => { const d = out.getChannelData(ch); let s = 0; const from = d.length >> 1; for (let i = from; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / (d.length - from)); };
          const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
          return { lDb: db(rms(0)), rDb: db(rms(1)) };
        };
        return { listener, panners, tone: await render('tone'), noise: await render('noise') };
      });
    }

    async function memory() {
      const { context, page } = await newPage();
      await openView(page);
      let cycles = 0;
      for (let i = 0; i < 10; i++) {
        if (i > 0) await openView(page, { goto: false });
        await waitMark(page, 'coarse', 60_000);
        const sound = page.locator('[data-testid="realhall-sound"]').or(page.getByRole('switch', { name: /sound/i })).first();
      await page.locator('[data-testid="realhall-canvas"]').first().focus().catch(() => {});
        if (await sound.count()) await sound.click().catch(() => {});
        await page.waitForTimeout(300);
        await close(page);
        cycles++;
      }
      await page.waitForTimeout(1500);
      const l = await page.evaluate(() => { window.gc?.(); return { ...window.__rh.live(), heap: performance.memory?.usedJSHeapSize }; });
      report.memory = { cycles, ...l };
      const pass = l.liveGl === 0 && l.openAudio === 0;
      add('Memory: 10 open/close cycles', 'no live WebGL context, no open AudioContext', `${cycles} cycles: ${l.gl} WebGL contexts created, ${l.liveGl} live; ${l.audio.length} AudioContexts, ${l.openAudio} open; workers alive ${l.workers}; JS heap ${l.heap ? `${(l.heap / 1048576).toFixed(1)} MB` : '–'}`, pass ? 'pass' : 'FAIL');
      if (!pass) bug('Memory (10 cycles)', `${l.liveGl} WebGL, ${l.openAudio} AudioContexts live`, 'dispose path misses renderer.forceContextLoss() or AudioContext.close() on some close route', OWNER_APP);
      await context.close();
    }
  } finally {
    await browser.close().catch(() => {});
    stack.stop();
    writeFileSync(`${outDir}/realhall-browser.json`, JSON.stringify(report, null, 2));
  }
}

/** The future show of a hall with a capture, with the most free seats. */
async function findShow(halls) {
  const ids = halls.map((h) => h.id).filter(Boolean);
  const db = new pg.Client({ connectionString: `${PG_BASE}/${perfConfig.database}` });
  await db.connect();
  try {
    const q = (where, args) => db.query(`select s.id, s.screen_id from shows s join show_seats ss on ss.show_id = s.id
      where ${where} and s.starts_at > now() + interval '2 hours' and ss.status = 'free' group by s.id order by count(*) desc, s.starts_at limit 1`, args);
    let rows = ids.length ? (await q('s.screen_id = any($1)', [ids])).rows : [];
    if (!rows.length && ids.length) rows = (await q("s.screen_id like any($1)", [ids.map((i) => `%${i}%`)])).rows;
    if (!rows.length) throw new Error(`no future show on a hall with a capture (${ids.join(', ') || 'none'}); the manifest screen id must match a seeded screens.id`);
    const layout = (await db.query('select l.data from shows s join layouts l on l.id = s.layout_id where s.id = $1', [rows[0].id])).rows[0]?.data;
    return { ...rows[0], layout: typeof layout === 'string' ? JSON.parse(layout) : layout };
  } finally { await db.end(); }
}

/** Seat keys grouped by row label, rows in seat-map order. */
function groupRows(keys) {
  const rows = new Map();
  for (const k of keys) { const row = k.match(/^[A-Z]+/)?.[0]; if (!row) continue; rows.set(row, [...(rows.get(row) ?? []), k]); }
  for (const [r, ks] of rows) rows.set(r, ks.sort((a, b) => Number(a.slice(r.length)) - Number(b.slice(r.length))));
  return rows;
}

/** Per-row floor heights from a manifest: { rowFloor: { A: 0 } } or [{ row: 'A', floor: 0 }] under any likely key. */
export function rowFloors(m) {
  if (!m) return null;
  const v = m.rowFloors ?? m.rowFloor ?? m.rowFloorHeights ?? m.floors ?? m.rows ?? m.alignment?.rowFloor ?? m.alignment?.rowFloors;
  if (!v) return null;
  if (Array.isArray(v)) {
    const out = {};
    for (const r of v) { const label = r.row ?? r.label ?? r.id; const fl = r.floor ?? r.floorHeight ?? r.y ?? r.height; if (label != null && Number.isFinite(fl)) out[label] = fl; }
    return Object.keys(out).length ? out : null;
  }
  return typeof v === 'object' ? v : null;
}

/** Screen corners (hall metres) from a manifest: screenCorners / screen.corners as [x,y,z] or {x,y,z}. */
export function screenCorners(m) {
  const c = m?.screenCorners ?? m?.screen?.corners ?? m?.alignment?.screenCorners;
  if (!Array.isArray(c) || c.length < 4) return null;
  return c.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1], z: p[2] } : p));
}

/** Mean Rec. 709 luma (0–255) of a PNG, over the lower part of the image or outside a masked rectangle (CSS px). */
export function luminance(buf, region) {
  const png = PNG.sync.read(buf);
  const { width: w, height: h, data } = png;
  const dpr = w / (region.cssWidth ?? w);
  let sum = 0; let n = 0;
  for (let y = 0; y < h; y += 2) {
    if (region.lower && y < h * (1 - region.lower)) continue;
    for (let x = 0; x < w; x += 2) {
      if (region.mask) { const cx = x / dpr; const cy = y / dpr; const m = region.mask; if (cx >= m.x0 - 4 && cx <= m.x1 + 4 && cy >= m.y0 - 4 && cy <= m.y1 + 4) continue; }
      const i = (y * w + x) * 4;
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]; n++;
    }
  }
  return n ? sum / n : NaN;
}

/** Mean R / mean G over 9×9 px patches around projected points (CSS px relative to the canvas). */
export function rgRatio(buf, points, cssWidth) {
  const png = PNG.sync.read(buf);
  const { width: w, height: h, data } = png;
  const dpr = w / (cssWidth ?? w);
  let r = 0; let g = 0;
  for (const p of points) {
    const px = Math.round(p.x * dpr); const py = Math.round(p.y * dpr);
    for (let y = py - 4; y <= py + 4; y++) for (let x = px - 4; x <= px + 4; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = (y * w + x) * 4; r += data[i]; g += data[i + 1];
    }
  }
  return (r + 1) / (g + 1);
}
