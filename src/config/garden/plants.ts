import { SQUARE_MODELS } from "../models";
import type { GroundBox } from "../districts/types";

/**
 * The garden's conifers, clipped boxwood and ornamental grass (stage 15E'). The conifers are the
 * baked Nature Kit pines and cypresses (the Quaternius Stylized Nature MegaKit cannot be fetched
 * without a login, so the plan's fallback applies: `SQUARE_MODELS`), the topiary and the grass are
 * drawn by code. Plain data; metres, degrees, sRGB hex, world coordinates. The conifers and the boxwood are built on every quality tier (each one blocks the navigation grid); only the grass thins on the low tier. Nothing stands on the
 * south path in front of the arrival camera, nor on a path, in a bed or on the water (tests).
 */

/** The conifer models by kind (ids of the manifest; they load with the square). */
export const CONIFER_MODELS = {
  pine: SQUARE_MODELS.tree.pine,
  cypress: SQUARE_MODELS.tree.cypress,
  slender: SQUARE_MODELS.farTree.pine,
} as const;

export type ConiferKind = keyof typeof CONIFER_MODELS;

export interface Conifer {
  id: string;
  kind: ConiferKind;
  x: number;
  z: number;
  yawDeg: number;
  scale: number;
}

/**
 * Conifers along the west and north fences and in the north east corner: they frame the garden and
 * shelter the fire pit. None on the south side: the follow camera stands south of the character, so
 * a tree there would stand in front of the view.
 */
export const GARDEN_CONIFERS: readonly Conifer[] = [
  { id: "west-1", kind: "cypress", x: -90.6, z: 2.4, yawDeg: 0, scale: 0.95 },
  { id: "west-2", kind: "cypress", x: -90.6, z: 6.6, yawDeg: 40, scale: 0.8 },
  { id: "west-3", kind: "slender", x: -90.7, z: 10.4, yawDeg: 90, scale: 0.85 },
  { id: "north-west", kind: "pine", x: -90.6, z: -22.6, yawDeg: 20, scale: 0.9 },
  { id: "north-1", kind: "slender", x: -71.4, z: -22.6, yawDeg: 0, scale: 0.8 },
  // Behind the rosemary rows' east end, not at the tool corner's door: it closed the way in (stage 15 QA).
  { id: "north-east", kind: "cypress", x: -43.4, z: -21, yawDeg: 0, scale: 0.9 },
];

/** A conifer's trunk as a navigation obstacle (radius times its scale). */
export const CONIFER_SOLID_RADIUS_M = 0.35;

export type TopiaryShape = "ball" | "cone" | "tiers";

export interface Topiary {
  id: string;
  shape: TopiaryShape;
  x: number;
  z: number;
  scale: number;
}

/** Clipped boxwood in pairs: by the rose arch, the east gate, the north bench and the deck. */
export const GARDEN_TOPIARY: readonly Topiary[] = [
  { id: "arch-west", shape: "ball", x: -70.3, z: 13.4, scale: 1 },
  { id: "arch-east", shape: "ball", x: -63.7, z: 13.4, scale: 1 },
  { id: "gate-north", shape: "cone", x: -45.6, z: -3, scale: 1.1 },
  { id: "gate-south", shape: "cone", x: -45.6, z: 2.3, scale: 1.1 },
  { id: "north-bench-west", shape: "tiers", x: -69.6, z: -22.4, scale: 1 },
  { id: "north-bench-east", shape: "tiers", x: -64.4, z: -22.4, scale: 1 },
  { id: "deck-west", shape: "cone", x: -90, z: 12.8, scale: 1 },
  { id: "deck-east", shape: "cone", x: -80.4, z: 12.8, scale: 1 },
  { id: "deck-south-east", shape: "ball", x: -80.4, z: 18.2, scale: 1.1 },
];

