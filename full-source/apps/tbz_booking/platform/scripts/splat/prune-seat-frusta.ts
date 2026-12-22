import { matrixScale, transformPoint, type Vec3Tuple } from '../../seatview/src/realhall/manifest.ts';
import type { SplatData } from '../../seatview/src/realhall/formats.ts';

/**
 * Conservative union of seat-to-screen view cones, including permitted head turns, lean and the 3σ splat radius.
 * Parameterized by the smallest supported viewport aspect. Wide sidewalls may remain visible during look-around.
 */
export function pruneSeatFrusta(data: SplatData, transform: number[], eyes: Vec3Tuple[], screen: Vec3Tuple): SplatData {
  if (!eyes.length) return data;
  const axes = eyes.map(([x, y, z]) => {
    const dx = screen[0] - x, dy = screen[1] - y, dz = screen[2] - z;
    const length = Math.hypot(dx, dy, dz) || 1;
    return { x, y, z, fx: dx / length, fy: dy / length, fz: dz / length };
  });
  // The 70° short axis at 390x844 gives a 59° diagonal half-angle. Add maximum head rotation
  // and neutral-pitch variation, and use a conservative 110° cone before testing the splat's extent.
  const cone = Math.cos(110 * Math.PI / 180);
  const scale = matrixScale(transform);
  const out = {
    count: 0,
    positions: new Float32Array(data.positions.length),
    scales: new Float32Array(data.scales.length),
    rotations: new Float32Array(data.rotations.length),
    colors: new Uint8Array(data.colors.length),
  };
  for (let i = 0; i < data.count; i++) {
    const p = i * 3;
    const [x, y, z] = transformPoint(transform, [data.positions[p], data.positions[p + 1], data.positions[p + 2]]);
    const radius = 0.22 + 3 * scale * Math.max(data.scales[p], data.scales[p + 1], data.scales[p + 2]);
    const visible = axes.some((eye) => {
      const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
      const distance = Math.hypot(dx, dy, dz);
      return distance < radius || dx * eye.fx + dy * eye.fy + dz * eye.fz + 2 * radius >= cone * distance;
    });
    if (!visible) continue;
    const n = out.count++;
    out.positions.set(data.positions.subarray(p, p + 3), n * 3);
    out.scales.set(data.scales.subarray(p, p + 3), n * 3);
    out.rotations.set(data.rotations.subarray(i * 4, i * 4 + 4), n * 4);
    out.colors.set(data.colors.subarray(i * 4, i * 4 + 4), n * 4);
  }
  return out;
}
