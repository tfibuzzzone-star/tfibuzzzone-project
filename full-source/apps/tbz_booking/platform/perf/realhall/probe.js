// RH-06 · Page-side probe for the Real Hall View harness, added with page.addInitScript() before any app code runs.
// It observes the viewer from the outside (no product code is changed):
//   - WebGL contexts created / lost (a disposed three.js renderer calls forceContextLoss → webglcontextlost);
//   - every AudioContext created, and every PannerNode with its context (for the offline HRTF replay);
//   - Workers created / terminated (splat decoding runs in a Web Worker);
//   - the first time each loading phase is seen (still image shown, coarse, full), timed from __rh.t0;
//   - a requestAnimationFrame timestamp log for the frame-rate sample.
// The viewer's own hooks live at window.__tbzTest (agreed test contract, see docs/TESTING.md → Real Hall View);
// __rh.hall() finds them under the names the app uses and __rh.state() normalises what they report.
/* eslint-disable no-undef */
(() => {
  if (window.__rh) return;
  const rh = {
    t0: null, marks: {}, gl: 0, glLost: 0, audio: [], panners: [], workers: { created: 0, terminated: 0 }, frameLog: null,
    phaseSeen: {},
  };
  window.__rh = rh;

  // ---- WebGL contexts.
  const seen = new WeakSet();
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = getContext.call(this, type, ...rest);
    if (ctx && /webgl/.test(type) && !seen.has(ctx)) {
      seen.add(ctx);
      rh.gl++;
      this.addEventListener('webglcontextlost', () => { rh.glLost++; }, { once: true });
    }
    return ctx;
  };
  if (window.OffscreenCanvas) {
    const ogc = OffscreenCanvas.prototype.getContext;
    OffscreenCanvas.prototype.getContext = function (type, ...rest) {
      const ctx = ogc.call(this, type, ...rest);
      if (ctx && /webgl/.test(type) && !seen.has(ctx)) {
        seen.add(ctx);
        rh.gl++;
        this.addEventListener?.('webglcontextlost', () => { rh.glLost++; }, { once: true });
      }
      return ctx;
    };
  }

  // ---- Audio: every context and every panner (created by factory method or constructor).
  for (const name of ['AudioContext', 'webkitAudioContext']) {
    const AC = window[name];
    if (!AC) continue;
    const Wrapped = class extends AC {
      constructor(...args) { super(...args); rh.audio.push(this); }
    };
    window[name] = Wrapped;
  }
  const BAC = window.BaseAudioContext;
  if (BAC) {
    const createPanner = BAC.prototype.createPanner;
    BAC.prototype.createPanner = function (...a) {
      const p = createPanner.apply(this, a);
      if (!(this instanceof OfflineAudioContext)) rh.panners.push(p);
      return p;
    };
  }
  if (window.PannerNode) {
    const PN = window.PannerNode;
    window.PannerNode = class extends PN {
      constructor(ctx, opts) { super(ctx, opts); if (!(ctx instanceof OfflineAudioContext)) rh.panners.push(this); }
    };
  }

  // ---- Nodes that feed a live destination (for tapping what the listener actually hears).
  rh.toDest = [];
  if (window.AudioNode) {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...rest) {
      if (dest instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext)) rh.toDest.push(this);
      return connect.call(this, dest, ...rest);
    };
  }
  /** RMS (dB) of the left and right live output over `ms`, via analysers on every node that feeds the destination. */
  rh.tapLive = (ms = 1500) => new Promise((resolve) => {
    const nodes = rh.toDest.filter((n) => n.context.state !== 'closed');
    if (!nodes.length) return resolve(null);
    const ctx = nodes[0].context;
    const split = ctx.createChannelSplitter(2);
    const an = [ctx.createAnalyser(), ctx.createAnalyser()];
    an.forEach((a, i) => { a.fftSize = 2048; split.connect(a, i); });
    for (const n of nodes) if (n.context === ctx) AudioNode.prototype.connect.call(n, split);
    const buf = new Float32Array(2048); const acc = [0, 0]; let count = 0;
    const end = performance.now() + ms;
    const tick = () => {
      an.forEach((a, i) => { a.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; acc[i] += s / buf.length; });
      count++;
      if (performance.now() < end) return setTimeout(tick, 40);
      for (const n of nodes) try { n.disconnect(split); } catch {}
      const db = (x) => 10 * Math.log10(Math.max(x / count, 1e-18));
      resolve({ lDb: db(acc[0]), rDb: db(acc[1]), state: ctx.state });
    };
    tick();
  });

  // ---- Workers.
  if (window.Worker) {
    const W = window.Worker;
    window.Worker = class extends W {
      constructor(...a) { super(...a); rh.workers.created++; this.__rhDone = false; }
      terminate() { if (!this.__rhDone) { this.__rhDone = true; rh.workers.terminated++; } return super.terminate(); }
    };
  }

  // ---- Hooks: find the viewer's test API, normalise its state.
  rh.hall = () => {
    const t = window.__tbzTest;
    if (!t) return null;
    return t.realHall ?? t.realhall ?? t.hall ?? (typeof t.state === 'function' ? t : null);
  };
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  rh.state = () => {
    const h = rh.hall();
    if (!h) return null;
    const s = typeof h.state === 'function' ? h.state() : typeof h.getState === 'function' ? h.getState() : h;
    if (!s) return null;
    const cam = s.camera ?? {};
    const pos = Array.isArray(cam.position) ? { x: cam.position[0], y: cam.position[1], z: cam.position[2] } : (cam.position ?? cam);
    return {
      raw: s,
      open: s.open ?? true,
      phase: s.phase ?? s.stage ?? s.level ?? null,
      seat: s.seat ?? s.seatKey ?? s.seatId ?? null,
      frames: num(s.frames) ?? num(s.frame) ?? 0,
      cam: { x: num(pos.x), y: num(pos.y), z: num(pos.z), yaw: num(cam.yaw) ?? num(cam.yawDeg) ?? num(s.yaw), pitch: num(cam.pitch) ?? num(cam.pitchDeg) ?? num(s.pitch) },
      gyro: typeof s.gyro === 'object' ? !!(s.gyro?.enabled ?? s.gyro?.on) : !!s.gyro,
      lightsUp: !!(s.lightsUp ?? s.lights === 'up'),
      marks: s.marks ?? s.timings ?? null,
    };
  };

  // ---- Phase watcher: first time each phase is seen after __rh.t0, checked every animation frame and on DOM change.
  const stillSelector = '[data-testid="realhall-still"]';
  const watch = () => {
    if (rh.t0 == null) return;
    const now = performance.now();
    if (rh.marks.still == null) {
      const img = document.querySelector(stillSelector);
      const shown = img && (img.tagName !== 'IMG' || (img.complete && img.naturalWidth > 0)) && img.getBoundingClientRect().width > 0;
      if (shown) rh.marks.still = now - rh.t0;
    }
    const s = rh.state();
    if (s?.phase && rh.phaseSeen[s.phase] == null) rh.phaseSeen[s.phase] = { at: now - rh.t0, frames: s.frames };
    // "Interactive" = the coarse (or full) splat has been drawn: a frame rendered after the phase switched.
    for (const p of ['coarse', 'detail', 'full']) {
      const seenP = rh.phaseSeen[p];
      if (seenP && rh.marks[p] == null && s.frames > seenP.frames) rh.marks[p] = now - rh.t0;
    }
    if (rh.marks.full != null && rh.marks.coarse == null) rh.marks.coarse = rh.marks.full; // went straight to full
  };
  const loop = (ts) => {
    watch();
    if (rh.frameLog) rh.frameLog.push(ts);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  new MutationObserver(watch).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style', 'class'] });
  document.addEventListener('load', watch, true);
  rh.start = () => { rh.t0 = performance.now(); rh.marks = {}; rh.phaseSeen = {}; };
  rh.live = () => ({
    liveGl: rh.gl - rh.glLost, gl: rh.gl,
    audio: rh.audio.map((a) => a.state), openAudio: rh.audio.filter((a) => a.state !== 'closed').length,
    workers: rh.workers.created - rh.workers.terminated,
    media: [...document.querySelectorAll('video,audio')].filter((m) => !m.paused).length,
  });
})();
