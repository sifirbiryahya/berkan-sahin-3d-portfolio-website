import { PIER_DISTRICT } from "../districts/pier";
import type { GroundBox } from "../districts/types";
import { GROUND_Y, SEA_LEVEL } from "../world";

/**
 * The walkable pier's ground plan (stage 12E, docs/adr/0019): a long deck out over the water from
 * the gym's beach, with a wider platform (the head) at its end where the motor boat is moored. World
 * coordinates, metres (the camera looks north, -z; +x east, towards the sea; +z south), sRGB hex
 * colours. The deck's top lies a hair over `GROUND_Y`: the character is always drawn at `GROUND_Y`,
 * so it never sinks into the planks.
 */

export const PIER_BOUNDS: GroundBox = PIER_DISTRICT.bounds;

/** The long deck: 4 m wide, from the gate (on the sand) out to the head. */
export const PIER_DECK: GroundBox = { minX: 28, maxX: 60, minZ: 67, maxZ: 71 };

/** The head: a platform at the sea end of the deck, wider than it, with the mooring on its south side. */
export const PIER_HEAD: GroundBox = { minX: 60, maxX: 68, minZ: 65, maxZ: 73 };

/** Look and structure of the pier: the planks and the timber under and beside them. */
export const PIER_LOOK = {
  /** The planks' top surface lies this far over the walkable ground. */
  topLift: 0.02,
  /** The slab's thickness (planks) under the top surface. */
  slabThickness: 0.22,
  plankColor: "#b58e63",
  timberColor: "#6b4a30",
  /** Beams under the slab: along the deck at two lines, across under the head at a spacing. */
  beam: { size: 0.22, inset: 0.45, crossSpacingM: 2, drop: 0.3 },
  /** Piles: round timber from the sea floor to the slab, a pair across the deck at this spacing. */
  pile: { spacingM: 4, radius: 0.17, segments: 6, bottom: SEA_LEVEL - 1.8, inset: 0.3 },
} as const;

/** Height of the walking surface. */
export const PIER_TOP_Y = GROUND_Y + PIER_LOOK.topLift;

/** One straight run of rope rail: posts at most `postSpacingM` apart and a rope between them. */
export interface PierRailRun {
  id: string;
  /** True: it runs along x at the fixed `at` (z); false: along z at the fixed `at` (x). */
  alongX: boolean;
  at: number;
  from: number;
  to: number;
  /** Built on every quality tier; the others only above the low one. */
  essential: boolean;
}

/** The rope rail: its posts, its rope and where its runs are (they leave the mooring open). */
export const PIER_RAIL = {
  postSize: 0.09,
  postHeight: 0.95,
  ropeSize: 0.04,
  ropeHeight: 0.8,
  postSpacingM: 2,
  postColor: "#6b4a30",
  ropeColor: "#e9dcc0",
  /** How far inside the deck's edge the line of posts stands. */
  edgeInsetM: 0.12,
  runs: [
    {
      id: "deck-north",
      alongX: true,
      at: PIER_DECK.minZ + 0.12,
      from: 30,
      to: PIER_DECK.maxX,
      essential: false,
    },
    {
      id: "deck-south",
      alongX: true,
      at: PIER_DECK.maxZ - 0.12,
      from: 30,
      to: PIER_DECK.maxX,
      essential: false,
    },
    {
      id: "head-north",
      alongX: true,
      at: PIER_HEAD.minZ + 0.12,
      from: PIER_HEAD.minX,
      to: PIER_HEAD.maxX - 0.12,
      essential: false,
    },
    {
      id: "head-east",
      alongX: false,
      at: PIER_HEAD.maxX - 0.12,
      from: PIER_HEAD.minZ + 0.12,
      to: PIER_HEAD.maxZ - 0.12,
      essential: false,
    },
    {
      id: "head-south-west",
      alongX: true,
      at: PIER_HEAD.maxZ - 0.12,
      from: PIER_HEAD.minX,
      to: 62,
      essential: false,
    },
    {
      id: "head-south-east",
      alongX: true,
      at: PIER_HEAD.maxZ - 0.12,
      from: 66,
      to: PIER_HEAD.maxX - 0.12,
      essential: false,
    },
  ] satisfies readonly PierRailRun[],
} as const;

/** Names of the pier's objects in the built scene (the groups and meshes tests and the driver look up). */
export const PIER_NAMES = {
  group: "pier:group",
  planks: "pier:planks",
  timber: "pier:timber",
  flat: "pier:flat",
  glass: "pier:glass",
} as const;
