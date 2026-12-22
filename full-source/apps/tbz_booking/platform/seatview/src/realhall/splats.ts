// Gaussian Splat layer for three.js with dark-room relighting (platform/docs/REAL-HALL-VIEW.md sections 2–3).
//
// Rendering: one instanced quad per splat, sorted back to front (worker), projected 2D covariance (EWA splatting),
// premultiplied alpha blending. Splat data lives in an RGBA32UI texture (2 texels per splat, see formats.ts).
//
// Relighting: a GPU pass ("light pass") writes the screen light each splat receives into a texture, one texel per
// face of each splat (front and back of a flat splat), at most 24 times a second (LIGHT_FPS): up to 32 area lights from the trailer's 8×4 grid of colours with
// inverse-square falloff, an emitter cosine, a facing term from the splat's shortest axis and an occlusion term
// through the seat backs of the rows in between; plus the exit and step lights as small point lights. The splat
// shader then shows   albedo × (house-light factor + received light)   (all in linear light).
import * as THREE from 'three';
import type { ScreenQuad } from './manifest.ts';

export const MAX_LIGHTS = 32;
/** Flatness (1 − shortest/middle scale) is multiplied by this, then capped at 1 (lighting.ts uses the same). */
export const FLAT_GAIN = 1.0;
export const MAX_BARRIERS = 40;
export const MAX_POINTS = 24;
/** Splats per row of the light texture (the data texture has two texels per splat, so it is twice as wide). */
const ROW = 1024;

const SPLAT_VERTEX = /* glsl */ `
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uData;
uniform sampler2D uLight;
uniform mat4 uView;
uniform mat4 uProj;
uniform vec2 uFocal;
uniform vec2 uViewport;
uniform float uHouse;
uniform float uLightGain;
uniform vec3 uCameraPos;
in vec3 position;
in float splatIndex;
out vec4 vColor;
out vec2 vPos;

vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toSrgb(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)); }

void main() {
  uint idx = uint(splatIndex + 0.5);
  ivec2 at = ivec2(int(idx & ${ROW - 1}u) * 2, int(idx >> ${Math.log2(ROW)}u));
  uvec4 t0 = texelFetch(uData, at, 0);
  uvec4 t1 = texelFetch(uData, at + ivec2(1, 0), 0);
  vec3 center = uintBitsToFloat(t0.xyz);
  vec4 cam = uView * vec4(center, 1.0);
  vec4 clip = uProj * cam;
  float lim = 1.2 * clip.w;
  float depth = -cam.z;
  if (depth < 0.05 || clip.x < -lim || clip.x > lim || clip.y < -lim || clip.y > lim) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  vec2 a = unpackHalf2x16(t1.x) / 64.0;
  vec2 b = unpackHalf2x16(t1.y) / 64.0;
  vec2 c = unpackHalf2x16(t1.z) / 64.0;
  mat3 Vrk = mat3(a.x, a.y, b.x, a.y, b.y, c.x, b.x, c.x, c.y);
  vec4 rgba = vec4((t0.w) & 255u, (t0.w >> 8) & 255u, (t0.w >> 16) & 255u, t0.w >> 24) / 255.0;
  // The light pass stores the light on both faces of a flat splat; show the face the camera looks at, so the back
  // of a seat (seen from the rows behind) is not lit by a screen it faces away from.
  ivec3 nb = ivec3(int(t1.w & 1023u), int((t1.w >> 10) & 1023u), int((t1.w >> 20) & 1023u));
  nb = (nb << 22) >> 22;
  vec3 N = vec3(nb) / 511.0;
  int side = dot(N, uCameraPos - center) >= 0.0 ? 0 : 1;
  ivec2 lat = ivec2(int(idx & ${ROW - 1}u) * 2 + side, int(idx >> ${Math.log2(ROW)}u));
  vec3 enc = texelFetch(uLight, lat, 0).rgb;
  vec3 received = enc * enc * 4.0;
  // The house-light factor scales the displayed colour (section 3: x0.08), i.e. linear light by factor^2.2.
  vec3 lit = toLinear(rgba.rgb) * (pow(uHouse, 2.2) + received * uLightGain);
  vColor = vec4(toSrgb(lit), rgba.a);
  vPos = position.xy * 3.0;
  // Flat captures use an actual tangent-plane disk. The rasterizer perspective-corrects the Gaussian
  // coordinates across the disk, keeping grazing angles and depth stable as the eye moves between seats.
  if (length(N) > 0.55) {
    vec3 normal = normalize(N);
    vec3 t = normalize(cross(abs(normal.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), normal));
    vec3 b = cross(normal, t);
    float aa = max(dot(t, Vrk * t), 1e-7);
    float ab = dot(t, Vrk * b);
    float bb = max(dot(b, Vrk * b), 1e-7);
    float sx = sqrt(aa);
    vec3 du = t * sx + b * (ab / sx);
    vec3 dv = b * sqrt(max(1e-7, bb - ab * ab / aa));
    vec3 disk = center + du * vPos.x + dv * vPos.y;
    gl_Position = uProj * uView * vec4(disk, 1.0);
  } else {
    mat3 J = mat3(uFocal.x / depth, 0.0, uFocal.x * cam.x / (depth * depth),
                  0.0, uFocal.y / depth, uFocal.y * cam.y / (depth * depth),
                  0.0, 0.0, 0.0);
    mat3 T = transpose(mat3(uView)) * J;
    mat3 cov2d = transpose(T) * Vrk * T;
    cov2d[0][0] += 0.3;
    cov2d[1][1] += 0.3;
    float ca = cov2d[0][0];
    float cb = cov2d[0][1];
    float cc = cov2d[1][1];
    float mid = 0.5 * (ca + cc);
    float radius = sqrt(max(0.25 * (ca - cc) * (ca - cc) + cb * cb, 0.0));
    float l1 = mid + radius;
    float l2 = max(mid - radius, 0.1);
    // Angle of the major axis; an isotropic splat (both terms ~0) has no preferred direction.
    float theta = (abs(cb) + abs(ca - cc) < 1e-6) ? 0.0 : 0.5 * atan(2.0 * cb, ca - cc);
    vec2 dir = vec2(cos(theta), sin(theta));
    vec2 major = min(3.0 * sqrt(l1), 1024.0) * dir;
    vec2 minor = min(3.0 * sqrt(l2), 1024.0) * vec2(-dir.y, dir.x);

    vec2 ndc = clip.xy / clip.w;
    gl_Position = vec4(ndc + (position.x * major + position.y * minor) * 2.0 / uViewport, clip.z / clip.w, 1.0);
  }
}`;

