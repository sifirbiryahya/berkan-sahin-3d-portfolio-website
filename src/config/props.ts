import { degToRad, groundDistance, pointAhead, type Vec3 } from "@/lib/geometry";

import { HOUSE } from "./builders";
import { RESERVED_LAND, boxContains } from "./districts";
import { RIM_ROSES } from "./garden/roses";
import { TREEHOUSE_KEEP_OUT_RADIUS, treehousePosition } from "./treehouse";
import { PIER } from "./scenery";
import {
  COAST_X,
  FOUNTAIN,
  PLAZA,
  PLAZA_SCALE,
  SPAWN_POINT,
  WORLD_HOUSE_LIST,
  type WorldHouse,
} from "./world";
import { ROSE_COLORS } from "./flowers";

/**
 * Small props of the square: dimensions of their builders and where they stand. Plain data. Layouts
 * are authored (fences, quay lanterns, the frame trees and the front of the square) or derived
 * from the house placements (porch planters and lanterns); `src/three/builders/world.test.ts` and
 * `props.test.ts` check the keep-out rules below. The square is kept open on purpose (stage 11):
 * a few frame trees behind the houses, a loose hedge on the rim, room in the middle.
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
  pot: { radiusTop: 0.42, radiusBottom: 0.3, height: 0.5, segments: 16, rim: 0.04 },
  /** The soil in the pot: this far below its rim. */
  soil: { below: 0.05, color: "#4a3426" },
  /**
   * A rose bush grows in the pot (config/flowers.ts), this large and with this many stems. Its
   * blooms are white in the mesh and tinted per planter, so the pots bloom in several colours.
   */
  rose: { scale: 1.25, stems: 6 },
  /** The low tier's pot (a phone's budget, stage 18): fewer sides and stems. */
  light: { segments: 10, stems: 4 },
  tints: [
    ROSE_COLORS.red,
    ROSE_COLORS.yellow,
    ROSE_COLORS.white,
    ROSE_COLORS.orange,
    ROSE_COLORS.scarlet,
    ROSE_COLORS.crimson,
  ],
} as const;

/**
 * Natural tree crowns (docs/adr/0017, `builders/trees/crown.ts`): smooth, softly lumpy masses with
 * leaves over their surface, pines as drooping skirts. `full` is the near trees on the medium and
 * high tiers, `light` the low tier and the far forests (no leaves, coarser).
 */
export const CROWN = {
  /** Lumps: crossed sine waves on the sphere (frequency, weight), pushing it out by `amount`. */
  noise: {
    amount: 0.16,
    waves: [
      { frequency: 3.1, weight: 0.6 },
      { frequency: 6.7, weight: 0.3 },
      { frequency: 11.3, weight: 0.15 },
    ],
  },
  /** How much darker the hollows get (per share of the radius they sink in). */
  hollowDarkening: 0.5,
  /** Icosphere subdivision of a blob, and leaves per round tree. */
  detail: { full: 3, light: 1 },
  leaves: { full: 90, light: 24 },
  /** Leaf size (`roseLeaf` scale), its spread, how far out of the blob (shares of its radius). */
  leafScale: 2.4,
  leafScaleJitter: { min: 0.8, max: 1.3 },
  leafReach: { min: 0.92, max: 1.06 },
  /** Lowest point a leaf sits at on its blob (sine of the elevation), and its tilt. */
  leafFromY: -0.25,
  leafPitchDeg: { min: -30, max: 50 },
  leafColor: { dark: "#3d6e2c", light: "#7aa84a" },
  /** A pine tier: sides round, how far its rim sags (share of its radius) and waves in and out. */
  pine: { segments: { full: 18, light: 8 }, sag: 0.14, wave: 0.07, waves: 7 },
  /** The cypress: one tall smooth blob (radius, height share), standing on the trunk. */
  cypress: { radius: 0.95, stretch: 2.6, baseY: 1 },
} as const;

/** A free-standing bush (instanced; the flowering kind adds tinted blossoms). */
export const BUSH = {
  lumps: [
    { radius: 0.85, x: 0, y: 0.6, z: 0 },
    { radius: 0.6, x: 0.7, y: 0.45, z: 0.25 },
    { radius: 0.55, x: -0.6, y: 0.4, z: -0.3 },
  ],
  /** Icosphere subdivision of the smooth lumps (`smoothBlob`). */
  smoothDetail: 2,
  /** Roses on the bush (config/flowers.ts): their radius, how many and how far round. */
  flowers: { radius: 0.1, count: 7, spread: 0.7 },
  /** Roses on the bush on the low tier. */
  lightFlowerCount: 5,
  tints: ["#ffffff", "#e6efc2", "#cfe0a0", "#f2e6b0"],
  flowerTints: [
    ROSE_COLORS.red,
    ROSE_COLORS.yellow,
    ROSE_COLORS.white,
    ROSE_COLORS.orange,
    ROSE_COLORS.scarlet,
  ],
} as const;

