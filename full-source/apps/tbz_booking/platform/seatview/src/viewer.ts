// Browser runtime for the 3D view from a seat: WebGL renderer, one or two seat cameras (compare mode uses
// scissor viewports on a single canvas), demo trailer or video on the screen, look-around and sound.
// Loaded lazily by the app (dynamic import), so three.js never weighs on the first page load.
import * as THREE from 'three';
import { checkWebGL, isAppleMobileBrowser, openWebGL, watchContextLoss } from './webgl.ts';
import type { Layout } from '@tbz/shared';
import { buildAuditorium, type Auditorium } from './scene.ts';
import { drawTrailerFrame, trailerLight, type TrailerTitles } from './trailer.ts';
import { eyePosition, findSeat, hallBox, lookAngles, screenCentre, verticalFov, type Vec3 } from './geometry.ts';

export interface ViewerOptions {
  canvas: HTMLCanvasElement;
  layout: Layout;
  taken: ReadonlySet<string>;
  mine: ReadonlySet<string>;
  titles: TrailerTitles;
  trailerUrl?: string | null;
  /** Skip the fly-in and other camera motion (prefers-reduced-motion). */
  reducedMotion?: boolean;
  onError?(error: Error): void;
}

export interface ViewerStats { fps: number; frames: number; lit: number[]; drawCalls: number; triangles: number }

export interface SeatViewer {
  /** One key for a single view, two keys for side-by-side compare. */
  setSeats(keys: string[]): void;
  /** Adds to the look-around offset, in degrees. */
  look(dYaw: number, dPitch: number): void;
  resetLook(): void;
  /** Synchronous, so the app can call it inside the tap that switches sound on (iOS Safari). */
  setSound(on: boolean): void;
  setTaken(taken: ReadonlySet<string>): void;
  stats(): ViewerStats;
  dispose(): void;
}

export class WebGLUnavailableError extends Error {
  constructor() { super('WebGL is not available in this browser.'); }
}

type CamState = { key: string; from: Vec3; to: Vec3; start: number; duration: number };

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const RAD = Math.PI / 180;

/** True on phones and tablets (touch-first or a small screen): cheaper rendering settings apply. */
function isSmallDevice(): boolean {
  const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
  const shortSide = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight);
  return coarse || shortSide < 768;
}

/** Highest device pixel ratio the renderer uses (M-6): 1.5 on desktop, 1.25 on phones. */
export const MAX_PIXEL_RATIO = { desktop: 1.5, mobile: 1.25 } as const;
/** Demo trailer canvas width in pixels and redraw rate (M-6). */
export const TRAILER_WIDTH = { desktop: 768, mobile: 512 } as const;
export const TRAILER_FPS = 24;

/** Pixel sampling (data-lit, stats().lit) costs a GPU readback, so it runs only when a test sets window.__tbzStats. */
const statsEnabled = () => !!(window as unknown as { __tbzStats?: boolean }).__tbzStats;

