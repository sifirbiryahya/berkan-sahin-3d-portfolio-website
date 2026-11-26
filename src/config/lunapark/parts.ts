import type { Vec3 } from "@/lib/geometry";

/**
 * The shapes the fun fair's cabin, horse and ship are made of (stage 12F), as plain data: boxes and
 * square beams, each with a colour. The builders turn them into geometry; keeping the measures here
 * keeps them out of the code and next to the numbers they come from.
 */

/** A box centred at `at`, turned by `turn` (radians about x, y and z, about its own middle). */
export interface BoxPart {
  size: Vec3;
  at: Vec3;
  turn?: Vec3;
  color: string;
  /** Drawn with the shiny metal material (chrome, steel, brass) instead of the plain painted one. */
  metal?: boolean;
}

/** A square beam of side `size` from one point to another. */
export interface BeamPart {
  from: Vec3;
  to: Vec3;
  size: number;
  color: string;
  /** Drawn with the shiny metal material (chrome, steel, brass) instead of the plain painted one. */
  metal?: boolean;
}

export const HALF = 1 / 2;

export function vec(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}
