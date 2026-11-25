import { GARDEN_DISTRICT } from "../districts/garden";
import type { GroundBox } from "../districts/types";
import { GARDEN_HUB } from "./roses";
import { GARDEN_PERGOLA } from "./structures";

/**
 * The botanical garden's ground plan (stage 12B, docs/adr/0019): gravel paths with stone kerbs, a
 * round plaza where the two main paths cross (the rose garden stands in it), a round end of the
 * north path, and two narrow spurs, to the pergola and to the pond. Everything is in world
 * coordinates (metres; the camera looks north, -z; +x east, +z south), inside the district's fence.
 */

export const GARDEN_BOUNDS: GroundBox = GARDEN_DISTRICT.bounds;

/** Beds, the pond and the pergola keep this far from the fence. */
export const GARDEN_EDGE_MARGIN_M = 1;

/**
 * A strip of gravel path; `kerb` lines its two long sides with stone. A strip may lie higher than
 * the gravel and have its own colour (the pergola's flagged floor).
 */
export interface PathStrip extends GroundBox {
  id: string;
  kerb: boolean;
  lift?: number;
  color?: string;
}

/** A round patch of gravel. */
export interface PathDisc {
  id: string;
  center: { x: number; z: number };
  radius: number;
  segments: number;
}

const MAIN_WIDTH = 3;
/** The east-west path stops this far in from the fence on the west (the sunflowers' bed lies there). */
const WEST_END_MARGIN = 2;
const SPUR_WIDTH = 2;
const HALF = 1 / 2;
const mainHalf = MAIN_WIDTH / 2;
const spurHalf = SPUR_WIDTH / 2;

/** z of the south edge of the north-south path's north end: the middle of the round end. */
const NORTH_END_Z = -20;
/** The pond's landing: a small paved platform at the end of the spur to the pond. */
const POND_SPUR_X = -75;
const POND_LANDING = { halfWidth: 2, minZ: -10.3, maxZ: -8.7 };

const pergolaFloor: GroundBox = {
  minX: GARDEN_PERGOLA.center.x - GARDEN_PERGOLA.length / 2 - GARDEN_PERGOLA.floor.marginX,
  maxX: GARDEN_PERGOLA.center.x + GARDEN_PERGOLA.length / 2 + GARDEN_PERGOLA.floor.marginX,
  minZ: GARDEN_PERGOLA.center.z - GARDEN_PERGOLA.depth / 2 - GARDEN_PERGOLA.floor.marginZ,
  maxZ: GARDEN_PERGOLA.center.z + GARDEN_PERGOLA.depth / 2 + GARDEN_PERGOLA.floor.marginZ,
};

const STRIPS: readonly PathStrip[] = [
  {
    id: "east-west",
    minX: GARDEN_BOUNDS.minX + WEST_END_MARGIN,
    maxX: GARDEN_BOUNDS.maxX,
    minZ: GARDEN_HUB.z - mainHalf,
    maxZ: GARDEN_HUB.z + mainHalf,
    kerb: true,
  },
  {
    id: "north-south",
    minX: GARDEN_HUB.x - mainHalf,
    maxX: GARDEN_HUB.x + mainHalf,
    minZ: NORTH_END_Z,
    maxZ: GARDEN_BOUNDS.maxZ,
    kerb: true,
  },
  {
    id: "pergola-spur",
    minX: GARDEN_PERGOLA.center.x - spurHalf,
    maxX: GARDEN_PERGOLA.center.x + spurHalf,
    minZ: pergolaFloor.maxZ,
    maxZ: GARDEN_HUB.z - mainHalf,
    kerb: true,
  },
  {
    id: "pond-spur",
    minX: POND_SPUR_X - spurHalf,
    maxX: POND_SPUR_X + spurHalf,
    minZ: POND_LANDING.maxZ,
    maxZ: GARDEN_HUB.z - mainHalf,
    kerb: true,
  },
  {
    id: "pond-landing",
    minX: POND_SPUR_X - POND_LANDING.halfWidth,
    maxX: POND_SPUR_X + POND_LANDING.halfWidth,
    minZ: POND_LANDING.minZ,
    maxZ: POND_LANDING.maxZ,
    kerb: true,
  },
  {
    id: "pergola-floor",
    ...pergolaFloor,
    kerb: false,
    lift: GARDEN_PERGOLA.floor.lift,
    color: GARDEN_PERGOLA.floor.color,
  },
];

const DISCS: readonly PathDisc[] = [
  // Where the two main paths cross: the rose garden stands in it.
  { id: "plaza", center: { ...GARDEN_HUB }, radius: 6.5, segments: 32 },
  // The north end of the north-south path, with a bench.
  { id: "north-end", center: { x: GARDEN_HUB.x, z: NORTH_END_Z }, radius: 2.7, segments: 20 },
];

export const GARDEN_PATHS = {
  /** The gravel lies this far above the floor (and above the gates' connector paths). */
  lift: 0.03,
  color: "#dfcb9d",
  /**
   * The gravel strips are laid in tiles about `size` metres wide, each one of these colours (stage
   * 15E': a path of mixed pebbles and flagstone, not one flat sheet). A strip lies `stripStep` higher
   * than the one before it, so where two strips cross the upper one shows and nothing flickers.
   */
  tiles: {
    size: 1.6,
    colors: ["#d6c7a2", "#c9ba96", "#dccfae", "#bfb08c", "#d1c19b"],
    stripStep: 0.0006,
    seed: 47,
  },
  kerb: { width: 0.18, height: 0.07, color: "#c4b79b", colorDark: "#b4a68a", minLength: 0.3 },
  /** The kerb round a round patch is cut into blocks about this long. */
  ringBlockLength: 1.1,
  /** Each block of the ring is this much longer than the step between two (they overlap). */
  ringOverlap: 1.08,
  strips: STRIPS,
  discs: DISCS,
} as const;

/** The middle of the pond's landing: a walk to the pond ends here (tests). */
export const POND_LANDING_POINT = {
  x: POND_SPUR_X,
  z: (POND_LANDING.minZ + POND_LANDING.maxZ) * HALF,
} as const;
