import type { Vec3 } from "@/lib/geometry";

import type { GroundPoint } from "../navigation/shapes";

/** A ray that is closer to parallel with the ground than this never meets it in a useful place. */
const MIN_DOWNWARD_SLOPE = 1e-6;

/**
 * Where a ray meets the horizontal ground plane `y = planeY`; null when it points level or upward
 * (above the horizon), the plane lies behind the ray's origin or the hit is farther than
 * `maxDistance` along the ray (a ray near the horizon lands absurdly far away). Pure maths: the picking needs no
 * mesh in the scene, so a click on a house maps to the ground point the pixel looks at.
 */
export function intersectGroundPlane(
  origin: Vec3,
  direction: Vec3,
  planeY: number,
  maxDistance = Infinity,
): GroundPoint | null {
  if (Math.abs(direction.y) < MIN_DOWNWARD_SLOPE) return null;
  const distance = (planeY - origin.y) / direction.y;
  if (distance < 0 || distance > maxDistance) return null;
  return { x: origin.x + direction.x * distance, z: origin.z + direction.z * distance };
}

export interface PixelRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Pointer position in normalised device coordinates (-1..1, y up) relative to an element's box.
 * Uses the element's CSS box, so it is right at any device pixel ratio or page zoom. Null when the
 * box has no size.
 */
export function pointerToNdc(
  clientX: number,
  clientY: number,
  rect: PixelRect,
): { x: number; y: number } | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    x: ((clientX - rect.left) / rect.width) * 2 - 1,
    y: -(((clientY - rect.top) / rect.height) * 2 - 1),
  };
}
