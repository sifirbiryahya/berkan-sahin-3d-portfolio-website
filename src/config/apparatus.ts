import type { Vec3 } from "@/lib/geometry";

/**
 * Apparatus the character can use by itself (stage 12C, docs/adr/0019): a slide it climbs and
 * slides down, a monkey bar it hangs from. Each one is a route: a polyline of keyframes in world
 * coordinates that the body follows while a posture is shown. Plain data and types; the walking of
 * the route is `src/three/life/apparatus`.
 */

/** The postures a route may show (the body's own posture type in `pose.ts` includes them). */
export type RoutePosture = "stand" | "climb" | "hang" | "slide";

/** One stretch of a route: where it goes, how fast, what the body looks like meanwhile. */
export interface RouteStep {
  /** The end of the stretch (the body's feet, in world coordinates; the sitter's seat for a slide). */
  to: Vec3;
  posture: RoutePosture;
  /** Speed at the start of the stretch (m/s). */
  speedMps: number;
  /** Speed at its end (m/s); the speed changes steadily. The same speed when left out. */
  endSpeedMps?: number;
  /** The body leans with the slope of the stretch (a sitter on a chute). */
  followSlope?: boolean;
}

export interface ApparatusRouteSpec {
  /** Where the route begins (the ground in front of the apparatus). */
  start: Vec3;
  steps: readonly RouteStep[];
  /** The facing at the end, in degrees (0 = +z). */
  exitYawDeg: number;
}

export interface Apparatus {
  id: string;
  /** Turkish name, shown in the list and said by the status. */
  label: string;
  /** Where the character walks to before it starts. */
  approach: Vec3;
  /** Click volume: an upright cylinder. */
  click: { center: Vec3; radiusM: number; heightM: number };
  route: ApparatusRouteSpec;
  /** What a screen reader hears when it is started and when its route is done. */
  text: { started: string; done: string };
}

/** How a route is walked. */
export const ROUTE = {
  /**
   * The facing (and the lean of a seat on a slope) turns from one stretch's to the next over this
   * long at the start of the next stretch.
   */
  turnS: 0.3,
  /** A stretch shorter than this (metres) has no direction of its own: it keeps the one before. */
  minDirectionM: 1e-3,
} as const;
