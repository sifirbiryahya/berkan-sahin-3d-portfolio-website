import type { GroundBox } from "../districts/types";
import { DISTRICT_MODELS } from "../models";
import { modelSize } from "../roomModels";

/**
 * The garden's fire-pit corner and tool corner (stage 15E', "erkek bahçesi"): a dark timber deck in
 * the south west with a stone fire pit, four benches round it, a picnic table and planter boxes;
 * and in the north east a tool wall with a workbench, the garden tools of Poly Haven's `the_shed`
 * collection and another planter. The pit, the benches' models, the planters and the tools are
 * textured models of the atlas group `garden` (docs/adr/0022); the deck, the table, the wall and the
 * workbench are drawn by code, and so is the stand-in for any model that did not load, so the
 * navigation obstacles (`obstacles.ts`) always match what is drawn. Plain data; metres, degrees,
 * sRGB hex, world coordinates. The benches are in `GARDEN_BENCHES` (`structures.ts`).
 */

/** The fire pit's centre, and how far the benches stand from it (they face it). */
const FIRE_PIT_AT = { x: -86.4, z: 15.5 } as const;
export const FIRE_PIT_BENCH_RING_M = 3;

export const GARDEN_DECK = {
  /** The dark timber deck (boards along x) the fire pit corner stands on. */
  box: { minX: -90.6, maxX: -79.8, minZ: 12.2, maxZ: 18.8 } satisfies GroundBox,
  /** The boards' top is this high; a frame of this height and width runs round the edge. */
  height: 0.1,
  frame: { width: 0.12, color: "#4a3222" },
  boardWidth: 0.22,
  /** A board is this thick and this much narrower than its place (the dark base shows in the gap). */
  boardThickness: 0.03,
  boardGap: 0.012,
  /** Each board takes one of these colours (dark walnut, weathered). */
  colors: ["#7a5638", "#84603f", "#6f4e34", "#7d5a3c"],
  seed: 61,
} as const;

/** A model-or-stand-in object standing at a place. */
export interface CampPlace {
  x: number;
  z: number;
  yawDeg: number;
}

export const FIRE_PIT = {
  at: FIRE_PIT_AT,
  /** The stone ring's radius with a margin: the navigation obstacle. */
  solidRadius: 0.85,
  /** The dark ash bed inside the ring and the three logs laid across it (a stand-in ring is drawn without the model). */
  ash: { radius: 0.5, color: "#221d1a", lift: 0.02, sides: 12 },
  logs: {
    count: 3,
    radius: 0.075,
    length: 0.75,
    height: 0.12,
    sides: 6,
    stack: 1.3,
    color: "#3b2a1d",
  },
  /**
   * The embers between the logs: small glowing lumps on the glass material (unlit, so they shine at
   * night and bloom on the high tier), scattered over a disc of `radius` at `y` over the ground.
   * The glow by day is dim (the glass follows the time of day). A warm pool lies under them at night
   * (`NIGHT_POOLS.garden`). The same lumps are drawn with or without the pit model.
   */
  embers: {
    count: 11,
    radius: 0.36,
    sizeM: 0.075,
    /** A lump is this share of `sizeM` across (random between the two). */
    scale: { min: 0.7, max: 1 },
    y: 0.1,
    color: "#ff7424",
    seed: 71,
  },
  /** The ring of blocks that stands in for the model: block count, radius, size and heights. */
  standIn: {
    blocks: 9,
    radius: 0.62,
    size: { x: 0.42, y: 0.3, z: 0.3 },
    color: "#8a8a82",
    colorDark: "#6f6f69",
  },
} as const;

/** The picnic table (timber, drawn by code): along its length, seen from above `yawDeg`. */
export const PICNIC_TABLE = {
  at: { x: -81.1, z: 15.5, yawDeg: 90 } satisfies CampPlace,
  /** Along the table, and across it including the benches. */
  length: 2.0,
  top: { width: 0.8, height: 0.8, thickness: 0.06, boards: 3, boardGap: 0.02 },
  /** A trestle stands this far in from the table's end; its legs reach up to this share of the top's half width. */
  trestle: { inset: 0.3, topShare: 0.4 },
  /** Each bench: its width across, seat height and how far its edge stands from the table's. */
  bench: { width: 0.3, seatHeight: 0.5, thickness: 0.05, gap: 0.22 },
  leg: { size: 0.07 },
  wood: "#6a4a2e",
  woodDark: "#4a3222",
} as const;

/** Width (across) of the table with its benches, the navigation footprint's second side. */
export const PICNIC_TABLE_ACROSS =
  PICNIC_TABLE.top.width + 2 * (PICNIC_TABLE.bench.gap + PICNIC_TABLE.bench.width);

