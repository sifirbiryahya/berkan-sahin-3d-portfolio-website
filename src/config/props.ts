import { degToRad, groundDistance, type Vec3 } from "@/lib/geometry";

import { HOUSE } from "./builders";
import { COAST_X, FOUNTAIN, WORLD_HOUSE_LIST, type WorldHouse } from "./world";

/**
 * Small props of the square: dimensions of their builders and where they stand. Plain data. Layouts
 * are authored (trees, fences, quay lanterns) or derived from the house placements (porch planters
 * and lanterns); `src/three/builders/props.test.ts` checks the keep-out rules below.
 */

export interface PropSpot {
  x: number;
  z: number;
  yawDeg?: number;
  scale?: number;
}

export type TreeKind = "round" | "cypress";

export const TREE = {
  trunk: { radiusTop: 0.16, radiusBottom: 0.26, height: 1.8, segments: 5 },
  round: {
    detail: 1,
    jitter: 0.2,
    /** Crown blobs: radius, centre height and horizontal offset. */
    blobs: [
      { radius: 1.5, y: 3, x: 0, z: 0 },
      { radius: 1.15, y: 4.1, x: 0.5, z: 0.3 },
      { radius: 0.95, y: 3.4, x: -0.8, z: -0.4 },
    ],
  },
  cypress: {
    segments: 6,
    cones: [
      { radius: 1, height: 3.6, baseY: 0.9 },
      { radius: 0.7, height: 3, baseY: 3.2 },
    ],
  },
  /** Per-instance foliage tints (multiplied with the vertex colours). */
  tints: ["#ffffff", "#e8f0c8", "#d3e3b0", "#f0e6b8"],
} as const;

export const FENCE = {
  segmentLength: 2.4,
  postSize: 0.14,
  postHeight: 1.1,
  railHeight: 0.1,
  railDepth: 0.05,
  railLevels: [0.4, 0.85],
} as const;

export const PLANTER = {
  pot: { radiusTop: 0.42, radiusBottom: 0.3, height: 0.5, segments: 8 },
  bush: { radius: 0.5, detail: 1, jitter: 0.08, y: 0.65 },
  flower: { radius: 0.1, colors: ["#d9486a", "#f2c14e", "#f4ede0"], count: 5, spread: 0.45 },
} as const;

export const LANTERN = {
  base: { size: 0.35, height: 0.3 },
  post: { radius: 0.07, height: 2.5, segments: 6 },
  lamp: { size: 0.3, height: 0.45 },
  cap: { radius: 0.28, height: 0.3, segments: 4 },
} as const;

/** Fence runs: a start point, a direction (yaw 0 runs along +x) and a number of segments. */
export interface FenceRun {
  x: number;
  z: number;
  yawDeg: number;
  segments: number;
}

/** Along the quay, with a gap where the pier starts. */
export const FENCE_RUNS: readonly FenceRun[] = [
  { x: COAST_X - 0.8, z: -17.6, yawDeg: -90, segments: 7 },
  { x: COAST_X - 0.8, z: 3.2, yawDeg: -90, segments: 7 },
];

export const TREES: Record<TreeKind, readonly PropSpot[]> = {
  round: [
    { x: -18, z: 5, scale: 1 },
    { x: -15, z: 12.5, scale: 1.1, yawDeg: 40 },
    { x: -9, z: 17.5, scale: 0.95, yawDeg: 80 },
    { x: -21, z: -1, scale: 1.15, yawDeg: 120 },
    { x: -22, z: -14, scale: 1.2, yawDeg: 10 },
    { x: -11.5, z: -12.5, scale: 1, yawDeg: 200 },
    { x: -8, z: -22, scale: 1.1, yawDeg: 300 },
    { x: -2, z: -26, scale: 1.2, yawDeg: 150 },
    { x: 9, z: -23, scale: 1, yawDeg: 60 },
    { x: 21, z: -17, scale: 0.9, yawDeg: 250 },
    { x: 21, z: 12.5, scale: 1, yawDeg: 90 },
    { x: 19, z: 18, scale: 1.1, yawDeg: 20 },
  ],
  cypress: [
    { x: -6.5, z: -17, scale: 1.1 },
    { x: 6.5, z: -17, scale: 1.2 },
    { x: -13, z: -13, scale: 1 },
    { x: -19, z: -9, scale: 1.15 },
    { x: 11.5, z: -14, scale: 1 },
    { x: 22, z: -8, scale: 1.1 },
    { x: -24, z: 8, scale: 1.2 },
    { x: -6, z: 21, scale: 0.9 },
  ],
};