const SPLAT_FRAGMENT = /* glsl */ `
precision highp float;
in vec4 vColor;
in vec2 vPos;
out vec4 fragColor;
void main() {
  float r = dot(vPos, vPos);
  if (r > 9.0) discard;
  float alpha = exp(-0.5 * r) * vColor.a;
  if (alpha < 1.0 / 255.0) discard;
  fragColor = vec4(vColor.rgb * alpha, alpha);
}`;

const LIGHT_VERTEX = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const LIGHT_FRAGMENT = /* glsl */ `
#define FLAT_GAIN ${FLAT_GAIN.toFixed(2)}
precision highp float;
precision highp int;
precision highp usampler2D;
uniform usampler2D uData;
uniform int uCount;
uniform vec3 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightCol[${MAX_LIGHTS}];
uniform int uLights;
uniform int uCols;
uniform int uRows;
uniform float uArea;
uniform vec3 uScreenNormal;
uniform vec2 uBarrier[${MAX_BARRIERS}];
uniform int uBarriers;
uniform bool uOcclusion;
uniform vec3 uPointPos[${MAX_POINTS}];
uniform vec3 uPointCol[${MAX_POINTS}];
uniform int uPoints;
out vec4 fragColor;

float pass(vec3 L, vec3 P) {
  float dz = P.z - L.z;
  if (dz <= 0.2) return 1.0;
  float t = 1.0;
  for (int i = 0; i < ${MAX_BARRIERS}; i++) {
    if (i >= uBarriers) break;
    vec2 b = uBarrier[i];
    if (b.x <= L.z + 0.05 || b.x >= P.z - 0.15) continue;
    float y = L.y + (P.y - L.y) * (b.x - L.z) / dz;
    float below = clamp((b.y - y) / 0.06 + 0.5, 0.0, 1.0);
    t *= 1.0 - 0.85 * below;
  }
  return t;
}

void main() {
  int px = int(gl_FragCoord.x);
  int idx = int(gl_FragCoord.y) * ${ROW} + px / 2;
  // Texel 0: the face the normal points to; texel 1: the opposite face.
  float sideSign = (px & 1) == 0 ? 1.0 : -1.0;
  if (idx >= uCount) { fragColor = vec4(0.0); return; }
  ivec2 at = ivec2((idx % ${ROW}) * 2, idx / ${ROW});
  uvec4 t0 = texelFetch(uData, at, 0);
  uvec4 t1 = texelFetch(uData, at + ivec2(1, 0), 0);
  vec3 P = uintBitsToFloat(t0.xyz);
  // Normal × flatness, three 10-bit signed fields.
  ivec3 nb = ivec3(int(t1.w & 1023u), int((t1.w >> 10) & 1023u), int((t1.w >> 20) & 1023u));
  nb = (nb << 22) >> 22;
  vec3 N = vec3(nb) / 511.0;
  // A splat's flatness (1 − shortest/middle scale) decides how much of its light is one-sided.
  float fl = min(1.0, length(N) * FLAT_GAIN);
  vec3 n = length(N) > 0.0 ? normalize(N) : vec3(0.0);
  // Seat-back occlusion depends on the light's height only (rows span the hall), so it is computed once per grid row.
  float rowPass[4];
  for (int r = 0; r < 4; r++) rowPass[r] = 1.0;
  if (uOcclusion) {
    for (int r = 0; r < 4; r++) {
      if (r >= uRows) break;
      rowPass[r] = pass(uLightPos[r * uCols], P);
    }
  }
  vec3 E = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLights) break;
    vec3 d = P - uLightPos[i];
    float d2 = max(0.25, dot(d, d));
    vec3 dir = d * inversesqrt(d2);
    float emit = max(0.0, dot(dir, uScreenNormal));
    // Light reaches the face whose normal points back towards the light (−dir).
    float direct = max(0.0, -sideSign * dot(n, dir));
    // A little secondary scatter reaches the backs of nearby seats even when they face away from the screen.
    float facing = (1.0 - fl) + fl * (0.07 + 0.93 * direct);
    int r = i / uCols;
    float t = r == 0 ? rowPass[0] : r == 1 ? rowPass[1] : r == 2 ? rowPass[2] : rowPass[3];
    E += uLightCol[i] * (uArea * emit * facing * t / (3.14159265 * d2));
  }
  for (int i = 0; i < ${MAX_POINTS}; i++) {
    if (i >= uPoints) break;
    vec3 d = P - uPointPos[i];
    float d2 = max(0.04, dot(d, d));
    E += uPointCol[i] / (3.14159265 * d2);
  }
  fragColor = vec4(sqrt(clamp(E / 4.0, 0.0, 1.0)), 1.0);
}`;

