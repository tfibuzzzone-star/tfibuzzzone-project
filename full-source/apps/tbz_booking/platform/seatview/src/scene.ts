// Builds the auditorium as a three.js scene from layout measurements. No DOM here: it runs in Node tests too.
// Everything repeated (seats, heads, step lights, wall panels) is one InstancedMesh, so the whole hall costs
// about 15 draw calls whatever its size.
import * as THREE from 'three';
import type { Layout, SeatTier } from '@tbz/shared';
import { aisleCentres, hallBox, HEAD_ABOVE_EYE, rowFloor, screenCentre } from './geometry.ts';

export interface AuditoriumOptions {
  layout: Layout;
  /** Seats someone else holds or booked: drawn with a person sitting in them. */
  taken: ReadonlySet<string>;
  /** The customer's own selected seats: drawn in gold. */
  mine?: ReadonlySet<string>;
  /** Picture on the screen (demo trailer canvas or video). */
  screenTexture?: THREE.Texture | null;
}

export interface Auditorium {
  scene: THREE.Scene;
  screen: THREE.Mesh;
  /** Light thrown by the picture into the hall; colour follows the trailer. */
  glow: THREE.PointLight;
  beam: THREE.Mesh;
  counts: { seats: number; heads: number; stepLights: number; drawables: number };
  /** Call every frame with the picture's average colour (0–1 per channel) and brightness (0–1). */
  setPictureLight(r: number, g: number, b: number, brightness: number): void;
  setScreenTexture(texture: THREE.Texture | null): void;
  /** Hides the people sitting in these seats (the camera sits there). */
  hidePeopleAt(keys: readonly string[]): void;
  dispose(): void;
}

