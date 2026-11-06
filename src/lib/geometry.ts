/** A point or vector in world space, in metres. +x east (towards the sea), +y up, +z south. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const DEGREES_TO_RADIANS = Math.PI / 180;
const RADIANS_TO_DEGREES = 180 / Math.PI;

/** One full turn in radians. */
export const FULL_TURN = Math.PI * 2;

export function degToRad(degrees: number): number {
  return degrees * DEGREES_TO_RADIANS;
}

export function radToDeg(radians: number): number {
  return radians * RADIANS_TO_DEGREES;
}

/**
 * The point `distance` metres in front of `origin` for an object turned by `yawDeg` about the
 * vertical axis. An object with yaw 0 faces +z; a positive yaw turns it towards +x (so
 * forward = (sin yaw, cos yaw) on the ground plane). Height is kept.
 */
export function pointAhead(origin: Vec3, yawDeg: number, distance: number): Vec3 {
  const yaw = degToRad(yawDeg);
  return {
    x: origin.x + Math.sin(yaw) * distance,
    y: origin.y,
    z: origin.z + Math.cos(yaw) * distance,
  };
}

/** Distance on the ground plane (y is ignored). */
export function groundDistance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Yaw (degrees) that makes an object at `from` face `to`, using the same convention as above. */
export function yawFacing(from: Vec3, to: Vec3): number {
  return radToDeg(Math.atan2(to.x - from.x, to.z - from.z));
}