export function createSeatViewer(opts: ViewerOptions): SeatViewer {
  const { canvas, layout } = opts;
  const small = isSmallDevice();
  const appleMobile = isAppleMobileBrowser(navigator);
  const gl = openWebGL(canvas, { antialias: !small, alpha: false, powerPreference: 'default' });
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: !small });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, appleMobile ? 1 : small ? MAX_PIXEL_RATIO.mobile : MAX_PIXEL_RATIO.desktop));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setScissorTest(true);

  // ---- Screen picture: <video> when the film has a trailer file, otherwise the generated demo trailer.
  const pictureCanvas = document.createElement('canvas');
  const ratio = layout.screen.width / layout.screen.height;
  const pictureWidth = small ? TRAILER_WIDTH.mobile : TRAILER_WIDTH.desktop;
  pictureCanvas.width = pictureWidth;
  pictureCanvas.height = Math.round(pictureWidth / ratio);
  const ctx2d = pictureCanvas.getContext('2d');
  const demoTexture = new THREE.CanvasTexture(pictureCanvas);
  demoTexture.colorSpace = THREE.SRGBColorSpace;
  demoTexture.anisotropy = 4;
  let video: HTMLVideoElement | null = null;
  let videoTexture: THREE.VideoTexture | null = null;
  let soundOn = false;
  let disposed = false;
  const sampler = document.createElement('canvas');
  sampler.width = sampler.height = 4;
  const samplerCtx = sampler.getContext('2d', { willReadFrequently: true });

  let hall: Auditorium = buildAuditorium({ layout, taken: opts.taken, mine: opts.mine, screenTexture: demoTexture });

  /** Stops and unloads the trailer video; the generated demo trailer takes the screen again (L-9). */
  function dropVideo() {
    const v = video;
    if (!v) return;
    video = null;
    v.removeEventListener('playing', onVideoPlaying);
    v.removeEventListener('error', onVideoError);
    v.pause();
    v.removeAttribute('src');
    v.load();
    if (videoTexture) {
      if (!disposed) hall.setScreenTexture(demoTexture);
      videoTexture.dispose();
      videoTexture = null;
    }
  }
  function onVideoPlaying() {
    if (!video || videoTexture) return;
    videoTexture = new THREE.VideoTexture(video);
    videoTexture.colorSpace = THREE.SRGBColorSpace;
    hall.setScreenTexture(videoTexture);
    // The film's own sound replaces the generated pad.
    if (soundOn) { stopPad(); video.muted = false; }
  }
  // Autoplay can be refused or the file can be missing: clean up and keep the generated demo trailer (L-9).
  function onVideoError() {
    const wasOn = soundOn && !!videoTexture;
    dropVideo();
    if (wasOn) startPad();
  }
  if (opts.trailerUrl) {
    video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.addEventListener('playing', onVideoPlaying);
    video.addEventListener('error', onVideoError);
    video.src = opts.trailerUrl;
    video.play().catch(() => {});
  }

  const box = hallBox(layout);
  const centre = screenCentre(layout);
  const entrance: Vec3 = { x: 0, y: box.height - 0.9, z: box.depth - 0.4 };
  const cams: THREE.PerspectiveCamera[] = [new THREE.PerspectiveCamera(60, 1, 0.05, 300), new THREE.PerspectiveCamera(60, 1, 0.05, 300)];
  for (const c of cams) c.rotation.order = 'YXZ';
  let states: CamState[] = [];
  let lookYaw = 0;
  let lookPitch = 0;
  const reduced = !!opts.reducedMotion;

  const eyeOf = (key: string): Vec3 | null => {
    const ref = findSeat(layout, key);
    return ref ? eyePosition(ref.row, ref.seat) : null;
  };

  function setSeats(keys: string[]) {
    const now = performance.now();
    const next: CamState[] = [];
    keys.slice(0, 2).forEach((key, i) => {
      const to = eyeOf(key);
      if (!to) return;
      const prev = states[i];
      const current = prev ? positionOf(prev, now) : entrance;
      if (prev && prev.key === key) { next.push(prev); return; }
      next.push({ key, from: reduced ? to : current, to, start: now, duration: reduced ? 0 : prev ? 900 : 1800 });
    });
    states = next;
    hall.hidePeopleAt(states.map((st) => st.key));
    lookYaw = 0;
    lookPitch = 0;
  }

  function positionOf(s: CamState, now: number): Vec3 {
    if (s.duration <= 0) return s.to;
    return lerp(s.from, s.to, easeInOut(Math.min(1, (now - s.start) / s.duration)));
  }

  // ---- Look around by dragging (pointer) — keyboard arrows are wired by the app through look().
  let drag: { x: number; y: number; id: number } | null = null;
  const onDown = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture?.(e.pointerId); };
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const scale = 70 / Math.max(200, canvas.clientWidth);
    look(-(e.clientX - drag.x) * scale, (e.clientY - drag.y) * scale);
    drag = { ...drag, x: e.clientX, y: e.clientY };
  };
  const onUp = () => { drag = null; };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  const onDblClick = () => resetLook();
  canvas.addEventListener('dblclick', onDblClick);

  function look(dYaw: number, dPitch: number) {
    lookYaw = Math.max(-75, Math.min(75, lookYaw + dYaw));
    lookPitch = Math.max(-40, Math.min(40, lookPitch + dPitch));
  }
  function resetLook() { lookYaw = 0; lookPitch = 0; }

  // ---- Sound: unmute the video, or play a generated cinematic pad for the demo trailer.
  // Everything here is synchronous: the AudioContext is created inside the customer's tap (iOS Safari), and a mute
  // or close straight after always finds the context to stop. Two quick taps never create two contexts (M-5).
  type Pad = { ctx: AudioContext; nodes: AudioScheduledSourceNode[]; all: AudioNode[] };
  let audio: Pad | null = null;
  function stopPad() {
    const a = audio;
    if (!a) return;
    audio = null;
    for (const n of a.nodes) { try { n.stop(); } catch { /* already stopped */ } }
    for (const n of a.all) { try { n.disconnect(); } catch { /* already disconnected */ } }
    a.ctx.close().catch(() => {});
  }
  function setSound(on: boolean) {
    soundOn = on && !disposed;
    if (video) video.muted = !soundOn || !videoTexture;
    if (soundOn && !videoTexture) startPad();
    else stopPad();
  }
  function startPad() {
    if (audio || disposed) return;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const actx = new AC();
    const gain = actx.createGain();
    gain.gain.value = 0;
    const filter = actx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    filter.connect(gain).connect(actx.destination);
    const nodes: AudioScheduledSourceNode[] = [];
    const all: AudioNode[] = [gain, filter];
    for (const [freq, type, level] of [[55, 'sawtooth', 0.18], [82.4, 'sawtooth', 0.12], [110.6, 'triangle', 0.1], [164.8, 'sine', 0.06]] as const) {
      const o = actx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = (Math.random() - 0.5) * 12;
      const g = actx.createGain();
      g.gain.value = level;
      o.connect(g).connect(filter);
      o.start();
      nodes.push(o);
      all.push(o, g);
    }
    const lfo = actx.createOscillator();
    const lfoGain = actx.createGain();
    lfo.frequency.value = 0.12;
    lfoGain.gain.value = 350;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    nodes.push(lfo);
    all.push(lfo, lfoGain);
    gain.gain.setTargetAtTime(0.35, actx.currentTime, 0.6);
    audio = { ctx: actx, nodes, all };
    actx.resume().catch(() => {});
  }

  // ---- Render loop. Stops while the tab is hidden (no frames, video paused, sound suspended) and resumes on return.
  let raf = 0;
  let frames = 0;
  let fps = 0;
  let fpsFrames = 0;
  let fpsSince = performance.now();
  let lastPicture = -1;
  let lastSample = 0;
  let lit: number[] = [];
  const started = performance.now();
  const pixel = new Uint8Array(4 * 24 * 24);

  function sampleLit(x: number, y: number, w: number, h: number): number {
    // Reads a 24×24 block at the centre of a view straight after drawing it. Used by tests and stats only.
    const bx = Math.max(0, Math.round(x + w / 2 - 12));
    const by = Math.max(0, Math.round(y + h / 2 - 12));
    gl!.readPixels(bx, by, 24, 24, gl!.RGBA, gl!.UNSIGNED_BYTE, pixel);
    let on = 0;
    for (let i = 0; i < pixel.length; i += 4) if (pixel[i] + pixel[i + 1] + pixel[i + 2] > 30) on++;
    return on / (24 * 24);
  }

  let failed = false;
  function failRender(error: unknown) {
    if (disposed || failed) return;
    failed = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    const detail = error instanceof Error ? error : new Error(String(error));
    if (opts.onError) opts.onError(detail); else console.error(detail);
  }
  const stopWatchingContext = watchContextLoss(canvas, failRender);
  function frame(now: number) {
    try { drawFrame(now); } catch (error) { failRender(error); }
  }
  function drawFrame(now: number) {
    raf = 0;
    if (disposed || failed || document.hidden) return; // onVisibility starts the loop again
    raf = requestAnimationFrame(frame);
    const t = (now - started) / 1000;

    // Picture: redraw the demo trailer at TRAILER_FPS.
    let light = trailerLight(t);
    if (videoTexture && video && samplerCtx && now - lastSample > 250) {
      lastSample = now;
      try {
        samplerCtx.drawImage(video, 0, 0, 4, 4);
        const d = samplerCtx.getImageData(0, 0, 4, 4).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        const n = (d.length / 4) * 255;
        light = { color: [r / n, g / n, b / n], brightness: Math.min(1, (r + g + b) / (3 * n) * 1.6) };
      } catch { /* cross-origin video without CORS: keep the demo light */ }
    }
    if (!videoTexture && ctx2d && now - lastPicture >= 1000 / TRAILER_FPS - 2) {
      drawTrailerFrame(ctx2d as unknown as Parameters<typeof drawTrailerFrame>[0], t, opts.titles, { glow: !small });
      demoTexture.needsUpdate = true;
      lastPicture = now;
    }
    hall.setPictureLight(light.color[0], light.color[1], light.color[2], light.brightness);

    // Size and split.
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.round(w * pr) || canvas.height !== Math.round(h * pr)) renderer.setSize(w, h, false);
    const n = Math.max(1, states.length);
    const sideBySide = w >= h;
    const sampleNow = (now - fpsSince >= 1000 || frames < 3) && statsEnabled();
    const litNow: number[] = [];
    for (let i = 0; i < n; i++) {
      const vw = sideBySide ? w / n : w;
      const vh = sideBySide ? h : h / n;
      const vx = sideBySide ? i * vw : 0;
      const vy = sideBySide ? 0 : (n - 1 - i) * vh; // first seat on top when stacked
      renderer.setViewport(vx, vy, vw, vh);
      renderer.setScissor(vx, vy, vw, vh);
      const cam = cams[i];
      const s = states[i];
      const eye = s ? positionOf(s, now) : entrance;
      cam.aspect = vw / vh;
      cam.fov = verticalFov(cam.aspect);
      cam.updateProjectionMatrix();
      cam.position.set(eye.x, eye.y, eye.z);
      const base = lookAngles(eye, centre);
      const breathe = reduced ? 0 : Math.sin(t * 0.6 + i) * 0.15; // tiny head movement so it feels alive
      cam.rotation.set((base.pitch + lookPitch + breathe * 0.3) * RAD, -(base.yaw + lookYaw + breathe) * RAD, 0);
      renderer.render(hall.scene, cam);
      if (frames === 0) checkWebGL(gl);
      if (sampleNow) litNow.push(sampleLit(vx * pr, vy * pr, vw * pr, vh * pr));
    }
    if (litNow.length) lit = litNow;
    frames++;
    fpsFrames++;
    if (now - fpsSince >= 1000) {
      fps = Math.round((fpsFrames * 1000) / (now - fpsSince));
      fpsFrames = 0;
      fpsSince = now;
      canvas.dataset.fps = String(fps);
      if (lit.length) canvas.dataset.lit = lit.map((l) => l.toFixed(2)).join(',');
    }
    canvas.dataset.frames = String(frames);
  }
  raf = requestAnimationFrame(frame);

  function onVisibility() {
    if (disposed || failed) return;
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (video && !video.paused) video.pause();
      audio?.ctx.suspend().catch(() => {});
      return;
    }
    if (video) video.play().catch(() => {});
    audio?.ctx.resume().catch(() => {});
    fpsFrames = 0;
    fpsSince = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', onVisibility);

  return {
    setSeats,
    look,
    resetLook,
    setSound,
    setTaken(taken) {
      const next = buildAuditorium({ layout, taken, mine: opts.mine, screenTexture: videoTexture ?? demoTexture });
      hall.dispose();
      hall = next;
      hall.hidePeopleAt(states.map((st) => st.key));
    },
    stats: () => ({ fps, frames, lit, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose() {
      if (disposed) return;
      setSound(false);
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('dblclick', onDblClick);
      stopWatchingContext();
      dropVideo();
      demoTexture.dispose();
      hall.dispose();
      renderer.dispose();
      // Release the WebGL context now instead of at garbage collection (iOS Safari limits live contexts) (L-7).
      renderer.forceContextLoss();
    },
  };
}

// The Real Hall view (captured splat, dark room, spatial sound, gyroscope) shares this lazily loaded chunk and its
// copy of three.js (platform/docs/REAL-HALL-VIEW.md).
export { createRealHallViewer, RealHallUnavailableError, type RealHallViewer, type RealHallState, type Stage } from './realhall/viewer.ts';
