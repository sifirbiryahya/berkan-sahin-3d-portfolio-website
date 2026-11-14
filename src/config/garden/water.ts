import { SOUTH_GATE_X } from "../districts/garden";
import type { GroundBox } from "../districts/types";
import type { PetalFanSpec } from "../flowers";

/**
 * The garden's water (stage 12B): an oval pond with a stone edge, lily pads and rocks in the north
 * west; a narrow stream running east from it, across the north-south path (a small flat-decked
 * bridge carries the path over it) to a little basin. Plain data; metres, degrees, sRGB hex.
 * The water is a flat coloured sheet just above the ground (it lies over the gravel where it
 * crosses the path; the bridge deck covers that).
 */

/** An oval of water: its middle, its two radii and how finely it is cut. */
export interface Oval {
  center: { x: number; z: number };
  radiusX: number;
  radiusZ: number;
  segments: number;
}

/** A ring of stone blocks round an oval, `offset` outside its shore. */
export interface StoneEdge {
  count: number;
  offset: number;
  width: number;
  height: number;
  /** Each block is this much longer than the step between two blocks (they overlap). */
  overlap: number;
}

export const GARDEN_WATER = {
  color: "#6cb8c9",
  /** The sheet lies this far above the ground. */
  lift: 0.04,
  /** Brightness at the middle of an oval and at its shore: deeper in the middle. */
  shade: [0.78, 1] as readonly [number, number],
  stone: "#c9bda3",
  stoneDark: "#b3a78c",
} as const;

export const GARDEN_POND = {
  oval: {
    center: { x: -80, z: -15 },
    radiusX: 6.5,
    radiusZ: 4.5,
    segments: 28,
  } satisfies Oval,
  edge: { count: 26, offset: 0.3, width: 0.5, height: 0.14, overlap: 1.15 } satisfies StoneEdge,
  /** The pond is cut into this many strips across for the navigation grid. */
  obstacleSlabs: 12,
  lilies: {
    pads: 9,
    padRadius: { min: 0.25, max: 0.4 },
    padSides: 7,
    padColor: "#4f8f3f",
    /** A pad lies this far above the water. */
    padLift: 0.012,
    /** Pads keep inside this share of the radii (away from the shore). */
    keepIn: 0.8,
    /** The first few pads carry a flower: its radius and colours. */
    flowers: 4,
    flowerRadius: 0.13,
    flowerColors: ["#f27aa0", "#fff0f4"],
    flowerPetals: {
      count: 8,
      inner: 0.2,
      width: 0.8,
      liftDeg: 25,
      kiteAt: 0,
    } satisfies PetalFanSpec,
    flowerShade: [0.85, 1] as readonly [number, number],
    /** A flower lies this far above its pad. */
    flowerLift: 0.005,
    seed: 83,
  },
  rocks: {
    count: 4,
    radius: { min: 0.3, max: 0.5 },
    /** Rocks are flattened (height share of the radius). */
    squash: 0.6,
    colors: ["#9a9588", "#8d887c"],
    keepIn: 0.7,
    seed: 89,
  },
} as const;

export const GARDEN_STREAM = {
  /** The stream's middle line (z), width, and where it runs (x): into the pond and to the basin. */
  z: -15,
  width: 1.6,
  // The ends just meet the pond's and the basin's shore (the sheets do not overlap).
  fromX: -73.7,
  toX: -58.9,
  basin: {
    oval: {
      center: { x: -57, z: -15 },
      radiusX: 2.2,
      radiusZ: 1.7,
      segments: 18,
    } satisfies Oval,
    edge: { count: 12, offset: 0.25, width: 0.4, height: 0.12, overlap: 1.2 } satisfies StoneEdge,
    obstacleSlabs: 5,
  },
  /** The sheet lies this far above the ponds' (so where they meet it does not flicker). */
  lift: 0.003,
  /** The shore ring of an oval is left open this far past the stream's ends. */
  mouthMargin: 1,
  /** Stone strips along both banks (not under the bridge): distance from the water, size. */
  bank: { offset: 0.15, width: 0.3, height: 0.1, minLength: 0.4 },
} as const;

export const GARDEN_BRIDGE = {
  /** On the north-south path. */
  x: SOUTH_GATE_X,
  /** Deck width (as wide as the path) and length (over the stream: its width plus a landing each side). */
  width: 3,
  length: 3.4,
  /** The deck is nearly level with the ground (the character has no height system). */
  deckHeight: 0.06,
  /** Light wood: the timber texture darkens it, and a dark bridge reads as one brown block from afar. */
  boards: { count: 8, gap: 0.04, color: "#e8d0a2", colorDark: "#dcc190" },
  rail: {
    postSize: 0.12,
    postHeight: 0.62,
    /** The hand rail arches this far above the posts, in this many straight pieces. */
    rise: 0.2,
    pieces: 6,
    size: 0.08,
    balusters: 3,
    balusterSize: 0.05,
    color: "#e2c898",
  },
} as const;

/** The bridge deck on the ground. */
export function bridgeBox(): GroundBox {
  return {
    minX: GARDEN_BRIDGE.x - GARDEN_BRIDGE.width / 2,
    maxX: GARDEN_BRIDGE.x + GARDEN_BRIDGE.width / 2,
    minZ: GARDEN_STREAM.z - GARDEN_BRIDGE.length / 2,
    maxZ: GARDEN_STREAM.z + GARDEN_BRIDGE.length / 2,
  };
}

/** The stream's two stretches, either side of the bridge deck (x from, x to). */
export function streamRuns(): { from: number; to: number }[] {
  const deck = GARDEN_BRIDGE.width / 2;
  return [
    { from: GARDEN_STREAM.fromX, to: GARDEN_BRIDGE.x - deck },
    { from: GARDEN_BRIDGE.x + deck, to: GARDEN_STREAM.toX },
  ];
}
