import { degToRad } from "@/lib/geometry";

import type { NavObstacle } from "@/config/navigation";
import type { CircleObstacle, RectObstacle } from "@/config/world";

/** A point on the ground plane (a `Vec3` fits: y is ignored). */
export interface GroundPoint {
  x: number;
  z: number;
}

/** Signed distance from a point to a circle's edge: negative inside. */
export function distanceToCircle(point: GroundPoint, circle: CircleObstacle): number {
  return Math.hypot(point.x - circle.center.x, point.z - circle.center.z) - circle.radius;
}

/**
 * Signed distance from a point to a rectangle's outline: negative inside. The rectangle is turned
 * by `yawDeg` the way a house is (yaw 0: `width` along x, `depth` along z; see `config/world.ts`).
 */
export function distanceToRect(point: GroundPoint, rect: RectObstacle): number {
  const yaw = degToRad(rect.yawDeg);
  const dx = point.x - rect.center.x;
  const dz = point.z - rect.center.z;
  // Into the rectangle's own frame (x along the facade, z towards the front).
  const localX = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const localZ = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const overX = Math.abs(localX) - rect.width / 2;
  const overZ = Math.abs(localZ) - rect.depth / 2;
  const outside = Math.hypot(Math.max(overX, 0), Math.max(overZ, 0));
  const inside = Math.min(Math.max(overX, overZ), 0);
  return outside + inside;
}

export function distanceToObstacle(point: GroundPoint, obstacle: NavObstacle): number {
  return obstacle.kind === "rect"
    ? distanceToRect(point, obstacle)
    : distanceToCircle(point, obstacle);
}

/** Smallest signed distance to any obstacle (Infinity when there are none). */
export function distanceToNearest(point: GroundPoint, obstacles: readonly NavObstacle[]): number {
  let nearest = Infinity;
  for (const obstacle of obstacles) {
    nearest = Math.min(nearest, distanceToObstacle(point, obstacle));
  }
  return nearest;
}