/** Free-standing planters on the rim of the plaza (the porch planters are derived below). */
export const PLAZA_PLANTERS: readonly PropSpot[] = [
  { x: 20.5, z: -3.5 },
  { x: 20.5, z: 5.5 },
  { x: -19.5, z: 2 },
  { x: -17, z: 9 },
  { x: -5, z: 17.5 },
  { x: 12, z: 15.5 },
];

/** Lanterns along the quay, clear of the pier. */
export const QUAY_LANTERNS: readonly PropSpot[] = [-16, -10, -5, 6, 11, 16].map((z) => ({
  x: COAST_X - 1.4,
  z,
}));

/** Where the porch props stand, in the house's own frame (lateral across the facade, ahead). */
const PORCH = {
  lantern: { lateral: 1.65, ahead: 1.2 },
  planter: { lateral: 2.8, ahead: 1 },
} as const;

/** A point beside a house's door: `lateral` along the facade, `ahead` in front of the wall. */
function facadePoint(house: WorldHouse, lateral: number, ahead: number): Vec3 {
  const yaw = degToRad(house.yawDeg);
  const { doorPoint } = house;
  return {
    x: doorPoint.x + Math.cos(yaw) * lateral + Math.sin(yaw) * ahead,
    y: doorPoint.y,
    z: doorPoint.z - Math.sin(yaw) * lateral + Math.cos(yaw) * ahead,
  };
}

function porchPair(
  house: WorldHouse,
  spec: { lateral: number; ahead: number },
): readonly PropSpot[] {
  return [spec.lateral, -spec.lateral].map((lateral) => {
    const point = facadePoint(house, lateral, spec.ahead);
    return { x: point.x, z: point.z, yawDeg: house.yawDeg };
  });
}

export const PORCH_LANTERNS: readonly PropSpot[] = WORLD_HOUSE_LIST.flatMap((house) =>
  porchPair(house, PORCH.lantern),
);
export const PORCH_PLANTERS: readonly PropSpot[] = WORLD_HOUSE_LIST.flatMap((house) =>
  porchPair(house, PORCH.planter),
);

export const ALL_LANTERNS: readonly PropSpot[] = [...QUAY_LANTERNS, ...PORCH_LANTERNS];
export const ALL_PLANTERS: readonly PropSpot[] = [...PORCH_PLANTERS, ...PLAZA_PLANTERS];

/**
 * Keep-out rules (checked by tests): a prop centre stays this far (its own radius) away from house
 * footprints, outside the fountain's keep-out circle and away from every door approach point.
 */
export const PROP_CLEARANCE = {
  round: 1.8,
  cypress: 1,
  planter: 0.6,
  lantern: 0.3,
  fence: 0.3,
  /** Distance a prop must keep from a door approach point. */
  approach: 1.5,
} as const;

/** Distance from the fountain centre under which nothing may stand. */
export const FOUNTAIN_KEEP_OUT = FOUNTAIN.keepOutRadius;

/** Door lateral half-extent (door + posts), used to keep porch props off the door itself. */
export const DOOR_HALF_WIDTH = HOUSE.door.width / 2 + HOUSE.door.postWidth;

/** Distance between two spots on the ground (convenience for layout checks). */
export function spotDistance(a: PropSpot, b: Vec3): number {
  return groundDistance({ x: a.x, y: 0, z: a.z }, b);
}