/**
 * Props merged into one static mesh (not instanced): benches, the well and the flower beds of the
 * square; barrels, crates and sacks furnish the rooms (`createRoom`).
 */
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
    /** About the knee height of the character (drawn 1.3 times life size), so a sitter's feet rest on the ground. */
    seatHeight: 0.58,
    seatDepth: 0.46,
    seatThickness: 0.08,
    legSize: 0.09,
    backHeight: 0.42,
    wood: "#c48c52",
    leg: "#6a5240",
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
  /** A round raised flower bed: a stone kerb, dark soil and rose bushes (config/flowers.ts). */
  bed: {
    radius: 0.95,
    height: 0.34,
    segments: 10,
    stone: "#d3c19c",
    soil: { radius: 0.82, lift: 0.04, color: "#5a4030" },
    /** Rose bushes: how many, how far from the middle, their size and stems. */
    roses: { count: 3, spread: 0.42, scale: 1.35, stems: 6 },
    palettes: [
      [ROSE_COLORS.red, ROSE_COLORS.scarlet, ROSE_COLORS.white],
      [ROSE_COLORS.yellow, ROSE_COLORS.orange, ROSE_COLORS.white],
      [ROSE_COLORS.cream, ROSE_COLORS.scarlet, ROSE_COLORS.crimson],
      [ROSE_COLORS.crimson, ROSE_COLORS.yellow, ROSE_COLORS.orange],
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

/**
 * The quay fence and lanterns: they stand this far west of the coast line, leave a gap round the
 * pier (from the pier's centre line to the north and to the south) and end this far short of the
 * plaza's north and south edge.
 */
const QUAY_LINE = {
  fenceInsetM: 0.8,
  lanternInsetM: 1.4,
  fencePierGap: { north: 1.8, south: 2.2 },
  lanternPierGap: 5,
  lanternStep: 4,
  /** How far short of the plaza's north / south edge the fence and the lanterns stop. */
  endInset: { fenceNorth: 2.4, fenceSouth: 0, lanternNorth: 4, lanternSouth: 2 },
} as const;

/** One fence run going south (yaw -90) from `fromZ` to at most `toZ`, in whole segments. */
function quayFence(fromZ: number, toZ: number, alignEnd: boolean): FenceRun {
  const segments = Math.floor((toZ - fromZ) / FENCE.segmentLength);
  const startZ = alignEnd ? toZ - segments * FENCE.segmentLength : fromZ;
  return { x: COAST_X - QUAY_LINE.fenceInsetM, z: startZ, yawDeg: -90, segments };
}

/** Along the quay, with a gap where the pier starts. */
export const FENCE_RUNS: readonly FenceRun[] = [
  quayFence(
    -(PLAZA.radius - QUAY_LINE.endInset.fenceNorth),
    PIER.z - QUAY_LINE.fencePierGap.north,
    true,
  ),
  quayFence(
    PIER.z + QUAY_LINE.fencePierGap.south,
    PLAZA.radius - QUAY_LINE.endInset.fenceSouth,
    false,
  ),
];

/** A point of the first (radius 20) layout, moved out with the plaza. */
function scaled(spot: PropSpot): PropSpot {
  return { ...spot, x: spot.x * PLAZA_SCALE, z: spot.z * PLAZA_SCALE };
}

/** Free-standing planters on the rim of the plaza (the porch planters are derived below). */
const AUTHORED_PLANTERS: readonly PropSpot[] = [
  { x: 20.5, z: -3.5 },
  { x: 20.5, z: 5.5 },
  { x: -19.5, z: 2 },
  { x: -17, z: 9 },
  { x: -5, z: 17.5 },
  { x: 12, z: 15.5 },
].map(scaled);

/** z of the quay lanterns: every `lanternStep` metres from the pier gap to the plaza's ends. */
function quayLanternRows(): number[] {
  const { lanternPierGap, lanternStep, endInset } = QUAY_LINE;
  const rows: number[] = [];
  for (
    let z = PIER.z - lanternPierGap;
    z >= -(PLAZA.radius - endInset.lanternNorth);
    z -= lanternStep
  ) {
    rows.push(z);
  }
  for (
    let z = PIER.z + lanternPierGap;
    z <= PLAZA.radius - endInset.lanternSouth;
    z += lanternStep
  ) {
    rows.push(z);
  }
  return rows.sort((a, b) => a - b);
}

/** Lanterns along the quay, clear of the pier. */
export const QUAY_LANTERNS: readonly PropSpot[] = quayLanternRows().map((z) => ({
  x: COAST_X - QUAY_LINE.lanternInsetM,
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
  bench: 0.9,
  well: 1.3,
  bed: 1.1,
  lantern: 0.3,
  stall: 1.9,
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
  /** The paths out of the square (docs/adr/0019) stay this much wider than themselves. */
  path: 0.8,
} as const;

/** Radius of the solid part of the free-standing props at scale 1, for the navigation obstacles. */
export const PROP_SOLID_RADIUS = {
  bush: 0.75,
  rose: 0.4,
  bench: 0.95,
  well: 0.95,
  bed: 0.95,
  /** A market stall's counter (docs/adr/0021): wider than deep, so a circle around the counter. */
  stall: 1.35,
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
/* Dressing of the square: frame trees, the hedge on the rim, benches, the well and beds.      */
/* ------------------------------------------------------------------------------------------ */

/**
 * Angles are measured round the plaza centre (0 = east, 90 = south towards the camera, 180 = west,
 * 270 = north). Rim distances are offsets from the plaza edge (`PLAZA.radius`), so the layout
 * follows the size of the square. Every spot is checked against the keep-out rules (houses,
 * fountain, door approach and its free lane, quay, pier, spawn, back yards) and against everything
 * placed before it, so the layout can never block a door or overlap itself.
 */
interface Arc {
  /** Distance from the plaza edge (negative: on the cobbles). */
  rimOffset: number;
  fromDeg: number;
  toDeg: number;
  count: number;
  /** Jitter of the angle (degrees) and of the radius (metres). */
  angleJitter?: number;
  radiusJitter?: number;
  scale?: readonly [number, number];
}

/** A hand-placed spot on a ring round the plaza centre. */
interface RimSpot {
  angleDeg: number;
  rimOffset: number;
  scale?: number;
}

/** How far apart two prop centres of a family and everything else must be. */
const SPACING = {
  round: 1.7,
  pine: 1.5,
  cypress: 1.1,
  bush: 1,
  planter: 0.8,
  bench: 1.1,
  well: 2.2,
  bed: 1.9,
  stall: 3.6,
  lantern: 0.5,
} as const;

type Family = keyof typeof SPACING;

const HASH_X = 127.1;
const HASH_Y = 311.7;
const HASH_SCALE = 43_758.5453;
const FULL_TURN_DEG = 360;

/** A repeatable pseudo-random number in [0, 1) for an index and a salt (layout jitter only). */
function jitter01(index: number, salt: number): number {
  const value = Math.sin(index * HASH_X + salt * HASH_Y) * HASH_SCALE;
  return value - Math.floor(value);
}

function arcSpots(arc: Arc, salt: number): PropSpot[] {
  const { rimOffset, fromDeg, toDeg, count, angleJitter = 0, radiusJitter = 0, scale } = arc;
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const angle = degToRad(
      fromDeg + (toDeg - fromDeg) * t + (jitter01(i, salt) - 0.5) * angleJitter,
    );
    const r = PLAZA.radius + rimOffset + (jitter01(i, salt + 1) - 0.5) * 2 * radiusJitter;
    const size = scale ? scale[0] + (scale[1] - scale[0]) * jitter01(i, salt + 3) : 1;
    return {
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
      yawDeg: jitter01(i, salt + 2) * FULL_TURN_DEG,
      scale: size,
    };
  });
}

/** Hand-placed rim spots as ground spots (the yaw is repeatable jitter). */
function rimSpots(spots: readonly RimSpot[], salt: number): PropSpot[] {
  return spots.map(({ angleDeg, rimOffset, scale = 1 }, i) => {
    const angle = degToRad(angleDeg);
    const r = PLAZA.radius + rimOffset;
    return {
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
      yawDeg: jitter01(i, salt) * FULL_TURN_DEG,
      scale,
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

/** The treehouse's tree: nothing else grows into it. */
const TREEHOUSE_SPOT = treehousePosition();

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
  // The mouths of the paths out of the square stay open (and nothing stands on a path).
  if (RESERVED_LAND.some((box) => boxContains(box, spot, PROP_CLEARANCE.path + clearance))) {
    return false;
  }
  if (spotDistance(spot, TREEHOUSE_SPOT) < TREEHOUSE_KEEP_OUT_RADIUS + clearance) return false;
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

reserve("planter", AUTHORED_PLANTERS);
reserve("planter", PORCH_PLANTERS);
reserve("lantern", PORCH_LANTERNS);
reserve("lantern", QUAY_LANTERNS);

/** Salts of the layout jitter (any distinct numbers). */
const SALT = {
  round: 11,
  cypress: 23,
  pine: 37,
  bush: 41,
  flowerBush: 59,
  lantern: 84,
} as const;

/**
 * The frame trees: a few round trees and cypresses between and behind the houses and in the back
 * corners, pines further back behind the "Hakkımda" house. The east side stays open to the harbour.
 */
const FRAME_TREES = {
  round: [
    { angleDeg: 150, rimOffset: 3, scale: 1.1 },
    { angleDeg: 182, rimOffset: 3.5, scale: 1.2 },
    { angleDeg: 232, rimOffset: 4, scale: 1.15 },
    { angleDeg: 258, rimOffset: 8, scale: 1.25 },
    { angleDeg: 300, rimOffset: 5, scale: 1.1 },
    { angleDeg: 40, rimOffset: 2.5, scale: 1 },
  ],
  cypress: [
    { angleDeg: 165, rimOffset: 1.5, scale: 1.15 },
    { angleDeg: 218, rimOffset: 1.2, scale: 1.05 },
    { angleDeg: 250, rimOffset: 1.2, scale: 1.15 },
    { angleDeg: 290, rimOffset: 1.2, scale: 1.2 },
    { angleDeg: 318, rimOffset: 1.5, scale: 1.1 },
  ],
  pine: [
    { angleDeg: 240, rimOffset: 7, scale: 1.3 },
    { angleDeg: 275, rimOffset: 10, scale: 1.4 },
    { angleDeg: 310, rimOffset: 8, scale: 1.3 },
  ],
} as const satisfies Record<TreeKind, readonly RimSpot[]>;

export const TREES: Record<TreeKind, readonly PropSpot[]> = {
  round: claim("round", PROP_CLEARANCE.round, rimSpots(FRAME_TREES.round, SALT.round)),
  cypress: claim("cypress", PROP_CLEARANCE.cypress, rimSpots(FRAME_TREES.cypress, SALT.cypress)),
  pine: claim("pine", PROP_CLEARANCE.pine, rimSpots(FRAME_TREES.pine, SALT.pine)),
};

/* ------------------------------------------------------------------------------------------ */
/* The foreground of the square: what the camera sees between itself and the fountain.        */
/* ------------------------------------------------------------------------------------------ */

/** The well on the west side, in front of the "CV" house. */
export const WELLS: readonly PropSpot[] = claim(
  "well",
  PROP_CLEARANCE.well,
  [{ x: -14, z: 1.4, yawDeg: 70 }].map(scaled),
);

/**
 * Round flower beds in the front of the plaza, clear of the walking lanes. Stage 12A took out the
 * third one, which stood in the mouth of the path down to the promenade (docs/adr/0019).
 */
export const FLOWER_BEDS: readonly PropSpot[] = claim(
  "bed",
  PROP_CLEARANCE.bed,
  [
    { x: -2.4, z: 12.4, scale: 1.1 },
    { x: 3.0, z: 12.0, scale: 1 },
  ].map(scaled),
);

/**
 * Two market stalls on the rim of the plaza, turned to face the fountain (the baked Fantasy Town
 * stalls, docs/adr/0021; a plain procedural stall when the models are missing). They stand outside
 * the "inner" part of the plaza, so the open square keeps its shape.
 */
export const MARKET_STALLS: readonly PropSpot[] = claim(
  "stall",
  PROP_CLEARANCE.stall,
  facingCentre(
    rimSpots(
      [
        { angleDeg: 140, rimOffset: -2.6 },
        { angleDeg: 62, rimOffset: -2.6 },
      ],
      0,
    ),
  ),
);

/**
 * A market stall (docs/adr/0021): the counter's height in metres (the models are baked at scale 2.4,
 * so the counters are 0.89 m high) and the goods laid on it, each as a model, a place on the counter
 * (x along the stall, z across it, metres from its middle) and a scale. One list per stall.
 */
export const MARKET_STALL = {
  counterHeight: 0.89,
  goods: [
    [
      { good: "apple", x: -0.7, z: -0.3, scale: 1.4, yawDeg: 20 },
      { good: "apple", x: -0.45, z: 0.1, scale: 1.4, yawDeg: 80 },
      { good: "apple", x: -0.2, z: -0.25, scale: 1.4, yawDeg: 140 },
      { good: "apple", x: 0.05, z: 0.15, scale: 1.4, yawDeg: 200 },
      { good: "loaf", x: 0.55, z: -0.15, scale: 1, yawDeg: 15 },
      { good: "loaf", x: 0.6, z: 0.25, scale: 1, yawDeg: -10 },
    ],
    [
      { good: "pumpkin", x: -0.6, z: -0.1, scale: 1.2, yawDeg: 40 },
      { good: "pumpkin", x: -0.15, z: 0.15, scale: 1.2, yawDeg: 100 },
      { good: "orange", x: 0.25, z: -0.25, scale: 1.5, yawDeg: 0 },
      { good: "orange", x: 0.45, z: 0.05, scale: 1.5, yawDeg: 0 },
      { good: "orange", x: 0.65, z: -0.2, scale: 1.5, yawDeg: 0 },
      { good: "orange", x: 0.6, z: 0.25, scale: 1.5, yawDeg: 0 },
    ],
  ],
  /** The plain stall of the fallback (no models): counter, two posts and a roof slab. */
  fallback: {
    counter: { x: 2.2, y: 0.89, z: 0.9, color: "#b9814d" },
    post: { size: 0.14, height: 2.6, color: "#7a5230" },
    roof: { x: 2.7, y: 0.12, z: 1.5, lift: 2.65, color: "#b8553a" },
  },
} as const;

/** Spots turned to face the plaza centre (benches). */
function facingCentre(spots: readonly PropSpot[]): PropSpot[] {
  return spots.map((spot) => ({
    ...spot,
    yawDeg: (Math.atan2(-spot.x, -spot.z) / Math.PI) * 180,
  }));
}

/** A loose hedge on the rim and between the houses (solid: the character walks around them). */
export const BUSHES: readonly PropSpot[] = claim(
  "bush",
  PROP_CLEARANCE.bush,
  arcSpots(
    {
      rimOffset: 1.2,
      fromDeg: 100,
      toDeg: 350,
      count: 16,
      angleJitter: 6,
      radiusJitter: 0.6,
      scale: [0.85, 1.2],
    },
    SALT.bush,
  ),
);

export const FLOWER_BUSHES: readonly PropSpot[] = claim(
  "bush",
  PROP_CLEARANCE.bush,
  arcSpots(
    {
      rimOffset: -0.2,
      fromDeg: 108,
      toDeg: 352,
      count: 12,
      angleJitter: 6,
      radiusJitter: 0.35,
      scale: [0.75, 1],
    },
    SALT.flowerBush,
  ),
);

/** Rose bushes round the rim (the garden has its own): by the benches and between the houses. */
export const ROSE_BUSHES: readonly PropSpot[] = claim(
  "bush",
  PROP_CLEARANCE.bush,
  arcSpots(
    {
      rimOffset: RIM_ROSES.rimOffset,
      fromDeg: RIM_ROSES.fromDeg,
      toDeg: RIM_ROSES.toDeg,
      count: RIM_ROSES.count,
      angleJitter: RIM_ROSES.angleJitter,
      scale: RIM_ROSES.scale,
    },
    RIM_ROSES.salt,
  ),
);

/** Planters on the plaza rim, in front of the houses and along the quay. */
export const PLAZA_PLANTERS: readonly PropSpot[] = AUTHORED_PLANTERS;

/** A few benches on the rim of the plaza, facing the fountain. */
export const BENCHES: readonly PropSpot[] = claim(
  "bench",
  PROP_CLEARANCE.bench,
  facingCentre(
    rimSpots(
      [
        { angleDeg: 50, rimOffset: -2.2 },
        { angleDeg: 128, rimOffset: -2.2 },
        { angleDeg: 196, rimOffset: -2.2 },
        { angleDeg: 300, rimOffset: -2.2 },
      ],
      0,
    ),
  ),
);

/** Lanterns on posts along the plaza rim between the houses (quay and porch ones are above). */
export const RIM_LANTERNS: readonly PropSpot[] = claim(
  "lantern",
  PROP_CLEARANCE.lantern,
  arcSpots({ rimOffset: -0.6, fromDeg: 10, toDeg: 350, count: 16, angleJitter: 3 }, SALT.lantern),
);

export const ALL_LANTERNS: readonly PropSpot[] = [
  ...QUAY_LANTERNS,
  ...PORCH_LANTERNS,
  ...RIM_LANTERNS,
];
export const ALL_PLANTERS: readonly PropSpot[] = [...PORCH_PLANTERS, ...PLAZA_PLANTERS];
