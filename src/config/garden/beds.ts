import type { FlowerSpeciesId } from "../flowers";

/**
 * The botanical garden's flower beds (stage 12B): each a rectangle of soil with a low stone kerb,
 * planted with clumps of one species or a mix. Plain data: place, size, species, colours and
 * density; `src/three/builders/garden/bedPlan.ts` turns it into clumps. Metres, sRGB hex, world
 * coordinates. A test checks that no bed reaches a path, the water, a structure or another bed.
 */

interface BedMix {
  species: FlowerSpeciesId;
  /** Its share of the bed's clumps (the shares are relative). */
  share: number;
}

export interface FlowerBed {
  id: string;
  mix: readonly BedMix[];
  center: { x: number; z: number };
  /** Along x and along z. */
  width: number;
  depth: number;
  /** Clumps per square metre at full foliage. */
  density: number;
  /** The bed's own colours, instead of the species' palette. */
  palette?: readonly string[];
  /** Clump scale range, where it differs from `BED_STYLE.scale`. */
  scale?: { min: number; max: number };
  /** How the bed's mound is tinted, where it differs from `BED_STYLE.mound.tint` (the colours default to the bed's own). */
  moundTint?: { colors?: readonly string[]; share?: number; mix?: number };
  /** Which way the clumps face (0 = south, towards the camera; 90 = east); random when absent. */
  yawDeg?: number;
  /** How far a clump may stray from its place in the grid, as a share of the grid's cell. */
  jitter: number;
  seed: number;
}

/** How a bed is drawn and planted. */
export const BED_STYLE = {
  kerb: { height: 0.1, color: "#c9bda3", colorDark: "#b3a78c" },
  /** The soil lies in the kerb, this far in from its edge, this thick. */
  soil: { inset: 0.12, thickness: 0.02, color: "#5a4030" },
  /** Clumps keep this far from the bed's edge. */
  edgeInset: 0.22,
  /** A clump is scaled by a random factor in this range (a bed may have its own range). */
  scale: { min: 1.15, max: 1.5 },
  /**
   * The leafy mound that fills a bed (a jittered low-resolution grid over the soil, one vertex about
   * every `cell` metres), so a bed reads as planted from afar and not as bare soil. Its vertices
   * are painted with these greens; `tint.share` of them take the bed's flower colours, mixed in by
   * `tint.mix`, which gives the bed patches of colour between the clumps.
   */
  mound: {
    cell: 0.7,
    /** How far an inner vertex may stray from its place in the grid, as a share of the cell. */
    jitter: 0.28,
    /** Height of an inner vertex above the soil; the edge vertices lie at `edgeHeight`. */
    height: { min: 0.12, max: 0.25 },
    edgeHeight: 0.03,
    /** The mound stops this far in from the soil's edge (a thin band of soil shows at the kerb). */
    rim: 0.04,
    greens: ["#2f6f2f", "#3a7d34", "#468c3c", "#285c2c"],
    /** A vertex's brightness is its green times a random factor in this range. */
    shade: { min: 0.85, max: 1.12 },
    tint: { share: 0.2, mix: 0.25 },
    /** The tint colours are darkened by this much (bright petals would shine on the mound). */
    tintShade: 0.7,
    /** Added to the bed's seed for the mound's own random numbers. */
    seedOffset: 9000,
    /** A clump's foot stands this far below the mound's surface at its place (in the foliage). */
    plantSink: 0.03,
  },
  /**
   * Every bed's `density` is multiplied by this (stage 15E'): the fire-pit corner and the tool corner
   * (Poly Haven models) took 10 000 triangles of the garden's own budget of 45 000, which the beds'
   * petals and leaves (80 percent of it) gave up by planting this much more loosely.
   */
  densityScale: 0.65,
  /** A thinned tier (`foliageScale` below 1) plants this share of its clumps: a phone's budget (stage 18). */
  thinnedShare: 0.8,
  /** Clump seeds are the bed's seed times this plus the clump's index. */
  seedStride: 1000,
  /**
   * The beds are built in steps (the district build yields between them): the ground of the beds
   * (kerb, soil, mound) in this many, then the clumps in this many.
   */
  groundChunks: 3,
  buildChunks: 16,
} as const;

const only = (species: FlowerSpeciesId) => [{ species, share: 1 }] as const;