export interface LightSetup {
  quad: ScreenQuad;
  /** Light centres (row 0 = top), cols × rows, and area per cell. */
  positions: [number, number, number][];
  cols: number;
  rows: number;
  area: number;
  barriers: { z: number; top: number }[];
  occlusion: boolean;
  points: { position: [number, number, number]; color: [number, number, number] }[];
}

export interface SplatLayer {
  mesh: THREE.Mesh;
  count: number;
  setOrder(order: Float32Array): void;
  /** Linear RGB per light (cols × rows × 3). Runs the light pass. */
  updateLight(renderer: THREE.WebGLRenderer, colours: Float32Array): void;
  setHouse(factor: number): void;
  setGain(gain: number): void;
  setViewport(camera: THREE.PerspectiveCamera, width: number, height: number): void;
  dispose(): void;
}

export function createSplatLayer(packed: Uint32Array, count: number, setup: LightSetup): SplatLayer {
  const rows = Math.max(1, Math.ceil(count / ROW));
  const data = new Uint32Array(ROW * 2 * rows * 4);
  data.set(packed.subarray(0, count * 8));
  const dataTex = new THREE.DataTexture(data, ROW * 2, rows, THREE.RGBAIntegerFormat, THREE.UnsignedIntType);
  dataTex.internalFormat = 'RGBA32UI';
  dataTex.minFilter = dataTex.magFilter = THREE.NearestFilter;
  dataTex.generateMipmaps = false;
  dataTex.needsUpdate = true;

  const target = new THREE.WebGLRenderTarget(ROW * 2, rows, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });

  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const order = new Float32Array(count);
  for (let i = 0; i < count; i++) order[i] = i;
  const indexAttr = new THREE.InstancedBufferAttribute(order, 1);
  indexAttr.setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('splatIndex', indexAttr);
  quad.instanceCount = count;

  const material = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: SPLAT_VERTEX,
    fragmentShader: SPLAT_FRAGMENT,
    uniforms: {
      uData: { value: dataTex },
      uLight: { value: target.texture },
      uView: { value: new THREE.Matrix4() },
      uProj: { value: new THREE.Matrix4() },
      uFocal: { value: new THREE.Vector2(1, 1) },
      uViewport: { value: new THREE.Vector2(1, 1) },
      uHouse: { value: 0.08 },
      uLightGain: { value: 1.0 },
      uCameraPos: { value: new THREE.Vector3() },
    },
    transparent: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(quad, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  // ---- Light pass: one fragment per splat.
  const lightPos = new Float32Array(MAX_LIGHTS * 3);
  setup.positions.slice(0, MAX_LIGHTS).forEach((p, i) => lightPos.set(p, i * 3));
  const barrier = new Float32Array(MAX_BARRIERS * 2);
  setup.barriers.slice(0, MAX_BARRIERS).forEach((b, i) => barrier.set([b.z, b.top], i * 2));
  const pointPos = new Float32Array(MAX_POINTS * 3);
  const pointCol = new Float32Array(MAX_POINTS * 3);
  setup.points.slice(0, MAX_POINTS).forEach((p, i) => { pointPos.set(p.position, i * 3); pointCol.set(p.color, i * 3); });
  const lightMaterial = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: LIGHT_VERTEX,
    fragmentShader: LIGHT_FRAGMENT,
    uniforms: {
      uData: { value: dataTex },
      uCount: { value: count },
      uLightPos: { value: lightPos },
      uLightCol: { value: new Float32Array(MAX_LIGHTS * 3) },
      uLights: { value: Math.min(MAX_LIGHTS, setup.positions.length) },
      uCols: { value: setup.cols },
      uRows: { value: Math.min(4, setup.rows) },
      uArea: { value: setup.area },
      uScreenNormal: { value: new THREE.Vector3(...setup.quad.normal) },
      uBarrier: { value: barrier },
      uBarriers: { value: Math.min(MAX_BARRIERS, setup.barriers.length) },
      uOcclusion: { value: setup.occlusion },
      uPointPos: { value: pointPos },
      uPointCol: { value: pointCol },
      uPoints: { value: Math.min(MAX_POINTS, setup.points.length) },
    },
    depthTest: false,
    depthWrite: false,
  });
  const fsGeo = new THREE.BufferGeometry();
  fsGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const fs = new THREE.Mesh(fsGeo, lightMaterial);
  fs.frustumCulled = false;
  const lightScene = new THREE.Scene();
  lightScene.add(fs);
  const lightCam = new THREE.Camera();

  return {
    mesh,
    count,
    setOrder(o) {
      if (o.length !== count) return;
      indexAttr.array = o;
      indexAttr.needsUpdate = true;
    },
    updateLight(renderer, colours) {
      (lightMaterial.uniforms.uLightCol.value as Float32Array).set(colours.subarray(0, MAX_LIGHTS * 3));
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(lightScene, lightCam);
      renderer.setRenderTarget(prev);
    },
    setHouse(f) { material.uniforms.uHouse.value = f; },
    setGain(g) { material.uniforms.uLightGain.value = g; },
    setViewport(camera, width, height) {
      material.uniforms.uView.value.copy(camera.matrixWorldInverse);
      material.uniforms.uCameraPos.value.setFromMatrixPosition(camera.matrixWorld);
      material.uniforms.uProj.value.copy(camera.projectionMatrix);
      material.uniforms.uViewport.value.set(width, height);
      material.uniforms.uFocal.value.set(camera.projectionMatrix.elements[0] * width / 2, camera.projectionMatrix.elements[5] * height / 2);
    },
    dispose() {
      quad.dispose();
      material.dispose();
      dataTex.dispose();
      target.dispose();
      fsGeo.dispose();
      lightMaterial.dispose();
    },
  };
}
