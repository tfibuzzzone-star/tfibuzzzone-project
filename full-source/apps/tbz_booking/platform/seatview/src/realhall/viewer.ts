// Real Hall view runtime (platform/docs/REAL-HALL-VIEW.md sections 2–5): a captured Gaussian Splat of the hall,
// darkened for a show and lit by the trailer, with spatial sound and a seated, gyroscope-driven camera.
// Loaded lazily with the drawn 3D viewer (the '@tbz/seatview/viewer' chunk, which already holds three.js).
import * as THREE from 'three';
import { checkWebGL, isAppleMobileBrowser, openWebGL, watchContextLoss } from '../webgl.ts';
import { findSeat, rowFloor } from '../geometry.ts';
import type { Layout } from '@tbz/shared';
import { drawTrailerFrame, type TrailerTitles } from '../trailer.ts';
import { screenQuad, type HallManifest } from './manifest.ts';
import { clampLean, directionTo, forwardVector, neutralSeatLook, seatedEyeFor } from './ergonomics.ts';
import { combineLook, GyroLook } from './gyro.ts';
import { detectTier, gridColours, HOUSE_DARK, HOUSE_UP, lightPositions, rowBarriers, TIERS, type Tier, type TierConfig } from './lighting.ts';
import { buildHallAudio, measureTurn, type HallAudio } from './audio.ts';
import { createSplatLayer, type LightSetup, type SplatLayer } from './splats.ts';
import { hallMask, pickFile, takePreparedHall } from './loader.ts';
import type { Vec3 } from '../geometry.ts';

export type Stage = 'still' | 'coarse' | 'detail' | 'full';

export interface RealHallOptions {
  canvas: HTMLCanvasElement;
  layout: Layout;
  manifest: HallManifest;
  seat: string;
  titles: TrailerTitles;
  trailerUrl?: string | null;
  taken?: ReadonlySet<string>;
  reducedMotion?: boolean;
  /** performance.now() of the customer's tap, so stage times include loading the code. */
  openedAt?: number;
  tier?: Tier;
  onStage?(stage: Stage, ms: number): void;
  /** The splat could not be loaded or drawn: the app falls back to the drawn 3D view. */
  onError?(error: Error): void;
  /** Gyroscope switched on or off (also by the viewer itself, e.g. no sensor). */
  onGyro?(on: boolean): void;
}

export interface RealHallState {
  phase: Stage;
  seat: string;
  frames: number;
  camera: { x: number; y: number; z: number; yaw: number; pitch: number };
  gyro: boolean;
  lightsUp: boolean;
  tier: Tier;
  splats: number;
  timings: { coarse?: number; detail?: number; full?: number; switchMs?: number };
  /** Stage times in ms since the tap (RH-06 contract): coarse, full, and switch for the last seat change. */
  marks: Record<string, number>;
  sound: boolean;
}

export interface RealHallViewer {
  setSeat(key: string): void;
  look(dYaw: number, dPitch: number): void;
  resetLook(): void;
  lean(dx: number, dz: number): void;
  /** Must be called inside a tap on iOS (permission prompt). Resolves to whether the gyroscope is now on. */
  setGyro(on: boolean): Promise<boolean>;
  setLightsUp(up: boolean): void;
  /** Synchronous: called inside the tap that switches sound on (iOS). */
  setSound(on: boolean): void;
  setTrailerColor(rgb: [number, number, number] | null): void;
  state(): RealHallState;
  project(x: number, y: number, z: number): { x: number; y: number } | null;
  seatPosition(key: string): { x: number; y: number; z: number } | null;
  dispose(): void;
}

export class RealHallUnavailableError extends Error {}

const RAD = Math.PI / 180;

/** True on phones and tablets. */
function isSmallDevice(): boolean {
  const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
  const shortSide = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight);
  return coarse || shortSide < 768;
}

type TestWindow = Window & { __tbzTest?: Record<string, unknown> & { forceTier?: Tier; realHall?: unknown } };

