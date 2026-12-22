// Original animated "demo trailer" drawn on a 2D canvas, used as the screen picture until real trailers have rights.
// A 16-second loop: studio ident with an anamorphic flare, Telugu and English title reveal with light rays,
// fast colour cuts with a skyline and tagline, end card. Everything is generated: no images, no third-party footage.
// The drawing works on any CanvasRenderingContext2D-like object; `trailerLight` is pure and used by tests.

export interface TrailerTitles { en: string; te?: string | null }

export const TRAILER_LENGTH = 16;

type RGB = [number, number, number];
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, a = 1) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

const GOLD: RGB = [0.83, 0.69, 0.22];
const EMBER: RGB = [1, 0.45, 0.12];
const CRIMSON: RGB = [0.55, 0.05, 0.1];
const TEAL: RGB = [0.05, 0.55, 0.6];
const DUSK: RGB = [0.18, 0.12, 0.35];

function scene(time: number): { phase: 0 | 1 | 2 | 3; local: number } {
  const t = ((time % TRAILER_LENGTH) + TRAILER_LENGTH) % TRAILER_LENGTH;
  if (t < 3) return { phase: 0, local: t / 3 };
  if (t < 8) return { phase: 1, local: (t - 3) / 5 };
  if (t < 12) return { phase: 2, local: (t - 8) / 4 };
  return { phase: 3, local: (t - 12) / 4 };
}

/** Average colour (0–1) and brightness (0–1) of the picture at a time: drives the light the screen throws into the hall. */
export function trailerLight(time: number): { color: RGB; brightness: number } {
  const { phase, local } = scene(time);
  if (phase === 0) {
    const sweep = Math.sin(Math.PI * clamp01((local - 0.15) / 0.6));
    return { color: mix([0.6, 0.6, 0.7], GOLD, local), brightness: 0.08 + sweep * 0.35 };
  }
  if (phase === 1) return { color: mix(CRIMSON, EMBER, ease(local)), brightness: 0.35 + 0.35 * ease(local) };
  if (phase === 2) {
    const cut = Math.floor(local * 8) % 2;
    return { color: cut ? TEAL : EMBER, brightness: 0.55 + 0.1 * Math.sin(local * 40) };
  }
  const fade = local > 0.85 ? 1 - (local - 0.85) / 0.15 : 1;
  return { color: mix(DUSK, GOLD, 0.4), brightness: 0.4 * fade };
}

// Deterministic pseudo-random numbers so every frame of the loop is identical on every device.
function rand(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export interface Ctx2D {
  canvas: { width: number; height: number };
  fillStyle: unknown; strokeStyle: unknown; globalAlpha: number; globalCompositeOperation: string;
  font: string; textAlign: string; textBaseline: string; lineWidth: number; shadowBlur: number; shadowColor: string;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  beginPath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; closePath(): void; fill(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  save(): void; restore(): void; translate(x: number, y: number): void; scale(x: number, y: number): void; rotate(a: number): void;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): { addColorStop(o: number, c: string): void };
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): { addColorStop(o: number, c: string): void };
}

const LATIN = '"Inter_900Black", "Inter_800ExtraBold", "Helvetica Neue", Arial, sans-serif';
const LATIN_BODY = '"Inter_600SemiBold", "Helvetica Neue", Arial, sans-serif';
const TELUGU = '"NotoSansTelugu_900Black", "NotoSansTelugu_700Bold", "Noto Sans Telugu", "Nirmala UI", sans-serif';

function flare(ctx: Ctx2D, x: number, y: number, w: number, strength: number, color: RGB) {
  const g = ctx.createLinearGradient(x - w, y, x + w, y);
  g.addColorStop(0, css(color, 0));
  g.addColorStop(0.5, css([1, 1, 1], strength));
  g.addColorStop(1, css(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - w, y - 2, w * 2, 4);
  const r = ctx.createRadialGradient(x, y, 0, x, y, w * 0.18);
  r.addColorStop(0, css([1, 1, 1], strength));
  r.addColorStop(1, css(color, 0));
  ctx.fillStyle = r;
  ctx.fillRect(x - w * 0.18, y - w * 0.18, w * 0.36, w * 0.36);
}

function particles(ctx: Ctx2D, w: number, h: number, time: number, color: RGB, count: number) {
  for (let i = 0; i < count; i++) {
    const speed = 0.02 + rand(i) * 0.06;
    const px = (rand(i + 99) * w + Math.sin(time * 0.7 + i) * 12) % w;
    const py = h - ((rand(i + 7) * h + time * speed * h) % h);
    const size = 0.6 + rand(i + 3) * 2.2;
    ctx.globalAlpha = 0.25 + 0.6 * rand(i + 5) * (0.5 + 0.5 * Math.sin(time * 3 + i));
    ctx.fillStyle = css(color);
    ctx.fillRect(px, py, size, size);
  }
  ctx.globalAlpha = 1;
}

function rays(ctx: Ctx2D, cx: number, cy: number, radius: number, time: number, color: RGB, alpha: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(time * 0.08);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const spread = 0.05 + rand(i) * 0.05;
    ctx.fillStyle = css(color, alpha * (0.35 + 0.65 * rand(i + 40)));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a - spread) * radius, Math.sin(a - spread) * radius);
    ctx.lineTo(Math.cos(a + spread) * radius, Math.sin(a + spread) * radius);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
}