/** Clipped boxwood: a ball's radius, a cone's, a tier's, their heights, the colours, the sides. */
export const TOPIARY_SHAPES = {
  ball: { radius: 0.5, trunkHeight: 0.18, detail: 1 },
  cone: { radius: 0.48, height: 1.5, trunkHeight: 0.12, sides: 12 },
  /** Each tier's cone is `coneShare` times the step between tiers high (it overlaps the next one). */
  tiers: {
    radii: [0.5, 0.38, 0.26],
    tierHeight: 0.42,
    coneShare: 1.5,
    trunkHeight: 0.15,
    sides: 12,
  },
  trunk: { radius: 0.05, color: "#4a3222", sides: 5 },
  colors: ["#2f5a30", "#386a38", "#2a4f2d"],
  /** Radius of a topiary as a navigation obstacle (times its scale). */
  solidRadius: 0.45,
} as const;

/** A patch of ornamental grass: a box on the ground and how many tufts grow in it. */
export interface GrassPatch {
  id: string;
  box: GroundBox;
  tufts: number;
  essential: boolean;
}

export const GARDEN_GRASS: readonly GrassPatch[] = [
  {
    id: "deck-north",
    box: { minX: -91, maxX: -87, minZ: 10.5, maxZ: 11.7 },
    tufts: 4,
    essential: true,
  },
  {
    id: "south-fence",
    box: { minX: -58, maxX: -46, minZ: 18.2, maxZ: 19.2 },
    tufts: 7,
    essential: false,
  },
  {
    id: "tool-corner",
    box: { minX: -53, maxX: -47, minZ: -14.7, maxZ: -13.9 },
    tufts: 5,
    essential: true,
  },
  {
    id: "north-fence",
    box: { minX: -73, maxX: -69, minZ: -23.4, maxZ: -22.3 },
    tufts: 4,
    essential: false,
  },
  {
    id: "arch-west",
    box: { minX: -72.2, maxX: -70.6, minZ: 15.5, maxZ: 19 },
    tufts: 4,
    essential: true,
  },
  {
    id: "arch-east",
    box: { minX: -63.4, maxX: -61.8, minZ: 15.5, maxZ: 19 },
    tufts: 4,
    essential: false,
  },
  {
    id: "east-fence",
    box: { minX: -44.6, maxX: -43.4, minZ: 4, maxZ: 12 },
    tufts: 5,
    essential: false,
  },
];

/** A tuft of ornamental grass: blades in a fan, their size and tilt, the colours (tan, gold and green). */
export const GRASS_TUFT = {
  blades: 9,
  height: { min: 0.55, max: 0.95 },
  bladeRadius: 0.025,
  sides: 3,
  /** How far a blade leans out from the tuft's middle (radians) and how far its foot is from it (metres). */
  lean: { min: 0.12, max: 0.5 },
  footSpread: 0.07,
  /** A blade's brightness runs from foot to tip over `ramp`; its fan angle is jittered by up to `angleJitter` radians. */
  ramp: [0.7, 1.05] as const,
  angleJitter: 0.5,
  colors: ["#b8a35a", "#8f9a4a", "#c9b46a", "#6f8a3d"],
  seed: 101,
} as const;

/** A grass blade's colour is its tuft's, brightened or darkened by a factor in this range. */
export const GRASS_BLADE_SHADE = { min: 0.88, max: 1.1 } as const;

/** A conifer without its model is a trunk and three cones (sized for scale 1, about the model's 6 m): their size and colour. */
export const GARDEN_STAND_IN_CONIFER = {
  trunk: { radius: 0.12, height: 0.9, sides: 6, color: "#4a3222" },
  tiers: [
    { radius: 1.1, height: 2.2, at: 0.7 },
    { radius: 0.85, height: 2, at: 2 },
    { radius: 0.55, height: 1.8, at: 3.4 },
  ],
  sides: 8,
  color: "#2f5a3a",
} as const;

/**
 * The colour a builder takes when a list of colours has no entry for an index (never with the
 * shipped lists; the code indexes them with `noUncheckedIndexedAccess`). The literals live here so
 * the palette guard (`tests/config/noPink.test.ts`) sees them.
 */
export const GARDEN_FALLBACK_COLORS = {
  grass: "#b8a35a",
  topiary: "#2f5a30",
  bloom: "#f2efe6",
  timber: "#4a3222",
} as const;