export const GARDEN_FLOWER_BEDS: readonly FlowerBed[] = [
  // Tulips: three beds south of the east-west path and in the south east.
  {
    id: "tulips-west-1",
    mix: only("tulip"),
    center: { x: -83, z: 4.4 },
    width: 11,
    depth: 3,
    density: 1.3,
    palette: ["#d7263d", "#f4c542", "#d7263d"],
    jitter: 0.35,
    seed: 101,
  },
  {
    id: "tulips-west-2",
    mix: only("tulip"),
    center: { x: -83, z: 8.8 },
    width: 11,
    depth: 3,
    density: 1.3,
    palette: ["#d7263d", "#f4c542", "#f5efe4"],
    jitter: 0.35,
    seed: 102,
  },
  {
    id: "tulips-south-east",
    mix: only("tulip"),
    center: { x: -52, z: 16 },
    width: 14,
    depth: 2.6,
    density: 1.3,
    palette: ["#f08a3c", "#f4c542", "#d7263d"],
    jitter: 0.35,
    seed: 103,
  },
  // Rosemary (was lavender): two long rows in the north east, with a lane between.
  {
    id: "rosemary-1",
    mix: only("rosemary"),
    center: { x: -53.75, z: -22.2 },
    width: 19.5,
    depth: 1.4,
    density: 1,
    moundTint: { share: 0.7, mix: 0.45 },
    scale: { min: 1.25, max: 1.6 },
    jitter: 0.15,
    seed: 111,
  },
  {
    id: "rosemary-2",
    mix: only("rosemary"),
    center: { x: -53.75, z: -19 },
    width: 19.5,
    depth: 1.4,
    density: 1,
    moundTint: { share: 0.7, mix: 0.45 },
    scale: { min: 1.25, max: 1.6 },
    jitter: 0.15,
    seed: 112,
  },
  // Daisies.
  {
    id: "daisies-south-west",
    mix: only("daisy"),
    center: { x: -73, z: 7.75 },
    width: 4,
    depth: 4.5,
    density: 1.3,
    moundTint: { colors: ["#e0a832", "#d9602a"], share: 0.25 },
    jitter: 0.4,
    seed: 121,
  },
  {
    id: "daisies-south-east",
    mix: only("daisy"),
    center: { x: -47.5, z: 9.5 },
    width: 7,
    depth: 6,
    density: 1.3,
    moundTint: { colors: ["#e0a832", "#d9602a"], share: 0.25 },
    jitter: 0.4,
    seed: 122,
  },
  {
    id: "daisies-north-east",
    mix: only("daisy"),
    center: { x: -45.4, z: -4.75 },
    width: 4.4,
    depth: 2.3,
    density: 1.3,
    moundTint: { colors: ["#e0a832", "#d9602a"], share: 0.25 },
    jitter: 0.4,
    seed: 123,
  },
  // Poppies, and a meadow of poppies and daisies in the south west.
  {
    id: "poppies-west",
    mix: only("poppy"),
    center: { x: -84, z: -6.5 },
    width: 7,
    depth: 4.5,
    density: 1.3,
    jitter: 0.4,
    seed: 131,
  },
  {
    id: "poppies-north-east",
    mix: only("poppy"),
    center: { x: -57, z: -5.2 },
    width: 5,
    depth: 2.4,
    density: 1.3,
    jitter: 0.4,
    seed: 132,
  },
  {
    id: "meadow-south-west",
    mix: [
      { species: "poppy", share: 1 },
      { species: "daisy", share: 1 },
    ],
    center: { x: -75.5, z: 15.2 },
    width: 6,
    depth: 5.4,
    density: 1.25,
    moundTint: { colors: ["#c23a2e", "#e0a832"], share: 0.25 },
    jitter: 0.45,
    seed: 133,
  },
  // Hydrangeas: shrubs, far apart.
  {
    id: "hydrangeas-west",
    mix: only("hydrangea"),
    center: { x: -71.3, z: -10.5 },
    width: 2.2,
    depth: 5,
    density: 0.55,
    palette: ["#6f8fd6", "#f2f0ea", "#6f8fd6"],
    moundTint: { share: 0.15 },
    scale: { min: 0.9, max: 1.15 },
    jitter: 0.3,
    seed: 141,
  },
  {
    id: "hydrangeas-south-east-1",
    mix: only("hydrangea"),
    center: { x: -57, z: 5.2 },
    width: 9,
    depth: 2.6,
    density: 0.55,
    palette: ["#2f5fb0", "#f2f0ea"],
    moundTint: { share: 0.15 },
    scale: { min: 0.9, max: 1.15 },
    jitter: 0.3,
    seed: 142,
  },
  {
    id: "hydrangeas-south-east-2",
    mix: only("hydrangea"),
    center: { x: -57, z: 11.2 },
    width: 9,
    depth: 2.6,
    density: 0.55,
    palette: ["#6f8fd6", "#2f5fb0"],
    moundTint: { share: 0.15 },
    scale: { min: 0.9, max: 1.15 },
    jitter: 0.3,
    seed: 143,
  },
  {
    id: "hydrangeas-north-east",
    mix: only("hydrangea"),
    center: { x: -49.25, z: -12.35 },
    width: 8.5,
    depth: 1.7,
    density: 0.55,
    palette: ["#f2f0ea", "#d7263d"],
    moundTint: { share: 0.15 },
    scale: { min: 0.9, max: 1.15 },
    jitter: 0.3,
    seed: 144,
  },
  // Irises along the water.
  {
    id: "irises-pond",
    mix: only("iris"),
    center: { x: -80, z: -21.9 },
    width: 12,
    depth: 2,
    density: 1.25,
    jitter: 0.35,
    seed: 151,
  },
  {
    id: "irises-stream",
    mix: only("iris"),
    center: { x: -62.7, z: -12.2 },
    width: 4.6,
    depth: 1.6,
    density: 1.25,
    palette: ["#e8d44d", "#2f5fb0"],
    jitter: 0.35,
    seed: 152,
  },
  // Sunflowers: a row along the west fence, their heads turned south, to the camera.
  {
    id: "sunflowers-west",
    mix: only("sunflower"),
    center: { x: -89.4, z: -13 },
    width: 1.6,
    depth: 17,
    density: 1.1,
    yawDeg: 0,
    scale: { min: 0.95, max: 1.2 },
    jitter: 0.3,
    seed: 161,
  },
];