/** A planter box: which model (index into `DISTRICT_MODELS.garden.planters`) and where. */
export interface GardenPlanter extends CampPlace {
  id: string;
  model: 0 | 1;
}

export const GARDEN_PLANTERS: readonly GardenPlanter[] = [
  { id: "deck-north-east", model: 1, x: -82.4, z: 12.9, yawDeg: 0 },
  { id: "deck-south-west", model: 0, x: -89.5, z: 18.3, yawDeg: 0 },
  { id: "tool-corner", model: 0, x: -53, z: -17.2, yawDeg: 90 },
];

/** The size of a planter box as the baked model (width along its length, depth across). */
export function planterSize(planter: GardenPlanter): {
  width: number;
  depth: number;
  height: number;
} {
  return modelSize(DISTRICT_MODELS.garden.planters[planter.model]);
}

/** What grows in a planter: soil, a few grass tufts and these blooms (red and white), by seed. */
export const PLANTER_PLANTING = {
  /** The soil sheet lies at this share of the box's height, `inset` in from its walls. */
  soil: { inset: 0.07, color: "#4a3426", heightShare: 0.8, thickness: 0.02 },
  /** Tufts and blooms keep this far in from the box's edge (`reachInset`); the tufts are this high (a share of a tuft's). */
  reachInset: 0.14,
  tufts: 5,
  tuftScale: 0.6,
  blooms: 6,
  bloomColors: ["#c8102e", "#f2efe6", "#7a1020"],
  bloomRadius: 0.07,
  /** A bloom is a squashed ball: its height is this many times its radius, it stands this high over the soil, and its brightness runs from foot to tip over `shade`. */
  bloomHeightShare: 1.6,
  bloomLift: { min: 0.25, max: 0.42 },
  bloomShade: [0.8, 1.05] as const,
  /** A planter whose model did not load is a box of this colour. */
  standInColor: "#4a3222",
  seed: 83,
} as const;

/**
 * The tool wall in the north east: planks on two posts, the tools hung and leaned on it, a workbench
 * in front. It stands in the free ground between the rosemary rows (north) and the hydrangeas
 * (south), nearly 1 m in front of the rosemary (the ground between is blocked) and with a 2.2 m walk between
 * the bench and the hydrangeas, so it can be walked up to (stage 15 QA: it stood against them, and the lane between
 * the rows let the character walk behind it and through the bed; `obstacles.ts` now closes the rows,
 * the lane and the ground behind the wall).
 */
export const TOOL_CORNER = {
  wall: {
    center: { x: -49, z: -17.2 },
    width: 6,
    height: 1.9,
    thickness: 0.14,
    plankWidth: 0.5,
    plankGap: 0.012,
    colors: ["#4a3222", "#52392a", "#44301f"],
    postSize: 0.2,
    /** The posts stand this far behind the wall's front face. */
    postSetback: 0.04,
    /** The pegs the hose and the trowel hang on: size, how far they stand out, their heights and how far left of the tool. */
    peg: { size: 0.045, out: 0.12, heights: [0.95, 1.1], offsetX: 0.25 },
    cap: { height: 0.1, overhang: 0.08, color: "#2a1d14" },
    /** The tools lean out from the wall by this much at the foot, and the wall's navigation obstacle is this deep. */
    obstacleDepth: 0.9,
  },
  workbench: {
    at: { x: -49.2, z: -15.85 },
    width: 2.4,
    depth: 0.8,
    height: 0.85,
    topThickness: 0.07,
    leg: 0.08,
    shelfHeight: 0.28,
    shelfThickness: 0.04,
    wood: "#9a7650",
    woodDark: "#6a4a30",
  },
  /** The tools by their x on the wall (z is the wall's front). `leanDeg` tilts a tool back against it. */
  items: {
    spade: { x: -51.6, leanDeg: 15, yawDeg: 4 },
    pickaxe: { x: -50.7, leanDeg: 13, yawDeg: -6 },
    hose: { x: -47.1, y: 0.95 },
    wateringCan: { x: -50.2, yawDeg: 30 },
    trowel: { x: -48.2, yawDeg: -25 },
    bucket: { x: -46.3, z: -15.95 },
  },
  /** A tool leans out from the wall by this much more than its tilt needs. */
  footGap: 0.04,
  /** Radius of the bucket as a navigation obstacle. */
  bucketRadius: 0.32,
  /** The bucket where its model did not load: a timber pail. */
  bucketStandIn: { radiusTop: 0.2, radiusBottom: 0.17, height: 0.5, sides: 8, color: "#6a4a2e" },
} as const;