function skyline(ctx: Ctx2D, w: number, h: number, offset: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.92)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  let x = -((offset * 40) % 60);
  while (x < w + 60) {
    const bw = 24 + rand(Math.floor(x + 9000)) * 46;
    const bh = h * (0.12 + rand(Math.floor(x + 4000)) * 0.26);
    ctx.lineTo(x, h - bh);
    ctx.lineTo(x + bw, h - bh);
    x += bw;
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

// Glow (canvas shadowBlur) is CPU-heavy; phones draw the trailer without it (M-6). Set per frame by drawTrailerFrame.
let glowOn = true;

function text(ctx: Ctx2D, value: string, x: number, y: number, size: number, family: string, color: string, maxWidth: number, glow = 0) {
  ctx.font = `${Math.round(size)}px ${family}`;
  ctx.fillStyle = color;
  if (glow && glowOn) {
    ctx.shadowBlur = glow * (ctx.canvas.width / 1024); // glow sizes were tuned for a 1024 px canvas
    ctx.shadowColor = color;
    ctx.fillText(value, x, y, maxWidth);
    ctx.shadowBlur = 0;
  } else {
    ctx.fillText(value, x, y, maxWidth);
  }
}

export interface TrailerDrawOptions {
  /** Glowing titles (canvas shadowBlur). Default true; off on phones. */
  glow?: boolean;
}

/** Draws one frame of the demo trailer at `time` seconds. */
export function drawTrailerFrame(ctx: Ctx2D, time: number, titles: TrailerTitles, options: TrailerDrawOptions = {}) {
  glowOn = options.glow ?? true;
  const { width: w, height: h } = ctx.canvas;
  const { phase, local } = scene(time);
  const t = ((time % TRAILER_LENGTH) + TRAILER_LENGTH) % TRAILER_LENGTH;
  const unit = h / 100;
  const en = titles.en.toUpperCase();
  const te = titles.te || '';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);

  if (phase === 0) {
    // Studio ident: gold light sweeps across, "TBZ CINEMAS PRESENTS".
    const sweepX = -w * 0.2 + local * w * 1.4;
    const appear = clamp01((local - 0.2) / 0.4);
    const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6);
    bg.addColorStop(0, css(mix([0.04, 0.04, 0.06], GOLD, 0.18 * appear)));
    bg.addColorStop(1, '#000');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = appear;
    text(ctx, 'TBZ', w / 2, h * 0.42, 30 * unit, LATIN, css(GOLD), w * 0.8, 18);
    ctx.globalAlpha = appear * 0.85;
    ctx.save(); ctx.translate(w / 2, h * 0.64);
    text(ctx, 'C I N E M A S   P R E S E N T S', 0, 0, 5.2 * unit, LATIN_BODY, '#f5f3ee', w * 0.8);
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    flare(ctx, sweepX, h * 0.42, w * 0.6, 0.9 * Math.sin(Math.PI * local), [0.4, 0.6, 1]);
    ctx.globalCompositeOperation = 'source-over';
  } else if (phase === 1) {
    // Title reveal: ember gradient, rotating light rays, rising embers, Telugu title then English.
    const e = ease(local);
    const bg = ctx.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, w * 0.7);
    bg.addColorStop(0, css(mix(CRIMSON, EMBER, e)));
    bg.addColorStop(0.55, css(mix([0.08, 0.01, 0.02], CRIMSON, e * 0.6)));
    bg.addColorStop(1, '#000');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    rays(ctx, w / 2, h * 0.55, w, t, [1, 0.75, 0.4], 0.08 + 0.1 * e);
    particles(ctx, w, h, t, [1, 0.8, 0.45], 90);
    const zoom = 0.92 + 0.12 * e;
    ctx.save();
    ctx.translate(w / 2, h * 0.47);
    ctx.scale(zoom, zoom);
    ctx.globalAlpha = clamp01(local * 2.2);
    if (te) text(ctx, te, 0, 0, 22 * unit, TELUGU, '#fff6e0', w * 0.9, 24);
    else text(ctx, en, 0, 0, 18 * unit, LATIN, '#fff6e0', w * 0.9, 24);
    ctx.restore();
    ctx.globalAlpha = clamp01((local - 0.35) * 2.5);
    text(ctx, en.split('').join(' '), w / 2, h * 0.74, 6.5 * unit, LATIN, css(GOLD), w * 0.9, 8);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    flare(ctx, w / 2, h * 0.47, w * (0.3 + 0.5 * e), 0.35 + 0.3 * Math.sin(t * 2), [1, 0.6, 0.2]);
    ctx.globalCompositeOperation = 'source-over';
  } else if (phase === 2) {
    // Fast cuts: teal and orange flashes over a moving skyline, taglines in both languages.
    const cut = Math.floor(local * 8);
    const col = cut % 2 ? TEAL : EMBER;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, css(mix(col, [0, 0, 0], 0.55)));
    sky.addColorStop(0.7, css(col));
    sky.addColorStop(1, css(mix(col, [1, 1, 1], 0.4)));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const sunR = h * (0.18 + 0.04 * Math.sin(t * 3));
    const sun = ctx.createRadialGradient(w * (0.3 + local * 0.4), h * 0.62, 0, w * (0.3 + local * 0.4), h * 0.62, sunR * 3);
    sun.addColorStop(0, 'rgba(255,250,235,0.95)');
    sun.addColorStop(0.3, css(mix(col, [1, 1, 1], 0.5), 0.6));
    sun.addColorStop(1, css(col, 0));
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
    skyline(ctx, w, h, t * (cut % 2 ? 1.4 : 0.8));
    particles(ctx, w, h, t * 2, [1, 1, 1], 40);
    const line = cut < 4
      ? { v: 'ONE STORY. ONE BIG SCREEN.', te: 'ఒక కథ. ఒక పెద్ద తెర.' }
      : { v: 'FEEL EVERY FRAME', te: 'ప్రతి ఫ్రేమ్‌ని అనుభవించండి' };
    const pop = 1 + 0.06 * (1 - ((local * 8) % 1));
    ctx.save(); ctx.translate(w / 2, h * 0.3); ctx.scale(pop, pop);
    text(ctx, line.v, 0, 0, 8.5 * unit, LATIN, '#ffffff', w * 0.9, 12);
    ctx.restore();
    text(ctx, line.te, w / 2, h * 0.44, 7 * unit, TELUGU, '#ffffff', w * 0.9, 10);
  } else {
    // End card: title, release line, demo label; fades to black.
    const fade = local > 0.85 ? 1 - (local - 0.85) / 0.15 : clamp01(local * 3);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, css(mix(DUSK, [0, 0, 0], 0.4)));
    bg.addColorStop(1, '#030206');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    particles(ctx, w, h, t, GOLD, 50);
    ctx.globalAlpha = fade;
    if (te) text(ctx, te, w / 2, h * 0.36, 15 * unit, TELUGU, '#ffffff', w * 0.9, 18);
    text(ctx, en, w / 2, h * (te ? 0.57 : 0.45), (te ? 9 : 14) * unit, LATIN, css(GOLD), w * 0.9, 14);
    text(ctx, 'IN CINEMAS  ·  ఇప్పుడు థియేటర్లలో', w / 2, h * 0.75, 4.6 * unit, `${LATIN_BODY.split(',')[0]}, ${TELUGU}`, '#f5f3ee', w * 0.9);
    ctx.globalAlpha = 1;
  }

  // Film grain and a vignette over every scene, plus a small demo label.
  ctx.globalAlpha = 0.06;
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = rand(i + Math.floor(t * 24) * 61) > 0.5 ? '#fff' : '#000';
    ctx.fillRect(rand(i * 3 + Math.floor(t * 24)) * w, rand(i * 7 + Math.floor(t * 24)) * h, 2, 2);
  }
  ctx.globalAlpha = 1;
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'right';
  text(ctx, 'DEMO TRAILER · TBZ', w - 3 * unit, h - 4 * unit, 2.8 * unit, LATIN_BODY, 'rgba(255,255,255,0.55)', w * 0.4);
  ctx.textAlign = 'center';
}
