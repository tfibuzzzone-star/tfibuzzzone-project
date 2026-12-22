// Spatial audio for the Real Hall view (platform/docs/REAL-HALL-VIEW.md section 4).
// The same graph builder runs live (AudioContext, after a tap) and offline (OfflineAudioContext, in tests), so the
// measured left/right gain difference is the one customers hear. No DOM access at import time.
import type { ScreenQuad, Vec3Tuple } from './manifest.ts';
import { forwardVector, upVector } from './ergonomics.ts';
import type { Vec3 } from '../geometry.ts';

/** A screen wider than this (width / height) is "long": three panners at its left, centre and right thirds. */
export const WIDE_SCREEN_RATIO = 2.0;
export const REVERB_WET = 0.1;

/** Where the sound sources sit: the screen centre, plus the left and right thirds of a wide screen. */
export function pannerPositions(q: ScreenQuad): { name: 'left' | 'centre' | 'right'; position: Vec3Tuple }[] {
  const at = (u: number): Vec3Tuple => [0, 1, 2].map((k) => q.centre[k] + q.right[k] * u) as Vec3Tuple;
  if (q.width / q.height < WIDE_SCREEN_RATIO) return [{ name: 'centre', position: q.centre }];
  const third = q.width / 3;
  return [
    { name: 'left', position: at(-third) },
    { name: 'centre', position: q.centre },
    { name: 'right', position: at(third) },
  ];
}

/** Reverberation time (s) of a small hall from its volume (m³): 0.45 s for a 300 m³ room up to 1.1 s. */
export function reverbSeconds(volume: number): number {
  return Math.max(0.45, Math.min(1.1, 0.35 + volume / 6000));
}

/** Deterministic noise in [-1, 1). */
function noise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return (s / 4294967296) * 2 - 1;
  };
}

/**
 * Generated small-hall impulse response: decorrelated stereo noise with an exponential decay (−60 dB at RT60),
 * a 12 ms pre-delay and darker late tail. Returns [left, right].
 */
export function hallImpulse(sampleRate: number, rt60: number): [Float32Array, Float32Array] {
  const length = Math.round(sampleRate * Math.min(1.6, rt60 * 1.2));
  const pre = Math.round(sampleRate * 0.012);
  const out: [Float32Array, Float32Array] = [new Float32Array(length), new Float32Array(length)];
  for (let ch = 0; ch < 2; ch++) {
    const rnd = noise(ch === 0 ? 0x9e3779b9 : 0x7f4a7c15);
    let low = 0;
    for (let i = pre; i < length; i++) {
      const t = (i - pre) / sampleRate;
      const env = Math.pow(10, (-3 * t) / rt60); // −60 dB at rt60
      low += (rnd() - low) * (0.6 - 0.4 * Math.min(1, t / rt60)); // more high-frequency loss later on
      out[ch][i] = low * env;
    }
  }
  // Normalise the energy so the wet level does not depend on the hall size.
  let e = 0;
  for (const c of out) for (let i = 0; i < c.length; i++) e += c[i] * c[i];
  const k = 1 / Math.sqrt(e / 2 || 1);
  for (const c of out) for (let i = 0; i < c.length; i++) c[i] *= k;
  return out;
}

export interface HallAudio {
  input: AudioNode;
  panners: PannerNode[];
  nodes: AudioNode[];
  /** Moves the listener to the eye and points it along the head direction (degrees). */
  setListener(eye: Vec3, yaw: number, pitch: number, when?: number): void;
}

function setParam(p: AudioParam | undefined, v: number, when: number) {
  if (!p) return false;
  if (when > 0) p.setValueAtTime(v, when); else p.value = v;
  return true;
}

/**
 * Builds input → splitter → (left/centre/right HRTF panners at the screen) → dry + convolution reverb → destination.
 * A stereo input feeds its left channel to the left panner and its right channel to the right one; the centre gets both.
 */
