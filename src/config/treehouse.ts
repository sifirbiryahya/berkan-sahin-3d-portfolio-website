import { degToRad, type Vec3 } from "@/lib/geometry";

import type { CircleObstacle } from "./world";
import { PLAZA } from "./world";

/**
 * The treehouse (stage 11): a big old tree just beyond the plaza's rim, in the gap between the "CV"
 * and "Hakkımda" houses, with a little timber cabin on a platform in its crown, a railing, a
 * ladder down to the ground, a flag on the roof and a window that glows at night (the shared glass
 * material). Plain data; metres, degrees, sRGB hex. Built in its own frame (the ladder side faces
 * +z, towards the plaza); the world build turns it by `yawDeg`.
 */
export const TREEHOUSE = {
  /** Where the trunk stands: on a ring round the plaza centre. */
  angleDeg: 246,
  rimOffset: 4.5,
  /** Turned so the ladder faces the fountain. */
  faceCentre: true,
} as const;

export const TREEHOUSE_COLORS = {
  bark: "#6b4a30",
  barkDark: "#54392a",
  plank: "#b58e63",
  wall: "#c99a5c",
  trim: "#7a5230",
  roof: "#b8553a",
  rope: "#c8b48a",
  flag: "#d62828",
  leafDark: "#3f6a34",
  leafLight: "#6aa044",
} as const;

export const TREE_TRUNK = {
  radiusBottom: 0.75,
  radiusTop: 0.45,
  height: 6.2,
  segments: 8,
  /** Roots: low flared wedges round the foot. */
  roots: { count: 5, length: 1.1, height: 0.5, width: 0.35 },
  /** Branches out of the trunk into the crown: (angle round the trunk, height, length, rise). */
  branches: [
    { angleDeg: 20, y: 4.8, length: 2.2, rise: 1.4 },
    { angleDeg: 140, y: 5.2, length: 2, rise: 1.6 },
    { angleDeg: 260, y: 4.6, length: 2.3, rise: 1.2 },
  ],
  branchRadius: 0.18,
} as const;

/** The crown: big faceted lumps round the top of the trunk and the branch ends. */
export const TREE_CROWN = {
  lumps: [
    { x: 0, y: 7.4, z: 0, radius: 2.6 },
    { x: 1.9, y: 6.6, z: 0.8, radius: 1.9 },
    { x: -1.8, y: 6.9, z: -0.6, radius: 2 },
    { x: 0.4, y: 6.4, z: -2, radius: 1.8 },
    { x: -0.6, y: 8.6, z: 0.6, radius: 1.6 },
  ],
  /** Leaves scattered over the crown (`crownLeaves`). */
  leaves: 160,
  seed: 19,
} as const;

/** The platform and the cabin on it, round the trunk (the cabin stands in front of the trunk). */
export const TREEHOUSE_PLATFORM = {
  y: 3.4,
  size: 4.4,
  thickness: 0.16,
  /** Posts under the corners down to the ground. */
  postSize: 0.16,
  railing: { height: 0.75, postSize: 0.08, railSize: 0.06, postsPerSide: 4 },
} as const;

export const TREEHOUSE_CABIN = {
  width: 2.4,
  depth: 1.5,
  height: 1.7,
  /** The cabin stands on the back half of the platform, clear of the trunk (centre at this z). */
  offsetZ: -1.35,
  /** The window in the front wall sits this far to the side of the trunk. */
  windowX: 0.65,
  roof: { rise: 0.9, overhang: 0.25, thickness: 0.1 },
  door: { width: 0.7, height: 1.25, color: "#5a3a24" },
  window: { size: 0.5, y: 0.95, frame: 0.06 },
  flag: { poleHeight: 1.1, poleRadius: 0.03, poleSegments: 4, width: 0.55, height: 0.35 },
} as const;

/** The rope ladder from the platform's front edge down to the ground. */
export const TREEHOUSE_LADDER = {
  width: 0.55,
  rungs: 9,
  ropeSize: 0.04,
  rungSize: 0.05,
  /** The foot of the ladder stands this far out from the platform edge. */
  lean: 0.5,
} as const;

/** The trunk and the platform posts (out to the corners) as one obstacle. */
export const TREEHOUSE_SOLID_RADIUS = 3.2;

/** The other props of the square keep this far from the tree. */
export const TREEHOUSE_KEEP_OUT_RADIUS = 4.5;

/** Where the trunk stands, in the world. */
export function treehousePosition(): Vec3 {
  const angle = degToRad(TREEHOUSE.angleDeg);
  const r = PLAZA.radius + TREEHOUSE.rimOffset;
  return { x: Math.cos(angle) * r, y: 0, z: Math.sin(angle) * r };
}

/** The tree's turn: its +z (the ladder) faces the plaza centre. */
export function treehouseYawDeg(): number {
  const { x, z } = treehousePosition();
  return (Math.atan2(-x, -z) * 180) / Math.PI;
}

export function treehouseObstacle(): CircleObstacle {
  return {
    kind: "circle",
    id: "treehouse",
    center: treehousePosition(),
    radius: TREEHOUSE_SOLID_RADIUS,
  };
}
