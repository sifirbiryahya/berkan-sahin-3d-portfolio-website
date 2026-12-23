import type { RideSpec } from "@/config/lunapark/rides";
import type { Vec3 } from "@/lib/geometry";

/**
 * The stairs and the platform a ride is boarded from (stage 18, `RideSpec.walkway`), in pure maths:
 * where the character's feet are after walking some way from the boarding point, and which way it
 * faces. Nothing is allocated per call.
 */

export interface WalkwaySpot {
  /** The feet, in the world. */
  x: number;
  y: number;
  z: number;
  /** The way the walker faces (radians, 0 = +z). */
  yaw: number;
  /** The walker has come to the end it was going to. */
  done: boolean;
}

function legM(ax: number, az: number, to: Vec3): number {
  return Math.hypot(to.x - ax, to.z - az);
}

/** The whole way from the boarding point to beside the seat (metres on the ground plan). */
export function walkwayLengthM(spec: RideSpec): number {
  let { x, z } = spec.boarding;
  let total = 0;
  for (const point of spec.walkway ?? []) {
    total += legM(x, z, point);
    x = point.x;
    z = point.z;
  }
  return total;
}

/**
 * Where the walker is `walkedM` from the boarding point (kept between the two ends), facing the seat
 * end, or the boarding point when it walks `down`. Written into `out`.
 */
export function walkwaySpot(
  spec: RideSpec,
  walkedM: number,
  down: boolean,
  out: WalkwaySpot,
): WalkwaySpot {
  let { x, z } = spec.boarding;
  let y = 0;
  let left = Math.max(walkedM, 0);
  let dx = 0;
  let dz = 0;
  out.done = down && walkedM <= 0;
  let arrived = true;
  for (const point of spec.walkway ?? []) {
    const length = legM(x, z, point);
    if (length > 0) {
      dx = point.x - x;
      dz = point.z - z;
    }
    if (left < length) {
      const t = left / length;
      x += (point.x - x) * t;
      y += (point.y - y) * t;
      z += (point.z - z) * t;
      arrived = false;
      break;
    }
    left -= length;
    ({ x, y, z } = point);
  }
  if (!down) out.done = arrived;
  out.x = x;
  out.y = y;
  out.z = z;
  out.yaw = down ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
  return out;
}