export function createRealHallViewer(opts: RealHallOptions): RealHallViewer {
  const { canvas, layout, manifest } = opts;
  const openedAt = opts.openedAt ?? performance.now();
  if (!pickFile(manifest.splats.coarse)) throw new RealHallUnavailableError('No supported first-tier splat');
  const small = isSmallDevice();
  const appleMobile = isAppleMobileBrowser(navigator);
  const gl = openWebGL(canvas, { antialias: false, alpha: false, powerPreference: appleMobile ? 'default' : 'high-performance' });
  let rendererName = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    rendererName = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  } catch { /* not exposed */ }
  const win = window as TestWindow;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const tierName: Tier = opts.tier ?? win.__tbzTest?.forceTier ?? (appleMobile ? 'low' : undefined) ?? detectTier({ cores: nav.hardwareConcurrency, memoryGb: nav.deviceMemory, small, renderer: rendererName });
  const tier: TierConfig = TIERS[tierName];
  canvas.dataset.tier = tierName;
  try { window.dispatchEvent(new CustomEvent('tbz:telemetry', { detail: { event: 'realhall_tier', tier: tierName, renderer: rendererName } })); } catch { /* old browser */ }

  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
  camera.rotation.order = 'YXZ';
  const disposables: { dispose(): void }[] = [];
  const quad = screenQuad(manifest.screen.corners);
  const centre = { x: quad.centre[0], y: quad.centre[1], z: quad.centre[2] };

  // ---- Trailer on the measured screen quad.
  const picture = document.createElement('canvas');
  const pw = small ? 512 : 768;
  picture.width = pw;
  picture.height = Math.max(64, Math.round(pw / (quad.width / quad.height)));
  const ctx2d = picture.getContext('2d');
  const pictureTex = new THREE.CanvasTexture(picture);
  pictureTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(pictureTex);
  let video: HTMLVideoElement | null = null;
  let videoTex: THREE.VideoTexture | null = null;
  let hls: import('hls.js').default | null = null;
  const screenGeo = new THREE.BufferGeometry();
  const [tl, tr, br, bl] = manifest.screen.corners;
  screenGeo.setAttribute('position', new THREE.Float32BufferAttribute([...bl, ...br, ...tr, ...tl], 3));
  screenGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  screenGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const screenMat = new THREE.MeshBasicMaterial({ map: pictureTex, toneMapped: false, side: THREE.DoubleSide });
  screenMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 edge = abs(vMapUv * 2.0 - 1.0);
      float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453);
      diffuseColor.rgb *= (1.0 - 0.10 * dot(edge, edge)) * (0.985 + 0.03 * grain);
    `);
  };
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.renderOrder = 0;
  scene.add(screenMesh);
  disposables.push(screenGeo, screenMat);

  // ---- Grid of trailer colours (cols × rows) and the bloom halo drawn from it.
  const cols = 4, rows = 4;
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = cols * 4;
  gridCanvas.height = rows * 4;
  const gridCtx = gridCanvas.getContext('2d', { willReadFrequently: true });
  const gridSrgb = new Float32Array(cols * rows * 3);
  const gridLinear = new Float32Array(cols * rows * 3);
  const gridTexData = new Uint8Array(cols * rows * 4);
  const gridTex = new THREE.DataTexture(gridTexData, cols, rows, THREE.RGBAFormat);
  gridTex.colorSpace = THREE.SRGBColorSpace;
  gridTex.magFilter = gridTex.minFilter = THREE.LinearFilter;
  gridTex.flipY = false;
  disposables.push(gridTex);
  // A translucent frustum represents light scattered between the calibrated screen and projector.
  const back = layout.rows.at(-1);
  const origin = manifest.projector ?? [quad.centre[0], (back ? rowFloor(back) : 0) + 4.5, (back?.distance ?? 15) + 1.5];
  const beamGeometry = new THREE.BufferGeometry();
  beamGeometry.setAttribute('position', new THREE.Float32BufferAttribute([origin, tl, tr, br, bl].flat(), 3));
  const faces = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [1, 3, 2]];
  beamGeometry.setIndex(faces.flat());
  const vertices = [origin, tl, tr, br, bl].map((p) => new THREE.Vector3(...p));
  const inside = new THREE.Vector3(...quad.centre).lerp(vertices[0], 0.5);
  const planes = faces.map(([a, b, c]) => {
    const plane = new THREE.Plane().setFromCoplanarPoints(vertices[a], vertices[b], vertices[c]);
    if (plane.distanceToPoint(inside) < 0) plane.negate();
    return new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  });
  const beamMaterial = new THREE.ShaderMaterial({
    uniforms: { colour: { value: new THREE.Color() }, planes: { value: planes } },
    vertexShader: `
      varying vec3 surface;
      void main() {
        surface = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(surface, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 colour;
      uniform vec4 planes[5];
      varying vec3 surface;
      void main() {
        vec3 ray = normalize(surface - cameraPosition);
        float nearDepth = 0.0;
        float farDepth = 100.0;
        for (int i = 0; i < 5; i++) {
          vec4 plane = planes[i];
          float slope = dot(plane.xyz, ray);
          float distance = dot(plane.xyz, cameraPosition) + plane.w;
          if (abs(slope) < 0.00001) {
            if (distance < 0.0) discard;
          } else if (slope > 0.0) {
            nearDepth = max(nearDepth, -distance / slope);
          } else {
            farDepth = min(farDepth, -distance / slope);
          }
        }
        float thickness = max(0.0, farDepth - nearDepth);
        gl_FragColor = vec4(colour, 0.055 * (1.0 - exp(-thickness * 0.15)));
      }`,
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(beamGeometry, beamMaterial);
  beam.renderOrder = 2;
  scene.add(beam);
  disposables.push(beamGeometry, beamMaterial);

  let bloom: THREE.Mesh | null = null;
  if (tier.bloom) {
    const grow = 1.25;
    const g = new THREE.PlaneGeometry(quad.width * grow, quad.height * grow);
    const m = new THREE.ShaderMaterial({
      uniforms: { uGrid: { value: gridTex }, uGrow: { value: grow }, uStrength: { value: 0.3 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uGrid; uniform float uGrow; uniform float uStrength; varying vec2 vUv;
        void main(){
          vec2 p = (vUv - 0.5) * uGrow;            // -0.5..0.5 is the picture
          vec2 q = clamp(p, -0.5, 0.5);
          float out_ = length((p - q) * vec2(1.0, 0.6));
          if (out_ <= 0.0) discard;
          vec3 c = texture2D(uGrid, vec2(q.x + 0.5, 0.5 - q.y)).rgb;
          float a = uStrength * exp(-out_ * 9.0);
          gl_FragColor = vec4(c * a, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    bloom = new THREE.Mesh(g, m);
    bloom.position.set(quad.centre[0] + quad.normal[0] * 0.02, quad.centre[1] + quad.normal[1] * 0.02, quad.centre[2] + quad.normal[2] * 0.02);
    bloom.lookAt(bloom.position.x + quad.normal[0], bloom.position.y + quad.normal[1], bloom.position.z + quad.normal[2]);
    bloom.renderOrder = 2;
    scene.add(bloom);
    disposables.push(g, m);
  }

  // ---- Exit signs and step lights: re-emitted (they stay lit when the house lights go down).
  const glowTexCanvas = document.createElement('canvas');
  glowTexCanvas.width = glowTexCanvas.height = 32;
  const gctx = glowTexCanvas.getContext('2d');
  if (gctx) {
    const grad = gctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 32, 32);
  }
  const glowTex = new THREE.CanvasTexture(glowTexCanvas);
  disposables.push(glowTex);
  const exits = manifest.lights?.exits ?? [];
  const steps = manifest.lights?.steps ?? [];
  for (const [points, colour, size] of [[exits, 0x35e07a, 0.35], [steps, 0xffb54a, 0.16]] as const) {
    if (!points.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    const m = new THREE.PointsMaterial({ color: colour, size, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const p = new THREE.Points(g, m);
    p.renderOrder = 3;
    scene.add(p);
    disposables.push(g, m);
  }

  // ---- Light setup shared by the coarse and full layers.
  const lights = lightPositions(quad, cols, rows);
  const lightSetup: LightSetup = {
    quad, positions: lights.positions, cols, rows, area: lights.area,
    barriers: rowBarriers(layout, manifest),
    occlusion: tier.occlusion,
    points: [
      ...exits.map((p) => ({ position: p, color: [0.02, 0.12, 0.04] as [number, number, number] })),
      ...steps.map((p) => ({ position: p, color: [0.05, 0.025, 0.005] as [number, number, number] })),
    ],
  };

  // ---- State.
  let disposed = false;
  let stage: Stage = 'still';
  let seat = opts.seat;
  let eye: Vec3 = seatedEyeFor(layout, seat, manifest) ?? { x: 0, y: 1.2, z: 10 };
  let baseLook = neutralSeatLook(layout, seat, eye, centre, manifest);
  let glide: { started: number; from: Vec3; to: Vec3; lookFrom: typeof baseLook; lookTo: typeof baseLook } | null = null;
  let leanOffset: Vec3 = { x: 0, y: 0, z: 0 };
  let drag = { yaw: 0, pitch: 0 };
  const gyro = new GyroLook();
  let gyroOn = false;
  let lightsUp = false;
  let house = HOUSE_DARK;
  let trailerOverride: [number, number, number] | null = null;
  let frames = 0;
  const timings: RealHallState['timings'] = {};
  let switchStart = 0;
  let layer: SplatLayer | null = null;
  let layerLevel = '';
  let look = { yaw: 0, pitch: 0 };
  let lightDirty = true;

  const { worker, coarse } = takePreparedHall(manifest);
  const mask = hallMask(manifest);
  const sortAngle = Math.cos(1.5 * RAD);
  let sortedPose: { direction: Vec3; eye: Vec3 } | null = null;
  let sorting = false;
  let sortCount = 0;
  function sortIfMoved(p: Vec3) {
    if (!layer || sorting) return;
    const direction = forwardVector(look.yaw, look.pitch);
    const prev = sortedPose;
    if (prev) {
      const dot = direction.x * prev.direction.x + direction.y * prev.direction.y + direction.z * prev.direction.z;
      const travel = Math.hypot(p.x - prev.eye.x, p.y - prev.eye.y, p.z - prev.eye.z);
      const parallax = Math.atan2(travel, Math.max(0.1, p.z - centre.z));
      if (dot >= sortAngle && parallax <= 1.5 * RAD) return;
    }
    const current = layer;
    sorting = true;
    sortedPose = { direction, eye: p };
    sortCount++;
    worker.sort(layerLevel, [p.x, p.y, p.z], [direction.x, direction.y, direction.z]).then(({ order }) => {
      if (!disposed && current === layer) current.setOrder(order);
    }).catch(() => {}).finally(() => { sorting = false; });
  }

  let stageAfterFrame: Stage | null = null;
  async function loadLevel(level: 'coarse' | 'detail' | 'full') {
    const file = pickFile(manifest.splats[level]);
    if (!file) return;
    const limit = { coarse: 400_000, detail: 2_000_000, full: 6_000_000 }[level];
    if (file.bytes && file.bytes > limit) throw new Error('Splat tier exceeds its transfer budget');
    const decoded = await (level === 'coarse' ? coarse : worker.decodeUrl(
      level, new URL(file.url, location.href).href, file.format, manifest.transform, mask, limit,
    ));
    if (disposed) return;
    if (!decoded.count) throw new Error('Hall capture has no visible splats');
    const p = updateCamera();
    const direction = forwardVector(look.yaw, look.pitch);
    const { order } = await worker.sort(level, [p.x, p.y, p.z], [direction.x, direction.y, direction.z]);
    if (disposed) return;
    const next = createSplatLayer(decoded.packed, decoded.count, lightSetup);
    next.setOrder(order);
    next.setHouse(house);
    next.setGain(lightsUp ? 0.4 : 1.0);
    if (layer) { scene.remove(layer.mesh); layer.dispose(); worker.drop(layerLevel); }
    scene.add(next.mesh);
    layer = next;
    layerLevel = level;
    sortedPose = { direction, eye: p };
    lightDirty = true;
    stageAfterFrame = level;
  }

  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; type?: string; effectiveType?: string } }).connection;
  const saveData = connection?.saveData || /^(slow-2g|2g|3g)$/.test(connection?.effectiveType ?? '');
  let loadFullAt = Infinity;
  let detailReady = false;
  loadLevel('coarse').then(() => {
    if (disposed || appleMobile || tier.coarseOnly || saveData) return;
    detailReady = true;
  }).catch(failRender);

  // ---- Trailer video (when the film has a file) or the generated demo trailer.
  if (opts.trailerUrl) {
    video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.addEventListener('playing', onVideoPlaying);
    video.addEventListener('error', dropVideo);
    const trailerUrl = opts.trailerUrl;
    if (/\.m3u8(?:[?#]|$)/i.test(trailerUrl) && !video.canPlayType('application/vnd.apple.mpegurl')) {
      import('hls.js').then(({ default: Hls }) => {
        if (disposed || !video) return;
        if (!Hls.isSupported()) { dropVideo(); return; }
        hls = new Hls({ enableWorker: true, capLevelToPlayerSize: true, maxBufferLength: 12 });
        hls.on(Hls.Events.ERROR, (_event, data) => { if (data.fatal) dropVideo(); });
        hls.on(Hls.Events.MANIFEST_PARSED, () => video?.play().catch(() => {}));
        hls.loadSource(trailerUrl);
        hls.attachMedia(video);
      }).catch(dropVideo);
    } else {
      video.src = trailerUrl;
      video.play().catch(() => {});
    }
  }
  function onVideoPlaying() {
    if (!video || videoTex) return;
    videoTex = new THREE.VideoTexture(video);
    videoTex.colorSpace = THREE.SRGBColorSpace;
    screenMat.map = videoTex;
    screenMat.needsUpdate = true;
  }
  function dropVideo() {
    const v = video;
    if (!v) return;
    hls?.destroy();
    hls = null;
    video = null;
    v.removeEventListener('playing', onVideoPlaying);
    v.removeEventListener('error', dropVideo);
    v.pause();
    v.removeAttribute('src');
    v.load();
    if (videoTex) { videoTex.dispose(); videoTex = null; }
    if (!disposed) { screenMat.map = pictureTex; screenMat.needsUpdate = true; }
  }

  function eyeWithLean(): Vec3 {
    return { x: eye.x + leanOffset.x, y: eye.y + leanOffset.y, z: eye.z + leanOffset.z };
  }

  // ---- Look-around: drag (pointer), double-tap / double-click recentres.
  let pointer: { x: number; y: number; id: number } | null = null;
  let lastTap = 0;
  const onDown = (e: PointerEvent) => { pointer = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture?.(e.pointerId); };
  const onMove = (e: PointerEvent) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    const scale = 70 / Math.max(200, canvas.clientWidth);
    lookBy(-(e.clientX - pointer.x) * scale, (e.clientY - pointer.y) * scale);
    pointer = { ...pointer, x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    pointer = null;
    if (e.pointerType === 'touch') {
      const now = performance.now();
      if (now - lastTap < 320) { recentre(); lastTap = 0; } else lastTap = now;
    }
  };
  const onDbl = () => recentre();
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('dblclick', onDbl);

  function lookBy(dYaw: number, dPitch: number) {
    // The drag offset is kept within what can still change the clamped result.
    drag = { yaw: Math.max(-200, Math.min(200, drag.yaw + dYaw)), pitch: Math.max(-90, Math.min(90, drag.pitch + dPitch)) };
    const base = baseLook;
    const now = combineLook(base, gyro.offset(), drag);
    // Pull the drag back so the clamp does not leave a "dead zone" to drag out of.
    drag = { yaw: now.yaw - base.yaw - gyro.offset().yaw, pitch: now.pitch - base.pitch - gyro.offset().pitch };
  }
  function recentre() {
    drag = { yaw: 0, pitch: 0 };
    gyro.recentre();
  }

  // ---- Gyroscope.
  const screenAngle = () => (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;
  const onOrientation = (e: DeviceOrientationEvent) => {
    if (gyro.reading(e.alpha, e.beta, e.gamma, screenAngle())) gyroReadings++;
  };
  let gyroReadings = 0;
  async function setGyro(on: boolean): Promise<boolean> {
    if (disposed) return false;
    if (!on) {
      if (gyroOn) window.removeEventListener('deviceorientation', onOrientation);
      gyroOn = false;
      gyro.recentre();
      opts.onGyro?.(false);
      return false;
    }
    if (gyroOn) return true;
    const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    if (!DOE) { opts.onGyro?.(false); return false; }
    if (typeof DOE.requestPermission === 'function') {
      try {
        if ((await DOE.requestPermission()) !== 'granted') { opts.onGyro?.(false); return false; }
      } catch { opts.onGyro?.(false); return false; }
    }
    if (disposed) return false;
    gyro.recentre();
    window.addEventListener('deviceorientation', onOrientation);
    gyroOn = true;
    opts.onGyro?.(true);
    return true;
  }

  // ---- Sound: HRTF panners at the screen, room reverb, listener = camera. Created inside the tap (iOS).
  type Audio = { ctx: AudioContext; graph: HallAudio; stops: AudioScheduledSourceNode[]; extra: AudioNode[] };
  let audio: Audio | null = null;
  let soundOn = false;
  let mediaSourceUsed = false;
  const hallVolume = manifest.hallVolume ?? 3000;
  function startAudio() {
    if (audio || disposed) return;
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const graph = buildHallAudio(ctx, quad, hallVolume);
    const stops: AudioScheduledSourceNode[] = [];
    const extra: AudioNode[] = [];
    let fromVideo = false;
    if (video && videoTex && !mediaSourceUsed) {
      try {
        const src = ctx.createMediaElementSource(video);
        mediaSourceUsed = true;
        src.connect(graph.input);
        extra.push(src);
        video.muted = false;
        fromVideo = true;
      } catch { /* already wired to a closed context: use the pad */ }
    }
    if (!fromVideo) {
      // Generated cinematic pad for the demo trailer (the same voices as the drawn view's).
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      filter.connect(gain).connect(graph.input);
      extra.push(filter, gain);
      for (const [freq, type, level] of [[55, 'sawtooth', 0.18], [82.4, 'sawtooth', 0.12], [110.6, 'triangle', 0.1], [164.8, 'sine', 0.06], [329.6, 'sine', 0.03]] as const) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = level;
        o.connect(g).connect(filter);
        o.start();
        stops.push(o);
        extra.push(o, g);
      }
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 350;
      lfo.connect(lfoGain).connect(filter.frequency);
      lfo.start();
      stops.push(lfo);
      extra.push(lfo, lfoGain);
      gain.gain.setTargetAtTime(0.5, ctx.currentTime, 0.6);
    }
    graph.setListener(eyeWithLean(), look.yaw, look.pitch);
    audio = { ctx, graph, stops, extra };
    ctx.resume().catch(() => {});
  }
  function stopAudio() {
    const a = audio;
    if (!a) return;
    audio = null;
    if (video) video.muted = true;
    for (const n of a.stops) { try { n.stop(); } catch { /* stopped */ } }
    for (const n of [...a.extra, ...a.graph.nodes]) { try { n.disconnect(); } catch { /* disconnected */ } }
    a.ctx.close().catch(() => {});
  }
  function setSound(on: boolean) {
    soundOn = on && !disposed;
    if (soundOn) startAudio(); else stopAudio();
  }

  // ---- Seats.
  function setSeat(key: string) {
    const next = seatedEyeFor(layout, key, manifest);
    if (!next || disposed || key === seat) return;
    const nextLook = neutralSeatLook(layout, key, next, centre, manifest);
    const now = performance.now();
    advanceGlide(now);
    if (opts.reducedMotion) {
      eye = next;
      baseLook = nextLook;
      glide = null;
    } else glide = { started: now, from: eye, to: next, lookFrom: baseLook, lookTo: nextLook };
    seat = key;
    leanOffset = { x: 0, y: 0, z: 0 };
    drag = { yaw: 0, pitch: 0 };
    switchStart = performance.now();
    delete timings.switchMs;

  }

  // ---- Render loop.
  let raf = 0;
  let lastFrame = performance.now();
  let lastLight = 0;
  let lastPicture = 0;
  const started = performance.now();
  let lastVideoFrame = -1;
  let lastMoving = -Infinity;
  let previousLook = look;
  let previousEye = eye;
  let lastDrawVideoFrame = -1;
  let firstTierFrame: number | undefined;
  let tierZeroFrames = 0;
  let tierZeroMs = 0;
  let gpuFrame: WebGLSync | null = null;
  function advanceGlide(now: number) {
    if (!glide) return;
    const progress = Math.min(1, Math.max(0, (now - glide.started) / 400));
    const t = progress * progress * (3 - 2 * progress);
    const mix = (a: number, b: number) => a + (b - a) * t;
    eye = { x: mix(glide.from.x, glide.to.x), y: mix(glide.from.y, glide.to.y), z: mix(glide.from.z, glide.to.z) };
    baseLook = { yaw: mix(glide.lookFrom.yaw, glide.lookTo.yaw), pitch: mix(glide.lookFrom.pitch, glide.lookTo.pitch) };
    if (progress === 1) glide = null;
  }

  function refreshPicture(now: number) {
    if (!ctx2d) return;
    if (trailerOverride) {
      const [r, g, b] = trailerOverride;
      ctx2d.fillStyle = `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
      ctx2d.fillRect(0, 0, picture.width, picture.height);
      if (videoTex) { screenMat.map = pictureTex; screenMat.needsUpdate = true; }
      pictureTex.needsUpdate = true;
      return;
    }
    if (videoTex) return;
    drawTrailerFrame(ctx2d as unknown as Parameters<typeof drawTrailerFrame>[0], (now - started) / 1000, opts.titles, { glow: !small });
    pictureTex.needsUpdate = true;
  }

  function refreshLight() {
    if (!gridCtx) return;
    try {
      const source: CanvasImageSource = videoTex && video && !trailerOverride ? video : picture;
      gridCtx.drawImage(source, 0, 0, gridCanvas.width, gridCanvas.height);
      const px = gridCtx.getImageData(0, 0, gridCanvas.width, gridCanvas.height).data;
      gridSrgb.set(gridColours(px, gridCanvas.width, gridCanvas.height, cols, rows));
    } catch { /* cross-origin video without CORS: keep the last colours */ }
    for (let i = 0; i < gridSrgb.length; i++) gridLinear[i] = Math.pow(gridSrgb[i], 2.2);
    for (let c = 0; c < cols * rows; c++) {
      gridTexData[c * 4] = gridSrgb[c * 3] * 255; gridTexData[c * 4 + 1] = gridSrgb[c * 3 + 1] * 255; gridTexData[c * 4 + 2] = gridSrgb[c * 3 + 2] * 255; gridTexData[c * 4 + 3] = 255;
    }
    gridTex.needsUpdate = true;
    const average = beamMaterial.uniforms.colour.value as THREE.Color;
    average.setRGB(0, 0, 0);
    for (let i = 0; i < gridLinear.length; i += 3) {
      average.r += gridLinear[i] / (cols * rows);
      average.g += gridLinear[i + 1] / (cols * rows);
      average.b += gridLinear[i + 2] / (cols * rows);
    }
    layer?.updateLight(renderer, gridLinear);
  }

  /**
   * Places the camera: seated eye + lean, looking at the screen centre plus the smoothed gyroscope and drag
   * offsets (clamped). Also called by look(), lean(), setSeat() and the test hooks, so state() and project()
   * always describe the pose the next frame draws.
   */
  function updateCamera(): Vec3 {
    const p = eyeWithLean();
    look = combineLook(baseLook, gyroOn ? gyro.offset() : { yaw: 0, pitch: 0 }, drag);
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const aspect = w / h;
    if (aspect !== camera.aspect) {
      camera.aspect = aspect;
      // Hold the shorter axis at 70° to preserve rectilinear geometry on non-square screens.
      camera.fov = aspect < 1 ? 2 * Math.atan(Math.tan(35 * RAD) / aspect) / RAD : 70;
      camera.updateProjectionMatrix();
    }
    camera.position.set(p.x, p.y, p.z);
    camera.rotation.set(look.pitch * RAD, -look.yaw * RAD, 0, 'YXZ');
    camera.updateMatrixWorld();
    return p;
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
    if (disposed || failed || document.hidden) return;
    raf = requestAnimationFrame(frame);
    // Keep one frame in flight. This avoids flooding the GPU queue on slow rasterisers and lets the HUD stay responsive.
    if (gpuFrame) {
      if (gl.clientWaitSync(gpuFrame, 0, 0) === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(gpuFrame);
      gpuFrame = null;
    }
    const dt = Math.min(100, now - lastFrame);
    lastFrame = now;
    const pictureChanged = (!videoTex || !!trailerOverride) && now - lastPicture >= 1000 / 30 - 2;
    if (pictureChanged) { refreshPicture(now); lastPicture = now; }
    const videoFrame = videoTex && video ? (video.getVideoPlaybackQuality?.().totalVideoFrames || Math.floor(video.currentTime * 30)) : -1;
    const relight = layer && (lightDirty || (videoFrame >= 0 && !trailerOverride
      ? videoFrame >= lastVideoFrame + 3 || videoFrame < lastVideoFrame
      : now - lastLight >= 100));
    if (relight) {
      refreshLight();
      lastLight = now;
      lastVideoFrame = videoFrame;
      lightDirty = false;
    }
    if (detailReady && firstTierFrame !== undefined) {
      detailReady = false;
      if (manifest.splats.detail) {
        loadLevel('detail').catch(() => {}).then(() => {
          if (!disposed && manifest.splats.full && (tierName === 'high' || connection?.type === 'wifi' || connection?.type === 'ethernet')) {
            loadFullAt = openedAt + 2000;
          }
        });
      } else if (manifest.splats.full) loadLevel('full').catch(() => {});
    }
    if (now >= loadFullAt) {
      loadFullAt = Infinity;
      loadLevel('full').catch(() => {});
    }

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (gyroOn) gyro.step(dt);
    advanceGlide(now);
    const p = updateCamera();
    const delta = Math.hypot(look.yaw - previousLook.yaw, look.pitch - previousLook.pitch);
    if (delta > 0.1 || pointer || glide) lastMoving = now;
    const moved = delta > 0.001 || Math.hypot(p.x - previousEye.x, p.y - previousEye.y, p.z - previousEye.z) > 0.001;
    previousLook = look;
    previousEye = p;
    const pr = now - lastMoving < 100 ? 0.75 : 1;
    const resized = renderer.getPixelRatio() !== pr || canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr);
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    if (resized) renderer.setSize(w, h, false);
    sortIfMoved(p);
    const changed = frames === 0 || pictureChanged || moved || relight || resized || stageAfterFrame || switchStart
      || videoFrame !== lastDrawVideoFrame;
    if (!changed) return;
    lastDrawVideoFrame = videoFrame;
    if (layer) layer.setViewport(camera, w * pr, h * pr);
    if (audio) audio.graph.setListener(p, look.yaw, look.pitch);
    renderer.render(scene, camera);
    if (frames === 0 || stageAfterFrame) checkWebGL(gl);
    gpuFrame = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    frames++;
    canvas.dataset.frames = String(frames);
    if (layerLevel === 'coarse') {
      firstTierFrame ??= now;
      tierZeroFrames++;
      tierZeroMs = now - firstTierFrame;
    }
    if (stageAfterFrame) {
      const s = stageAfterFrame;
      stageAfterFrame = null;
      stage = s;
      const ms = performance.now() - openedAt;
      timings[s as 'coarse' | 'detail' | 'full'] = ms;
      try { performance.mark(`tbz-realhall-${s}`); } catch { /* old browser */ }
      canvas.dataset.stage = s;
      opts.onStage?.(s, ms);
    }
    if (!glide && switchStart) {
      timings.switchMs = performance.now() - switchStart;
      switchStart = 0;
    }
  }
  raf = requestAnimationFrame(frame);

  // Backgrounding: stop drawing and close the sound completely (M-5, L-7); both come back on return.
  let resumeSound = false;
  function onVisibility() {
    if (disposed || failed) return;
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (video && !video.paused) video.pause();
      resumeSound = soundOn;
      stopAudio();
      return;
    }
    if (video) video.play().catch(() => {});
    if (resumeSound && soundOn) startAudio();
    lastFrame = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', onVisibility);

  const project = (x: number, y: number, z: number) => {
    updateCamera();
    const v = new THREE.Vector3(x, y, z);
    const viewSpace = v.clone().applyMatrix4(camera.matrixWorldInverse);
    if (viewSpace.z > -camera.near) return null;
    v.project(camera);
    // Null when the point is not in the picture (behind the camera or outside the canvas).
    if (v.x < -1 || v.x > 1 || v.y < -1 || v.y > 1) return null;
    return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight };
  };
  const seatPosition = (key: string) => {
    const seatEye = seatedEyeFor(layout, key, manifest);
    const ref = findSeat(layout, key);
    if (!seatEye || !ref) return null;
    return { x: seatEye.x, y: seatEye.y - (ref.seat.tier === 'recliner' ? 1.18 : manifest.seatedEyeHeight ?? 1.12), z: seatEye.z - 0.15 };
  };
  const state = (): RealHallState => {
    const p = updateCamera();
    return {
      phase: stage, seat, frames,
      camera: { x: p.x, y: p.y, z: p.z, yaw: look.yaw, pitch: look.pitch },
      gyro: gyroOn, lightsUp, tier: tierName, splats: layer?.count ?? 0, timings: { ...timings }, marks: { ...timings } as Record<string, number>, sound: !!audio,
    };
  };

  const api: RealHallViewer = {
    setSeat,
    look: lookBy,
    resetLook: recentre,
    lean(dx, dz) {
      leanOffset = clampLean({ x: leanOffset.x + dx, y: 0, z: leanOffset.z + dz });

    },
    setGyro,
    setLightsUp(up) {
      lightsUp = up;
      house = up ? HOUSE_UP : HOUSE_DARK;
      layer?.setHouse(house);
      layer?.setGain(up ? 0.4 : 1.0);
    },
    setSound,
    setTrailerColor(rgb) {
      trailerOverride = rgb;
      if (!rgb && videoTex) {
        screenMat.map = videoTex;
        screenMat.needsUpdate = true;
      }
      lastPicture = 0;
      refreshPicture(performance.now());
      lightDirty = true;
    },
    state,
    project,
    seatPosition,
    dispose() {
      if (disposed) return;
      setSound(false);
      if (gyroOn) window.removeEventListener('deviceorientation', onOrientation);
      gyroOn = false;
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('dblclick', onDbl);
      stopWatchingContext();
      worker.terminate();
      dropVideo();
      layer?.dispose();
      layer = null;
      for (const d of disposables) d.dispose();
      if (gpuFrame) gl.deleteSync(gpuFrame);
      renderer.dispose();
      // Release the WebGL context now, not at garbage collection (iOS Safari limits live contexts) (L-7).
      renderer.forceContextLoss();
      const t = win.__tbzTest;
      if (t && t.realHall === hooks) delete t.realHall;
    },
  };

  // ---- Test hooks (RH-06 contract, docs/TESTING.md "Real Hall View").
  const hooks = {
    state,
    setSeat,
    look: lookBy,
    resetLook: recentre,
    lean: api.lean,
    setGyro: (on: boolean) => setGyro(on),
    setLightsUp: api.setLightsUp,
    setTrailerColor: api.setTrailerColor,
    project,
    seatPosition,
    /** Section 7 audio check: left/right RMS (dB) after turning `yaw` degrees from the screen, rendered offline. */
    measureAudioTurn: (yaw: number) => {
      const OAC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
      const p = eyeWithLean();
      const base = directionTo(p, centre);
      return measureTurn(OAC, quad, hallVolume, p, base.yaw + yaw, base.pitch);
    },
    /** Live listener and panner positions (section 4 checks without rendering sound). */
    metrics: () => ({ sortCount, pixelRatio: renderer.getPixelRatio(), verticalFov: camera.fov, tierZeroFrames, tierZeroMs }),
    audioGraph: () => {
      if (!audio) return null;
      const L = audio.ctx.listener;
      return {
        state: audio.ctx.state,
        listener: { position: [L.positionX.value, L.positionY.value, L.positionZ.value], forward: [L.forwardX.value, L.forwardY.value, L.forwardZ.value], up: [L.upX.value, L.upY.value, L.upZ.value] },
        panners: audio.graph.panners.map((p) => ({ position: [p.positionX.value, p.positionY.value, p.positionZ.value], model: p.panningModel })),
      };
    },
  };
  win.__tbzTest = win.__tbzTest ?? {};
  win.__tbzTest.realHall = hooks;

  return api;
}