export function buildHallAudio(ctx: BaseAudioContext, q: ScreenQuad, volume: number, destination: AudioNode = ctx.destination): HallAudio {
  const input = ctx.createGain();
  input.channelCount = 2;
  input.channelCountMode = 'explicit';
  const splitter = ctx.createChannelSplitter(2);
  input.connect(splitter);
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  wet.gain.value = REVERB_WET;
  const convolver = ctx.createConvolver();
  convolver.normalize = false;
  const [l, r] = hallImpulse(ctx.sampleRate, reverbSeconds(volume));
  const ir = ctx.createBuffer(2, l.length, ctx.sampleRate);
  ir.copyToChannel(l as Float32Array<ArrayBuffer>, 0);
  ir.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
  convolver.buffer = ir;
  dry.connect(destination);
  convolver.connect(wet).connect(destination);
  const nodes: AudioNode[] = [input, splitter, dry, wet, convolver];
  const sources = pannerPositions(q);
  const panners: PannerNode[] = [];
  const level = 1 / Math.sqrt(sources.length);
  for (const s of sources) {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 4;
    p.rolloffFactor = 0.6;
    if (!setParam(p.positionX, s.position[0], 0)) p.setPosition(s.position[0], s.position[1], s.position[2]);
    else { p.positionY.value = s.position[1]; p.positionZ.value = s.position[2]; }
    // The screen faces the seats.
    if (p.orientationX) { p.orientationX.value = q.normal[0]; p.orientationY.value = q.normal[1]; p.orientationZ.value = q.normal[2]; }
    const g = ctx.createGain();
    g.gain.value = level;
    if (s.name === 'left') splitter.connect(g, 0);
    else if (s.name === 'right') splitter.connect(g, 1);
    else { splitter.connect(g, 0); splitter.connect(g, 1); g.gain.value = level * 0.5; }
    g.connect(p);
    p.connect(dry);
    p.connect(convolver);
    panners.push(p);
    nodes.push(g, p);
  }
  return {
    input,
    panners,
    nodes,
    setListener(eye, yaw, pitch, when = 0) {
      const L = ctx.listener;
      const f = forwardVector(yaw, pitch);
      const u = upVector(yaw, pitch);
      if (L.positionX) {
        setParam(L.positionX, eye.x, when); setParam(L.positionY, eye.y, when); setParam(L.positionZ, eye.z, when);
        setParam(L.forwardX, f.x, when); setParam(L.forwardY, f.y, when); setParam(L.forwardZ, f.z, when);
        setParam(L.upX, u.x, when); setParam(L.upY, u.y, when); setParam(L.upZ, u.z, when);
      } else {
        L.setPosition(eye.x, eye.y, eye.z);
        L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
      }
    },
  };
}

/** RMS level in dB of a channel. */
export function rmsDb(data: Float32Array): number {
  let s = 0;
  for (let i = 0; i < data.length; i++) s += data[i] * data[i];
  return 10 * Math.log10(s / Math.max(1, data.length) + 1e-20);
}

/**
 * Renders 1 s of band-limited noise from the screen through the hall graph with the listener at `eye`, turned
 * `yaw` degrees from facing the screen, in an OfflineAudioContext. Returns the left and right RMS in dB (section 7:
 * turning 90° right must make the left ear ≥ 6 dB louder).
 */
export async function measureTurn(OAC: typeof OfflineAudioContext, q: ScreenQuad, volume: number, eye: Vec3, yaw: number, pitch = 0): Promise<{ left: number; right: number; difference: number }> {
  const rate = 44100;
  const ctx = new OAC(2, rate, rate);
  const graph = buildHallAudio(ctx, q, volume);
  graph.setListener(eye, yaw, pitch);
  const buf = ctx.createBuffer(2, rate, rate);
  const rnd = noise(12345);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < d.length; i++) { y += (rnd() - y) * 0.3; d[i] = y * 0.5; }
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(graph.input);
  src.start();
  const out = await ctx.startRendering();
  const left = rmsDb(out.getChannelData(0));
  const right = rmsDb(out.getChannelData(1));
  return { left, right, difference: left - right };
}