const TIER_COLOUR: Record<SeatTier, number> = { classic: 0x8a1f2d, premium: 0x2c3d6e, recliner: 0x4d2c63 };
const MINE = 0xd4af37;
const HAIR = [0x16110e, 0x1d1712, 0x0f0d0c, 0x2a1f18, 0x332a24, 0x58504a];
const CLOTHES = [0x2b3346, 0x5a1e24, 0x1f3b33, 0x3d3a46, 0x6b5a3a, 0x20242c, 0x46301f, 0x5c5f66];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function buildAuditorium(opts: AuditoriumOptions): Auditorium {
  const { layout, taken } = opts;
  const mine = opts.mine ?? new Set<string>();
  const box = hallBox(layout);
  const W = box.width;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020203);
  scene.fog = new THREE.FogExp2(0x050507, 0.018);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const geo = <T extends THREE.BufferGeometry>(g: T) => (geometries.push(g), g);
  const mat = <T extends THREE.Material>(m: T) => (materials.push(m), m);
  let drawables = 0;
  const add = (o: THREE.Object3D) => { scene.add(o); drawables++; return o; };
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const colour = new THREE.Color();
  const place = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0) => {
    q.setFromEuler(new THREE.Euler(rx, 0, 0));
    mesh.setMatrixAt(i, m4.compose(v.set(x, y, z), q, s.set(sx, sy, sz)));
  };

  // ---- Lights: dim house lights plus the picture's own glow.
  scene.add(new THREE.HemisphereLight(0x6a7092, 0x1a1214, 1.1));
  const centre = screenCentre(layout);
  const glow = new THREE.PointLight(0xffffff, 6, 0, 0.5);
  glow.position.set(0, centre.y, 2.2);
  scene.add(glow);
  const fill = new THREE.PointLight(0xffd9a0, 3.2, 0, 0.6); // warm spill from the booth and aisle lights at the back
  fill.position.set(0, box.height - 0.5, box.depth - 0.5);
  scene.add(fill);

  // ---- Shell: front wall, side walls, back wall, ceiling, front floor.
  const wallMat = mat(new THREE.MeshLambertMaterial({ color: 0x1b1a22 }));
  const darkMat = mat(new THREE.MeshLambertMaterial({ color: 0x07070a }));
  const ceilingMat = mat(new THREE.MeshLambertMaterial({ color: 0x0d0d12 }));
  const floorMat = mat(new THREE.MeshLambertMaterial({ color: 0x2a1418 }));
  const plane = geo(new THREE.PlaneGeometry(1, 1));
  const shell = (material: THREE.Material, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0) => {
    const mesh = new THREE.Mesh(plane, material);
    mesh.scale.set(w, h, 1);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0, 'YXZ');
    return add(mesh);
  };
  shell(darkMat, W, box.height, 0, box.height / 2, 0); // front (masking) wall
  shell(wallMat, box.depth, box.height, -W / 2, box.height / 2, box.depth / 2, Math.PI / 2);
  shell(wallMat, box.depth, box.height, W / 2, box.height / 2, box.depth / 2, -Math.PI / 2);
  shell(wallMat, W, box.height, 0, box.height / 2, box.depth, Math.PI);
  shell(ceilingMat, W, box.depth, 0, box.height, box.depth / 2, 0, Math.PI / 2);
  shell(floorMat, W, box.depth, 0, 0, box.depth / 2, 0, -Math.PI / 2);

  // ---- Screen with a thin black border.
  const screenMat = mat(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  if (opts.screenTexture) screenMat.map = opts.screenTexture;
  const screen = new THREE.Mesh(geo(new THREE.PlaneGeometry(layout.screen.width, layout.screen.height)), screenMat);
  screen.position.set(0, centre.y, 0.03);
  add(screen);
  const border = shell(mat(new THREE.MeshBasicMaterial({ color: 0x000000 })), layout.screen.width + 0.24, layout.screen.height + 0.24, 0, centre.y, 0.02);
  border.renderOrder = -1;

  // ---- Stage below the screen and curtains beside it.
  const stageDepth = Math.min(1.2, (layout.rows[0]?.distance ?? 4) * 0.25);
  const stageHeight = Math.min(0.6, Math.max(0.2, layout.screen.bottom - 0.6));
  const stage = new THREE.Mesh(geo(new THREE.BoxGeometry(W, stageHeight, stageDepth)), mat(new THREE.MeshLambertMaterial({ color: 0x111014 })));
  stage.position.set(0, stageHeight / 2, stageDepth / 2);
  add(stage);
  const curtainWidth = (W - layout.screen.width) / 2 - 0.25;
  if (curtainWidth > 0.3) {
    const g = geo(new THREE.PlaneGeometry(curtainWidth, box.height, Math.max(8, Math.round(curtainWidth * 14)), 1));
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 18) * 0.06 + Math.sin(pos.getX(i) * 5.3) * 0.04);
    g.computeVertexNormals();
    const curtainMat = mat(new THREE.MeshLambertMaterial({ color: 0x4a0c14, side: THREE.DoubleSide }));
    for (const side of [-1, 1]) {
      const c = new THREE.Mesh(g, curtainMat);
      c.position.set(side * (W / 2 - curtainWidth / 2), box.height / 2, 0.12);
      add(c);
    }
  }

  // ---- Stepped floor: one tread per row (instanced box).
  const rows = layout.rows;
  const unitBox = geo(new THREE.BoxGeometry(1, 1, 1));
  const treads = new THREE.InstancedMesh(unitBox, floorMat, Math.max(1, rows.length));
  const rowStart = rows.map((r) => r.distance - 0.62);
  rows.forEach((row, i) => {
    const z0 = rowStart[i];
    const z1 = i + 1 < rows.length ? rowStart[i + 1] : box.depth;
    const h = Math.max(0.01, rowFloor(row));
    place(treads, i, 0, h / 2, (z0 + z1) / 2, W, h, z1 - z0);
  });
  treads.count = rows.length;
  add(treads);

  // ---- Seats: cushion, back and arm, one instance each per seat.
  const all = rows.flatMap((row) => row.positions.filter((p) => p.kind === 'seat').map((seat) => ({ row, seat })));
  const seatMat = mat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const cushions = new THREE.InstancedMesh(unitBox, seatMat, Math.max(1, all.length));
  const backs = new THREE.InstancedMesh(geo(new THREE.BoxGeometry(1, 1, 1, 1, 1, 1)), seatMat, Math.max(1, all.length));
  const arms = new THREE.InstancedMesh(unitBox, mat(new THREE.MeshLambertMaterial({ color: 0x141418 })), Math.max(1, all.length));
  all.forEach(({ row, seat }, i) => {
    if (seat.kind !== 'seat') return;
    const f = rowFloor(row);
    const big = seat.tier === 'recliner' ? 1.08 : 1;
    place(cushions, i, seat.x, f + 0.44, row.distance + 0.12, 0.5 * big, 0.13, 0.5 * big);
    place(backs, i, seat.x, f + 0.76, row.distance + 0.42, 0.52 * big, 0.66 * big, 0.11, -0.18);
    place(arms, i, seat.x - 0.28, f + 0.62, row.distance + 0.16, 0.06, 0.07, 0.5);
    colour.setHex(mine.has(seat.key) ? MINE : TIER_COLOUR[seat.tier]);
    cushions.setColorAt(i, colour);
    backs.setColorAt(i, colour);
  });
  for (const m of [cushions, backs, arms]) { m.count = all.length; add(m); }

  // ---- People in taken seats: head (sphere) and shoulders (rounded box), coloured per seat for variety.
  const people = all.filter(({ seat }) => seat.kind === 'seat' && taken.has(seat.key) && !mine.has(seat.key));
  const headGeo = geo(new THREE.SphereGeometry(0.5, 14, 10));
  const shoulderGeo = geo(new THREE.CapsuleGeometry(0.5, 1, 4, 10));
  shoulderGeo.rotateZ(Math.PI / 2);
  const peopleMat = mat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const heads = new THREE.InstancedMesh(headGeo, peopleMat, Math.max(1, people.length));
  const shoulders = new THREE.InstancedMesh(shoulderGeo, peopleMat, Math.max(1, people.length));
  people.forEach(({ row, seat }, i) => {
    if (seat.kind !== 'seat') return;
    const h = hash(seat.key);
    const lean = ((h >> 8) % 7 - 3) * 0.012;
    const tall = ((h >> 4) % 5 - 2) * 0.02;
    const headTop = row.eyeHeight + HEAD_ABOVE_EYE + tall;
    place(heads, i, seat.x + lean, headTop - 0.115, row.distance + 0.06, 0.16, 0.23, 0.2);
    place(shoulders, i, seat.x + lean * 0.5, row.eyeHeight - 0.34 + tall, row.distance + 0.14, 0.2, 0.22, 0.22);
    heads.setColorAt(i, colour.setHex(HAIR[h % HAIR.length]));
    shoulders.setColorAt(i, colour.setHex(CLOTHES[(h >> 3) % CLOTHES.length]));
  });
  heads.count = shoulders.count = people.length;
  const personIndex = new Map(people.map(({ seat }, i) => [(seat as { key: string }).key, i]));
  const headMatrices = Float32Array.from(heads.instanceMatrix.array);
  const shoulderMatrices = Float32Array.from(shoulders.instanceMatrix.array);
  let hidden: number[] = [];
  if (people.length) { add(heads); add(shoulders); }

  // ---- Aisle step lights (amber, unlit material so they glow) and wall sconces.
  const aisles = aisleCentres(layout);
  const lightMat = mat(new THREE.MeshBasicMaterial({ color: 0xffb54a, toneMapped: false }));
  const stepLights = new THREE.InstancedMesh(unitBox, lightMat, Math.max(1, aisles.length * rows.length + 2 * rows.length));
  let n = 0;
  rows.forEach((row, i) => {
    const y = Math.max(0.03, rowFloor(row) - 0.05);
    for (const x of aisles) place(stepLights, n++, x, y, rowStart[i] + 0.012, 0.32, 0.025, 0.02);
    for (const side of [-1, 1]) place(stepLights, n++, side * (W / 2 - 0.02), rowFloor(row) + 0.06, row.distance, 0.02, 0.03, 0.5);
  });
  stepLights.count = n;
  add(stepLights);

  const panelCount = Math.max(1, Math.floor(box.depth / 2.2));
  const panels = new THREE.InstancedMesh(unitBox, mat(new THREE.MeshLambertMaterial({ color: 0x2b2733 })), panelCount * 2);
  const sconces = new THREE.InstancedMesh(unitBox, mat(new THREE.MeshBasicMaterial({ color: 0xffc98a, toneMapped: false })), panelCount * 2);
  let p = 0;
  for (let k = 0; k < panelCount; k++) {
    const z = 1.6 + k * 2.2;
    if (z > box.depth - 0.8) break;
    for (const side of [-1, 1]) {
      place(panels, p, side * (W / 2 - 0.05), box.height * 0.52, z, 0.08, box.height * 0.6, 1.5);
      place(sconces, p, side * (W / 2 - 0.06), box.height * 0.86, z, 0.04, 0.12, 0.3);
      p++;
    }
  }
  panels.count = sconces.count = p;
  add(panels); add(sconces);

  // ---- Exit signs by the screen.
  const exitMat = mat(new THREE.MeshBasicMaterial({ color: 0x2bd46a, toneMapped: false }));
  for (const side of [-1, 1]) {
    const exit = new THREE.Mesh(unitBox, exitMat);
    exit.scale.set(0.5, 0.18, 0.04);
    exit.position.set(side * (W / 2 - 0.6), Math.min(box.height - 0.4, 2.6), 0.1);
    add(exit);
  }

  // ---- Projector beam from the booth window to the screen corners (additive, very faint haze).
  const booth = new THREE.Vector3(0, box.height - 0.7, box.depth - 0.02);
  const sw = layout.screen.width / 2;
  const sb = layout.screen.bottom;
  const st = layout.screen.bottom + layout.screen.height;
  const beamGeo = geo(new THREE.BufferGeometry());
  beamGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    booth.x, booth.y, booth.z, -sw, sb, 0.04, sw, sb, 0.04,
    booth.x, booth.y, booth.z, sw, sb, 0.04, sw, st, 0.04,
    booth.x, booth.y, booth.z, sw, st, 0.04, -sw, st, 0.04,
    booth.x, booth.y, booth.z, -sw, st, 0.04, -sw, sb, 0.04,
  ], 3));
  const beamMat = mat(new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0.012, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  const beam = new THREE.Mesh(beamGeo, beamMat);
  add(beam);
  const port = new THREE.Mesh(unitBox, mat(new THREE.MeshBasicMaterial({ color: 0xfff4dc, toneMapped: false })));
  port.scale.set(0.5, 0.3, 0.02);
  port.position.copy(booth);
  add(port);

  const hallArea = W * box.depth;
  return {
    scene,
    screen,
    glow,
    beam,
    counts: { seats: all.length, heads: people.length, stepLights: n, drawables },
    setPictureLight(r, g, b, brightness) {
      glow.color.setRGB(r, g, b);
      glow.intensity = (4 + hallArea * 0.006) * (0.35 + brightness * 1.3);
      beamMat.color.setRGB(0.55 + r * 0.45, 0.55 + g * 0.45, 0.55 + b * 0.45);
      beamMat.opacity = 0.006 + brightness * 0.014;
    },
    hidePeopleAt(keys) {
      const next = keys.map((k) => personIndex.get(k)).filter((i): i is number => i !== undefined);
      if (next.length === hidden.length && next.every((i, j) => i === hidden[j])) return;
      for (const i of hidden) {
        heads.instanceMatrix.array.set(headMatrices.subarray(i * 16, i * 16 + 16), i * 16);
        shoulders.instanceMatrix.array.set(shoulderMatrices.subarray(i * 16, i * 16 + 16), i * 16);
      }
      for (const i of next) {
        heads.setMatrixAt(i, m4.makeScale(0, 0, 0));
        shoulders.setMatrixAt(i, m4);
      }
      hidden = next;
      heads.instanceMatrix.needsUpdate = shoulders.instanceMatrix.needsUpdate = true;
    },
    setScreenTexture(texture) {
      screenMat.map = texture;
      screenMat.needsUpdate = true;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const m of [treads, cushions, backs, arms, heads, shoulders, stepLights, panels, sconces]) m.dispose();
    },
  };
}

