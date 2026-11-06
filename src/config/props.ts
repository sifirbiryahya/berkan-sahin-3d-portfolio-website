import { degToRad, groundDistance, pointAhead, type Vec3 } from "@/lib/geometry";

import { HOUSE } from "./builders";
import { PIER } from "./scenery";
import { COAST_X, FOUNTAIN, SPAWN_POINT, WORLD_HOUSE_LIST, type WorldHouse } from "./world";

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

export type TreeKind = "round" | "cypress" | "pine";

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
  /** A broad pine: three stacked cones on a trunk. */
  pine: {
    segments: 7,
    tiers: [
      { radius: 1.9, height: 2.5, baseY: 1.2 },
      { radius: 1.5, height: 2.3, baseY: 2.7 },
      { radius: 1.05, height: 2.1, baseY: 4.1 },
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
  /** Blossoms are white in the mesh and tinted per planter, so the pots bloom in several colours. */
  flower: { radius: 0.11, count: 5, spread: 0.45 },
  tints: ["#e8527a", "#f6c445", "#f4ede0", "#ff8a3d", "#a58be0", "#ff6f91"],
} as const;

/** A free-standing bush (instanced; the flowering kind adds tinted blossoms). */
export const BUSH = {
  lumps: [
    { radius: 0.85, x: 0, y: 0.6, z: 0 },
    { radius: 0.6, x: 0.7, y: 0.45, z: 0.25 },
    { radius: 0.55, x: -0.6, y: 0.4, z: -0.3 },
  ],
  detail: 1,
  jitter: 0.12,
  flowers: { radius: 0.12, count: 6, spread: 0.7 },
  tints: ["#ffffff", "#e6efc2", "#cfe0a0", "#f2e6b0"],
  flowerTints: ["#e8527a", "#f6c445", "#f4ede0", "#ff8a3d", "#a58be0"],
} as const;

/** Props merged into one static mesh (not instanced): barrels, crates, benches, market stalls. */
export const CLUTTER = {
  barrel: {
    radiusTop: 0.34,
    radiusBottom: 0.3,
    height: 0.85,
    segments: 8,
    hoops: [0.2, 0.62],
    hoopGrow: 0.025,
    hoopHeight: 0.07,
    wood: "#b07a46",
    iron: "#4a3d34",
  },
  crate: { size: 0.8, wood: "#c99a5c", slat: "#946a3c", slatSize: 0.06 },
  bench: {
    length: 1.8,
    seatHeight: 0.46,
    seatDepth: 0.46,
    seatThickness: 0.08,
    legSize: 0.09,
    backHeight: 0.42,
    wood: "#c48c52",
    leg: "#6a5240",
  },
  stall: {
    width: 2.8,
    depth: 1.7,
    postSize: 0.12,
    postHeight: 2.3,
    counterHeight: 0.9,
    counterDepth: 0.7,
    awningRise: 0.45,
    awningOverhang: 0.35,
    stripes: 5,
    stripeColors: ["#d62828", "#f4ede0"],
    wood: "#8a5a34",
    /** Goods on the counter: little coloured lumps. */
    goods: { count: 5, radius: 0.13, colors: ["#e8527a", "#f6c445", "#ff8a3d", "#7fb04a"] },
  },
  /** Two crates side by side with a third on top, turned a little. */
  stack: { topTurnDeg: 18, sideOffset: 0.46 },
  /** A stone well: a ring, a dark water disc, two posts under a small pitched roof and a bucket. */
  well: {
    radius: 0.9,
    height: 0.75,
    segments: 10,
    stone: "#d8c9a8",
    water: "#2c4a5a",
    waterDrop: 0.12,
    /** The water disc covers this share of the ring radius and sits a little under the top. */
    waterShare: 0.78,
    waterLift: 0.03,
    post: { size: 0.13, height: 2.1, spread: 0.78, wood: "#7a5230" },
    beam: { radius: 0.06, y: 1.8, wood: "#6b4a30" },
    roof: { width: 2.0, depth: 1.9, rise: 0.55, thickness: 0.07, color: "#b8553a", lift: 2.15 },
    bucket: { radiusTop: 0.17, radiusBottom: 0.13, height: 0.24, y: 1.2, wood: "#8a5a34" },
  },
  /** A round raised flower bed: a stone kerb, dark soil and a cushion of blossoms and leaves. */
  bed: {
    radius: 0.95,
    height: 0.34,
    segments: 10,
    stone: "#d3c19c",
    soil: { radius: 0.82, lift: 0.04, color: "#5a4030" },
    leaf: { radius: 0.3, count: 5, spread: 0.5, y: 0.42, color: "#5f9a3a" },
    bloom: { radius: 0.17, count: 9, spread: 0.68, y: 0.58 },
    palettes: [
      ["#e8527a", "#ff8fa8", "#f4ede0"],
      ["#f6c445", "#ff8a3d", "#f4ede0"],
      ["#a58be0", "#d6c4ff", "#f4ede0"],
      ["#ff6f91", "#f6c445", "#ff8a3d"],
    ],
  },
  /** A grain sack: a squashed lump with a tied neck. */
  sack: {
    radius: 0.36,
    squash: { x: 1.1, y: 1.05, z: 0.8 },
    neck: { radius: 0.14, y: 0.66 },
    colors: ["#b9976a", "#a98a5e", "#c4a374"],
    tie: "#5e4128",
  },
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

const AUTHORED_TREES = {
  round: [
    { x: -18, z: 5, scale: 1 },
    { x: -22, z: 9, scale: 1.1, yawDeg: 40 },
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
  ],
} as const satisfies Partial<Record<TreeKind, readonly PropSpot[]>>;

/** Free-standing planters on the rim of the plaza (the porch planters are derived below). */
const AUTHORED_PLANTERS: readonly PropSpot[] = [
  { x: 20.5, z: -3.5 },
  { x: 20.5, z: 5.5 },
  { x: -19.5, z: 2 },
  { x: -17, z: 9 },
  { x: -5, z: 17.5 },
  { x: 12, z: 15.5 },
];

/** Lanterns along the quay, clear of the pier. */
export const QUAY_LANTERNS: readonly PropSpot[] = [-16, -12, -8, -4, 6, 10, 14, 18].map((z) => ({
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

/**
 * Keep-out rules (checked by tests): a prop centre stays this far (its own radius) away from house
 * footprints, outside the fountain's keep-out circle and away from every door approach point.
 */
export const PROP_CLEARANCE = {
  round: 1.8,
  cypress: 1,
  pine: 1.6,
  planter: 0.6,
  bush: 0.8,
  barrel: 0.45,
  crate: 0.55,
  bench: 0.9,
  stall: 1.5,
  well: 1.3,
  bed: 1.1,
  sack: 0.4,
  lantern: 0.3,
  fence: 0.3,
  /** Distance a prop must keep from a door approach point. */
  approach: 1.5,
  /** Half width of the free lane from a door approach point towards the fountain. */
  doorLane: 1.6,
  /** New props stay this far west of the quay line (the fence and the quay lanterns stand there). */
  quayMargin: 2,
  /** The yard behind every house stays free (a click behind a house needs a walkable target). */
  backYard: { distance: 3, radius: 2.4 },
  /** Nothing stands this close to where the character starts. */
  spawn: 3.2,
} as const;

/** Radius of the solid part of the new props at scale 1, for the navigation obstacles. */
export const PROP_SOLID_RADIUS = {
  bush: 0.75,
  barrel: 0.35,
  crate: 0.5,
  bench: 0.95,
  stall: 1.4,
  well: 0.95,
  bed: 0.95,
  sack: 0.3,
  stack: 0.85,
} as const;

/** Distance from the fountain centre under which nothing may stand. */
export const FOUNTAIN_KEEP_OUT = FOUNTAIN.keepOutRadius;

/** Door lateral half-extent (door + posts), used to keep porch props off the door itself. */
export const DOOR_HALF_WIDTH = HOUSE.door.width / 2 + HOUSE.door.postWidth;

/** Distance between two spots on the ground (convenience for layout checks). */
export function spotDistance(a: PropSpot, b: Vec3): number {
  return groundDistance({ x: a.x, y: 0, z: a.z }, b);
}

/* ------------------------------------------------------------------------------------------ */
/* Dressing of the square: the extra trees, bushes, planters, crates, benches and stalls.     */
/* ------------------------------------------------------------------------------------------ */

/**
 * Each family is laid out along arcs around the plaza centre (angle 0 = east, 90 = south towards
 * the camera, 180 = west, 270 = north) with a repeatable jitter, then every spot is checked
 * against the keep-out rules (houses, fountain, door approach and its free lane, quay, pier) and
 * against everything placed before it, so the layout can never block a door or overlap itself.
 */
interface Arc {
  radius: number;
  fromDeg: number;
  toDeg: number;
  count: number;
  /** Jitter of the angle (degrees) and of the radius (metres). */
  angleJitter?: number;
  radiusJitter?: number;
  scale?: readonly [number, number];
}

/** How far apart two prop centres of a family and everything else must be. */
const SPACING = {
  round: 1.7,
  pine: 1.5,
  cypress: 1.1,
  bush: 1,
  planter: 0.8,
  barrel: 0.55,
  crate: 0.6,
  bench: 1.1,
  stall: 1.8,
  well: 2.2,
  bed: 1.9,
  sack: 0.6,
  lantern: 0.5,
} as const;

type Family = keyof typeof SPACING;

const HASH_X = 127.1;
const HASH_Y = 311.7;
const HASH_SCALE = 43_758.5453;

/** A repeatable pseudo-random number in [0, 1) for an index and a salt (layout jitter only). */
function jitter01(index: number, salt: number): number {
  const value = Math.sin(index * HASH_X + salt * HASH_Y) * HASH_SCALE;
  return value - Math.floor(value);
}

function arcSpots(arc: Arc, salt: number): PropSpot[] {
  const { radius, fromDeg, toDeg, count, angleJitter = 0, radiusJitter = 0, scale } = arc;
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const angle = degToRad(
      fromDeg + (toDeg - fromDeg) * t + (jitter01(i, salt) - 0.5) * angleJitter,
    );
    const r = radius + (jitter01(i, salt + 1) - 0.5) * 2 * radiusJitter;
    const size = scale ? scale[0] + (scale[1] - scale[0]) * jitter01(i, salt + 3) : 1;
    return {
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
      yawDeg: jitter01(i, salt + 2) * 360,
      scale: size,
    };
  });
}

/** Is a ground point inside a house's footprint grown by `margin` metres? */
export function insideHouseFootprint(
  point: { x: number; z: number },
  house: WorldHouse,
  margin: number,
): boolean {
  const yaw = degToRad(house.yawDeg);
  const dx = point.x - house.position.x;
  const dz = point.z - house.position.z;
  const localX = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const localZ = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return (
    Math.abs(localX) <= house.footprint.width / 2 + margin &&
    Math.abs(localZ) <= house.footprint.depth / 2 + margin
  );
}

/** Distance from a point to the segment a-b on the ground. */
export function distanceToSegment(
  point: { x: number; z: number },
  a: { x: number; z: number },
  b: { x: number; z: number },
): number {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const lengthSq = abx * abx + abz * abz;
  const t =
    lengthSq === 0
      ? 0
      : Math.min(1, Math.max(0, ((point.x - a.x) * abx + (point.z - a.z) * abz) / lengthSq));
  return Math.hypot(point.x - (a.x + abx * t), point.z - (a.z + abz * t));
}

/** The lane from every door approach point to the edge of the fountain's keep-out circle. */
export const DOOR_LANES = WORLD_HOUSE_LIST.map((house) => {
  const { x, z } = house.doorApproachPoint;
  const edge = FOUNTAIN_KEEP_OUT / Math.hypot(x, z);
  return { from: { x, z }, to: { x: x * edge, z: z * edge } };
});

/** The middle of the free yard behind each house: `backYard.distance` behind the back wall. */
export const BACK_YARDS = WORLD_HOUSE_LIST.map((house) =>
  pointAhead(
    house.position,
    house.yawDeg,
    -(house.footprint.depth / 2 + PROP_CLEARANCE.backYard.distance),
  ),
);

const occupied: { spot: PropSpot; family: Family }[] = [];

function isFree(spot: PropSpot, family: Family, clearance: number): boolean {
  if (spotDistance(spot, FOUNTAIN.position) < FOUNTAIN_KEEP_OUT + clearance) return false;
  if (spot.x > COAST_X - PROP_CLEARANCE.quayMargin - clearance) return false;
  const onPier =
    spot.x > PIER.startX - clearance && Math.abs(spot.z - PIER.z) < PIER.width / 2 + clearance;
  if (onPier) return false;
  for (const house of WORLD_HOUSE_LIST) {
    if (insideHouseFootprint(spot, house, clearance)) return false;
    if (spotDistance(spot, house.doorApproachPoint) < PROP_CLEARANCE.approach) return false;
  }
  for (const lane of DOOR_LANES) {
    if (distanceToSegment(spot, lane.from, lane.to) < PROP_CLEARANCE.doorLane + clearance) {
      return false;
    }
  }
  if (spotDistance(spot, SPAWN_POINT) < PROP_CLEARANCE.spawn + clearance) return false;
  for (const yard of BACK_YARDS) {
    if (spotDistance(spot, yard) < PROP_CLEARANCE.backYard.radius + clearance) return false;
  }
  return occupied.every(
    (other) =>
      spotDistance(spot, { x: other.spot.x, y: 0, z: other.spot.z }) >=
      (SPACING[family] + SPACING[other.family]) / 2,
  );
}

/** Keep the spots that are free, in order, and reserve their place for the families after them. */
function claim(family: Family, clearance: number, candidates: readonly PropSpot[]): PropSpot[] {
  const kept: PropSpot[] = [];
  for (const spot of candidates) {
    if (!isFree(spot, family, clearance)) continue;
    occupied.push({ spot, family });
    kept.push(spot);
  }
  return kept;
}

/** Reserve spots that are already placed (authored, not generated): later families keep clear. */
function reserve(family: Family, spots: readonly PropSpot[]): void {
  for (const spot of spots) occupied.push({ spot, family });
}

reserve("round", AUTHORED_TREES.round);
reserve("cypress", AUTHORED_TREES.cypress);
reserve("planter", AUTHORED_PLANTERS);
reserve("planter", PORCH_PLANTERS);
reserve("lantern", PORCH_LANTERNS);
reserve("lantern", QUAY_LANTERNS);

/* ------------------------------------------------------------------------------------------ */
/* The foreground of the square: what the camera sees between itself and the fountain.        */
/* ------------------------------------------------------------------------------------------ */

/** A spot beside `origin` in its own frame: `lateral` across its front, `ahead` in front of it. */
function beside(
  origin: PropSpot,
  lateral: number,
  ahead: number,
  own: { yawDeg: number; scale: number },
): PropSpot {
  const yaw = degToRad(origin.yawDeg ?? 0);
  return {
    x: origin.x + Math.cos(yaw) * lateral + Math.sin(yaw) * ahead,
    z: origin.z - Math.sin(yaw) * lateral + Math.cos(yaw) * ahead,
    ...own,
  };
}

/** Two market stalls in the front corners, turned towards the camera and the middle of the plaza. */
const FOREGROUND_STALL_SPOTS: readonly PropSpot[] = [
  { x: -12.6, z: 11.2, yawDeg: 35 },
  { x: 7.4, z: 14.2, yawDeg: -15 },
];
/** The stalls and the well are laid out first: the rim dressing then keeps clear of them. */
const FOREGROUND_STALLS = claim("stall", PROP_CLEARANCE.stall, FOREGROUND_STALL_SPOTS);

/** The well in the front-left, a little in from the rim. */
export const WELLS: readonly PropSpot[] = claim("well", PROP_CLEARANCE.well, [
  { x: -7.4, z: 10.4, yawDeg: 20 },
]);

/** Round flower beds scattered over the front half of the plaza, clear of the walking lanes. */
export const FLOWER_BEDS: readonly PropSpot[] = claim("bed", PROP_CLEARANCE.bed, [
  { x: -3.6, z: 11.6, scale: 1.1 },
  { x: 3.0, z: 12.0, scale: 1 },
  { x: -11.6, z: 6.4, scale: 1.05 },
  { x: 7.2, z: 9.4, scale: 0.95 },
  { x: -0.4, z: 15.6, scale: 0.9 },
]);

/** Grain sacks leaning on the stalls and the well. */
export const SACKS: readonly PropSpot[] = claim("sack", PROP_CLEARANCE.sack, [
  ...FOREGROUND_STALL_SPOTS.flatMap((stall, i) => [
    beside(stall, -2.0, 0.5, { yawDeg: 30 + i * 40, scale: 1 }),
    beside(stall, -2.5, 1.1, { yawDeg: 110 + i * 25, scale: 0.9 }),
  ]),
  { x: -5.9, z: 9.2, yawDeg: 70, scale: 1 },
  { x: -5.5, z: 10.0, yawDeg: 10, scale: 0.85 },
]);

/** Piles of crates (two below, one on top) near the stalls. */
export const CRATE_STACKS: readonly PropSpot[] = claim("crate", PROP_CLEARANCE.crate, [
  ...FOREGROUND_STALL_SPOTS.map((stall, i) =>
    beside(stall, 2.4, 0.3, { yawDeg: 10 + i * 35, scale: 1 }),
  ),
  { x: 10.6, z: 11.0, yawDeg: 60, scale: 0.95 },
]);

const FOREGROUND_BARRELS = claim("barrel", PROP_CLEARANCE.barrel, [
  ...FOREGROUND_STALL_SPOTS.flatMap((stall) => [
    beside(stall, -1.5, -1.5, { yawDeg: 0, scale: 1 }),
    beside(stall, -0.8, -1.7, { yawDeg: 40, scale: 0.9 }),
  ]),
  { x: -9.4, z: 8.9, yawDeg: 0, scale: 1 },
  { x: -9.9, z: 9.7, yawDeg: 40, scale: 0.9 },
  { x: 6.0, z: 8.2, yawDeg: 80, scale: 1.05 },
  { x: 6.7, z: 8.9, yawDeg: 10, scale: 0.9 },
]);

/** Salts of the layout jitter (any distinct numbers). */
const SALT = { round: 11, cypress: 23, pine: 37, bush: 41, flowerBush: 59, planter: 67, crate: 71 };

/** Spots turned to face the plaza centre (benches). */
function facingCentre(spots: readonly PropSpot[]): PropSpot[] {
  return spots.map((spot) => ({
    ...spot,
    yawDeg: (Math.atan2(-spot.x, -spot.z) / Math.PI) * 180,
  }));
}

/** Market stalls near the quay (the front faces west, towards the plaza). */
const QUAY_STALLS: readonly PropSpot[] = claim("stall", PROP_CLEARANCE.stall, [
  { x: COAST_X - 4.2, z: -14.2, yawDeg: -90 },
  { x: COAST_X - 4.2, z: 14, yawDeg: -90 },
  { x: COAST_X - 4.2, z: -1.2, yawDeg: -90 },
]);

/** The foreground stalls first, then the ones on the quay. */
export const STALLS: readonly PropSpot[] = [...FOREGROUND_STALLS, ...QUAY_STALLS];

/** Crates and barrels piled around the stalls, along the quay and between the houses. */
export const CRATES: readonly PropSpot[] = claim("crate", PROP_CLEARANCE.crate, [
  ...QUAY_STALLS.flatMap((stall) => [
    { x: stall.x + 0.2, z: stall.z - 2.1, yawDeg: 15, scale: 1 },
    { x: stall.x + 0.3, z: stall.z - 2.1, yawDeg: 40, scale: 0.8 },
    { x: stall.x - 0.4, z: stall.z + 2.2, yawDeg: 70, scale: 0.9 },
  ]),
  ...arcSpots(
    { radius: 21.6, fromDeg: 100, toDeg: 340, count: 10, angleJitter: 10 },
    SALT.crate + 5,
  ),
]);

export const BARRELS: readonly PropSpot[] = [
  ...FOREGROUND_BARRELS,
  ...claim("barrel", PROP_CLEARANCE.barrel, [
    ...QUAY_STALLS.flatMap((stall) => [
      { x: stall.x + 0.1, z: stall.z + 2.2, yawDeg: 0, scale: 1 },
      { x: stall.x - 0.6, z: stall.z + 2.5, yawDeg: 40, scale: 0.9 },
      { x: stall.x + 0.7, z: stall.z - 2.2, yawDeg: 80, scale: 1.05 },
    ]),
    ...arcSpots(
      { radius: 21.2, fromDeg: 110, toDeg: 345, count: 12, angleJitter: 12 },
      SALT.crate + 9,
    ),
  ]),
];

export const TREES: Record<TreeKind, readonly PropSpot[]> = {
  round: [
    ...AUTHORED_TREES.round,
    ...claim("round", PROP_CLEARANCE.round, [
      ...arcSpots(
        {
          radius: 25,
          fromDeg: 150,
          toDeg: 255,
          count: 9,
          angleJitter: 6,
          radiusJitter: 1.8,
          scale: [1, 1.4],
        },
        SALT.round,
      ),
      ...arcSpots(
        {
          radius: 27,
          fromDeg: 262,
          toDeg: 335,
          count: 8,
          angleJitter: 6,
          radiusJitter: 1.8,
          scale: [1, 1.4],
        },
        SALT.round + 100,
      ),
      ...arcSpots(
        {
          radius: 22,
          fromDeg: 8,
          toDeg: 36,
          count: 3,
          angleJitter: 4,
          radiusJitter: 0.6,
          scale: [0.9, 1.2],
        },
        SALT.round + 200,
      ),
    ]),
  ],
  cypress: [
    ...AUTHORED_TREES.cypress,
    ...claim(
      "cypress",
      PROP_CLEARANCE.cypress,
      arcSpots(
        {
          radius: 22.4,
          fromDeg: 160,
          toDeg: 335,
          count: 16,
          angleJitter: 8,
          radiusJitter: 1.2,
          scale: [0.95, 1.35],
        },
        SALT.cypress,
      ),
    ),
  ],
  pine: claim("pine", PROP_CLEARANCE.pine, [
    ...arcSpots(
      {
        radius: 31,
        fromDeg: 150,
        toDeg: 340,
        count: 18,
        angleJitter: 8,
        radiusJitter: 3,
        scale: [1.1, 1.7],
      },
      SALT.pine,
    ),
    ...arcSpots(
      {
        radius: 24.5,
        fromDeg: 200,
        toDeg: 330,
        count: 7,
        angleJitter: 10,
        radiusJitter: 1.4,
        scale: [0.9, 1.3],
      },
      SALT.pine + 100,
    ),
  ]),
};

/** Bushes around the plaza rim and between the houses (solid: the character walks around them). */
export const BUSHES: readonly PropSpot[] = claim("bush", PROP_CLEARANCE.bush, [
  ...arcSpots(
    {
      radius: 20.9,
      fromDeg: 92,
      toDeg: 358,
      count: 46,
      angleJitter: 4,
      radiusJitter: 0.5,
      scale: [0.8, 1.15],
    },
    SALT.bush,
  ),
  ...arcSpots(
    {
      radius: 23.4,
      fromDeg: 100,
      toDeg: 350,
      count: 34,
      angleJitter: 5,
      radiusJitter: 1.1,
      scale: [0.9, 1.3],
    },
    SALT.bush + 100,
  ),
]);

export const FLOWER_BUSHES: readonly PropSpot[] = claim("bush", PROP_CLEARANCE.bush, [
  ...arcSpots(
    {
      radius: 19.8,
      fromDeg: 5,
      toDeg: 355,
      count: 34,
      angleJitter: 4,
      radiusJitter: 0.35,
      scale: [0.7, 1],
    },
    SALT.flowerBush,
  ),
  ...arcSpots(
    {
      radius: 22.1,
      fromDeg: 95,
      toDeg: 350,
      count: 24,
      angleJitter: 6,
      radiusJitter: 0.8,
      scale: [0.8, 1.1],
    },
    SALT.flowerBush + 100,
  ),
]);

/** Extra planters on the plaza rim, in front of the houses and along the quay. */
export const PLAZA_PLANTERS: readonly PropSpot[] = [
  ...AUTHORED_PLANTERS,
  ...claim("planter", PROP_CLEARANCE.planter, [
    ...arcSpots(
      { radius: 18.6, fromDeg: 0, toDeg: 350, count: 28, angleJitter: 3, radiusJitter: 0.3 },
      SALT.planter,
    ),
    // A ring of pots round the fountain (the free lanes to the doors cut gaps into it).
    ...arcSpots({ radius: 5.7, fromDeg: 10, toDeg: 350, count: 16 }, SALT.planter + 100),
  ]),
];

/** Benches on the rim of the plaza, facing the fountain. */
export const BENCHES: readonly PropSpot[] = claim(
  "bench",
  PROP_CLEARANCE.bench,
  facingCentre([...arcSpots({ radius: 17.8, fromDeg: 30, toDeg: 335, count: 14 }, SALT.crate)]),
);

/** Extra lanterns on posts along the plaza rim between the houses (quay and porch ones are above). */
export const RIM_LANTERNS: readonly PropSpot[] = claim(
  "lantern",
  PROP_CLEARANCE.lantern,
  arcSpots({ radius: 19.4, fromDeg: 10, toDeg: 350, count: 16, angleJitter: 3 }, SALT.crate + 13),
);

export const ALL_LANTERNS: readonly PropSpot[] = [
  ...QUAY_LANTERNS,
  ...PORCH_LANTERNS,
  ...RIM_LANTERNS,
];
export const ALL_PLANTERS: readonly PropSpot[] = [...PORCH_PLANTERS, ...PLAZA_PLANTERS];
