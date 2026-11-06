import { clamp01, smoothstep } from "./math";

/**
 * Pure maths of the baked ambient occlusion: how dark a vertex gets near something that blocks the
 * sky (a wall's foot, an eave, the rim of a basin). The result is a colour multiplier: 1 = open sky,
 * `1 - strength` = fully in the crease.
 */

/** Multiplier for a point `distance` metres from the occluder: darkest at 0, fully open at `radius`. */
export function contactAo(distance: number, radius: number, strength: number): number {
  if (radius <= 0) return 1;
  const closeness = 1 - smoothstep(0, radius, Math.max(0, distance));
  return 1 - strength * clamp01(closeness);
}

/** An oriented rectangle on the ground (a house footprint). Width runs along local x, depth along z. */
export interface FootprintRect {
  x: number;
  z: number;
  /** Turn about the vertical axis in radians (the house yaw). */
  yaw: number;
  halfWidth: number;
  halfDepth: number;
}

/** Distance from a ground point to the outside of a rectangle (0 inside or on the edge). */
export function distanceToRect(x: number, z: number, rect: FootprintRect): number {
  const dx = x - rect.x;
  const dz = z - rect.z;
  const cos = Math.cos(rect.yaw);
  const sin = Math.sin(rect.yaw);
  // Into the rectangle's frame: the inverse of a turn about y by `yaw`.
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;
  const outsideX = Math.max(Math.abs(localX) - rect.halfWidth, 0);
  const outsideZ = Math.max(Math.abs(localZ) - rect.halfDepth, 0);
  return Math.hypot(outsideX, outsideZ);
}

/** Distance from a ground point to the outside of a circle (0 inside or on the edge). */
export function distanceToCircle(
  x: number,
  z: number,
  centerX: number,
  centerZ: number,
  radius: number,
): number {
  return Math.max(Math.hypot(x - centerX, z - centerZ) - radius, 0);
}

/**
 * Heights where a falloff of `radius` needs vertices: `from` itself is where the crease is, and
 * every step (a share of the radius, 0..1) moves away from it in `direction` (1 up, -1 down).
 */
export function falloffLevels(
  from: number,
  radius: number,
  steps: readonly number[],
  direction: 1 | -1,
): number[] {
  return steps.map((step) => from + direction * radius * step);
}
