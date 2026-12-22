// Gyroscope look-around (platform/docs/REAL-HALL-VIEW.md section 5): DeviceOrientationEvent angles → camera
// direction, with quaternion slerp smoothing, recentring and drag offset. Pure maths (no DOM), unit tested.


/** Quaternion [x, y, z, w]. */
export type Quat = [number, number, number, number];

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export const IDENTITY_QUAT: Quat = [0, 0, 0, 1];

export function multiplyQuat(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    ax * bw + aw * bx + ay * bz - az * by,
    ay * bw + aw * by + az * bx - ax * bz,
    az * bw + aw * bz + ax * by - ay * bx,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/** Euler angles (radians) in 'YXZ' order, as three.js Quaternion.setFromEuler does. */
export function quatFromEulerYXZ(x: number, y: number, z: number): Quat {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 - s1 * s2 * c3,
    c1 * c2 * c3 + s1 * s2 * s3,
  ];
}

export function quatFromAxisAngle(axis: [number, number, number], angle: number): Quat {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
}

/**
 * Camera orientation for a device orientation reading (degrees, as in DeviceOrientationEvent) and the screen
 * orientation angle (screen.orientation.angle). Same convention as three.js DeviceOrientationControls: with the
 * phone held upright in portrait, the camera looks out of the back of the phone.
 */
export function deviceQuaternion(alpha: number, beta: number, gamma: number, screenAngle = 0): Quat {
  let q = quatFromEulerYXZ(beta * RAD, alpha * RAD, -gamma * RAD);
  q = multiplyQuat(q, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]); // camera looks out the back of the device, not the top
  return multiplyQuat(q, quatFromAxisAngle([0, 0, 1], -screenAngle * RAD));
}

/** Rotates (0, 0, −1) by q: the camera's forward vector. */
export function forwardOf(q: Quat): [number, number, number] {
  const [x, y, z, w] = q;
  return [-(2 * (x * z + w * y)), -(2 * (y * z - w * x)), -(1 - 2 * (x * x + y * y))];
}

/** Yaw (positive = right) and pitch (positive = up), degrees, of a camera orientation. */
export function yawPitchOf(q: Quat): { yaw: number; pitch: number } {
  const [fx, fy, fz] = forwardOf(q);
  return { yaw: Math.atan2(fx, -fz) * DEG, pitch: Math.asin(Math.max(-1, Math.min(1, fy))) * DEG };
}

/** Camera orientation looking at yaw/pitch (degrees) with no roll. */
export function quatFromYawPitch(yaw: number, pitch: number): Quat {
  // three.js camera: rotation.set(pitch, -yaw, 0, 'YXZ') looks at that direction.
  return quatFromEulerYXZ(pitch * RAD, -yaw * RAD, 0);
}

export function slerp(a: Quat, b: Quat, t: number): Quat {
  let [bx, by, bz, bw] = b;
  let cos = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (cos < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; cos = -cos; }
  if (cos > 0.9995) {
    const r: Quat = [a[0] + (bx - a[0]) * t, a[1] + (by - a[1]) * t, a[2] + (bz - a[2]) * t, a[3] + (bw - a[3]) * t];
    const l = Math.hypot(...r) || 1;
    return [r[0] / l, r[1] / l, r[2] / l, r[3] / l];
  }
  const theta = Math.acos(cos);
  const sin = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / sin;
  const wb = Math.sin(t * theta) / sin;
  return [a[0] * wa + bx * wb, a[1] * wa + by * wb, a[2] * wa + bz * wb, a[3] * wa + bw * wb];
}

/** Low-pass factor for a frame of dt milliseconds with time constant tau: share of the way to the target. */
export function smoothingFactor(dtMs: number, tauMs = 60): number {
  if (dtMs <= 0) return 0;
  return 1 - Math.exp(-dtMs / tauMs);
}

export const wrapDegrees = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/**
 * Head tracking state: readings set a target, every frame moves part of the way towards it (slerp low-pass).
 * The first reading after start() or recentre() becomes "straight at the screen".
 */
export class GyroLook {
  private reference: { yaw: number; pitch: number } | null = null;
  private target: Quat = IDENTITY_QUAT;
  private current: Quat = IDENTITY_QUAT;
  /** Number of readings applied (tests). */
  readings = 0;

  /** Feeds a DeviceOrientationEvent reading. Null angles (no sensor) are ignored. Returns true when used. */
  reading(alpha: number | null, beta: number | null, gamma: number | null, screenAngle = 0): boolean {
    if (alpha === null || beta === null || gamma === null || !Number.isFinite(alpha) || !Number.isFinite(beta) || !Number.isFinite(gamma)) return false;
    const abs = yawPitchOf(deviceQuaternion(alpha, beta, gamma, screenAngle));
    if (!this.reference) this.reference = abs;
    // Not clamped here: combineLook() clamps the final head direction once (a second clamp relative to the
    // reference would stop the pitch short of the limits when the screen is above or below eye level).
    const rel = { yaw: wrapDegrees(abs.yaw - this.reference.yaw), pitch: Math.max(-89, Math.min(89, abs.pitch - this.reference.pitch)) };
    this.target = quatFromYawPitch(rel.yaw, rel.pitch);
    this.readings++;
    return true;
  }

  /** The next reading becomes the new "straight ahead" (double-tap). */
  recentre() {
    this.reference = null;
    this.target = IDENTITY_QUAT;
    this.current = IDENTITY_QUAT;
  }

  /** Moves towards the target; dtMs since the last frame. Returns the smoothed offset in degrees. */
  step(dtMs: number, tauMs = 60): { yaw: number; pitch: number } {
    // At least a quarter of the way per frame, so a reading always shows in the next frame (section 7).
    this.current = slerp(this.current, this.target, Math.max(0.25, smoothingFactor(dtMs, tauMs)));
    return yawPitchOf(this.current);
  }

  offset(): { yaw: number; pitch: number } { return yawPitchOf(this.current); }
}

/**
 * Final head direction: the direction of the screen centre, plus the gyroscope offset, plus the drag offset,
 * clamped relative to the seat pose (yaw ±35°, pitch ±20°).
 */
export function combineLook(base: { yaw: number; pitch: number }, gyro: { yaw: number; pitch: number }, drag: { yaw: number; pitch: number }) {
  return {
    yaw: base.yaw + Math.max(-35, Math.min(35, gyro.yaw + drag.yaw)),
    pitch: base.pitch + Math.max(-20, Math.min(20, gyro.pitch + drag.pitch)),
  };
}
