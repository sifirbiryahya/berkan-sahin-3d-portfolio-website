import { SOUTH_GATE_X } from "../districts/garden";
import { FIRE_PIT, FIRE_PIT_BENCH_RING_M } from "./camp";
import { ROSE_COLORS } from "../flowers";
import { CLUTTER } from "../props";

/**
 * The garden's wooden structures (stage 12B): a pergola hung with wisteria in the north east, the
 * benches and the rose arch over the south path. Plain data; metres, degrees, sRGB hex.
 */

export const GARDEN_PERGOLA = {
  center: { x: -51, z: -8.5 },
  /** Along x, and across (z). */
  length: 9,
  depth: 3.4,
  postSize: 0.16,
  postHeight: 2.5,
  postsPerSide: 4,
  /** Two long beams on the posts' tops (their height and thickness). */
  beam: { height: 0.16, thickness: 0.2 },
  /** Cross rafters over the beams: count, size, how far they reach past the beams. */
  rafter: { count: 11, height: 0.1, width: 0.12, overhang: 0.35 },
  /** The paved floor under it reaches this far past the posts. */
  floor: { marginX: 0.4, marginZ: 0.2, lift: 0.032, color: "#cdbf9f" },
  wood: "#cdb48a",
  woodDark: "#a88a60",
  /** The climbing vine round each post. */
  vine: { radius: 0.045, sides: 3, color: "#4a7d37", heightShare: 0.9 },
  /** Hanging ivy and vine clusters (a cone each) under the rafters; green, no purple blooms. */
  wisteria: {
    clusters: 36,
    /** The longest cluster still clears the character's head (see structures.test.ts). */
    length: { min: 0.35, max: 0.6 },
    radius: 0.09,
    sides: 5,
    shade: [0.75, 1] as readonly [number, number],
    colors: ["#3f7a3a", "#4f8f45", "#2f6a34"],
    /** The clusters hang this far in from the pergola's edge. */
    inset: 0.25,
    /** A second, shorter and thinner cluster hangs beside each: its length and radius (shares), its offset (metres). */
    side: { length: 0.6, radius: 0.75, offset: 0.09 },
    seed: 71,
  },
  /** Radius of a post as a navigation obstacle. */
  obstacleRadius: 0.2,
} as const;

/**
 * The bench of the square (`CLUTTER.bench`) is used as is; its navigation footprint is its length
 * by its seat's depth and a margin for the backrest.
 */
export const GARDEN_BENCH = {
  length: CLUTTER.bench.length,
  depth: CLUTTER.bench.seatDepth + 0.1,
} as const;

export interface GardenBench {
  id: string;
  x: number;
  z: number;
  /** Which way it faces (0 = south, 90 = east, 180 = north). */
  yawDeg: number;
}

/** Ids of the seats of the garden's benches start with this (they can be sat on, like the park's). */
export const GARDEN_BENCH_SEAT_PREFIX = "garden-bench:";

export function gardenBenchSeatId(id: string): string {
  return `${GARDEN_BENCH_SEAT_PREFIX}${id}`;
}

/** The four benches round the fire pit: one on each side, all facing it. */
const FIRE_PIT_BENCHES: readonly GardenBench[] = [
  { id: "firepit-north", x: FIRE_PIT.at.x, z: FIRE_PIT.at.z - FIRE_PIT_BENCH_RING_M, yawDeg: 0 },
  { id: "firepit-south", x: FIRE_PIT.at.x, z: FIRE_PIT.at.z + FIRE_PIT_BENCH_RING_M, yawDeg: 180 },
  { id: "firepit-west", x: FIRE_PIT.at.x - FIRE_PIT_BENCH_RING_M, z: FIRE_PIT.at.z, yawDeg: 90 },
  { id: "firepit-east", x: FIRE_PIT.at.x + FIRE_PIT_BENCH_RING_M, z: FIRE_PIT.at.z, yawDeg: -90 },
];

export const GARDEN_BENCHES: readonly GardenBench[] = [
  { id: "pergola-west", x: -53.2, z: -9.4, yawDeg: 0 },
  { id: "pergola-east", x: -48.8, z: -9.4, yawDeg: 0 },
  // Back from the pond's stone edge, so the walk to its seat (1.6 m in front) is not into the water.
  { id: "pond", x: -78.2, z: -7.4, yawDeg: 180 },
  { id: "north-end", x: SOUTH_GATE_X, z: -22, yawDeg: 0 },
  { id: "south-west", x: SOUTH_GATE_X - 2.3, z: 12.5, yawDeg: 90 },
  { id: "south-east", x: SOUTH_GATE_X + 2.3, z: 12.5, yawDeg: -90 },
  ...FIRE_PIT_BENCHES,
];

const HALF = 1 / 2;

/** The pergola's posts: which side (-1 north, 1 south), their number along it, and where each stands. */
export function pergolaPostSpots(): { side: -1 | 1; index: number; x: number; z: number }[] {
  const { center, length, depth, postSize, postsPerSide } = GARDEN_PERGOLA;
  const spots: { side: -1 | 1; index: number; x: number; z: number }[] = [];
  for (const side of [-1, 1] as const) {
    for (let index = 0; index < postsPerSide; index += 1) {
      spots.push({
        side,
        index,
        x: center.x + (index / (postsPerSide - 1) - HALF) * (length - postSize),
        z: center.z + side * (depth / 2 - postSize / 2),
      });
    }
  }
  return spots;
}

/** The rose arch over the south path, wound with climbing roses. */
export const ROSE_ARCH = {
  x: SOUTH_GATE_X,
  z: 15,
  /** Clear width between the posts (the path is wider). */
  gapWidth: 2.6,
  postSize: 0.12,
  height: 2.2,
  /** Rise of the curved top above the posts, and the number of pieces it is made of. */
  rise: 0.45,
  pieces: 6,
  depth: 0.35,
  color: "#d6cebf",
  /**
   * Climbing roses: clusters along the posts and the top, each a few leaves round its point
   * (`spread` metres) and blooms facing out of the arch, a little in front of it.
   */
  climbers: {
    perPost: 3,
    onTop: 4,
    spread: 0.2,
    leaves: 5,
    blooms: 2,
    bloomRadius: { min: 0.05, max: 0.065 },
    ahead: 0.12,
    /** How far a leaf may lean (radians), and a bloom may tip and roll (radians), at random. */
    leafLean: 0.5,
    bloomTip: 0.25,
    bloomRoll: 0.5,
  },
  bloomColor: ROSE_COLORS.scarlet,
  seed: 13,
} as const;

/** x of the arch's two post lines (`side` -1 west, 1 east). */
export function archPostX(side: -1 | 1): number {
  return ROSE_ARCH.x + side * (ROSE_ARCH.gapWidth / 2 + ROSE_ARCH.postSize / 2);
}
