import { LAND_RADIUS } from "./scenery";
import { PLAZA } from "./world";
import { ROSE_COLORS } from "./flowers";

/**
 * Vegetation and landscape of the far land (plain data for `src/three/builders/terrain.ts`,
 * `scatter.ts` and the builders that use them). Metres, degrees, sRGB hex colours. The near props
 * of the square (trees, bushes, planters, crates) are authored in `props.ts`; here is everything
 * that is generated from a seed: the hills, the forests, the grass and the wild flowers.
 */

/** Rolling hills over the far land: flat near the plaza and the coast, taller further away. */
export const LAND_HILLS = {
  seed: 31,
  /** The land is flat (y = 0) inside this radius, so the plaza, quay and pick plane are untouched. */
  startRadius: LAND_RADIUS + 6,
  /** Radius where the hills reach their far amplitude. */
  fullRadius: 260,
  /** Size of the biggest hill (metres between two crests) and the noise octaves over it. */
  wavelength: 150,
  octaves: 4,
  persistence: 0.5,
  /** Height range: at `startRadius` (near) and at `fullRadius` (far). */
  amplitude: { near: 9, far: 42 },
  /** The hills rise over this many metres of distance beyond `startRadius`. */
  onsetM: 50,
  /** Noise values below `low` are flat lowland; the range low..high is stretched to full height. */
  shape: { low: 0.3, high: 0.78 },
  /** Hills fade to flat over this many metres towards the coast (the quay and the beach stay level). */
  coastFadeM: 60,
  /**
   * The districts and paths stand on flat land (docs/adr/0019): the hills rise again over this many
   * metres from the edge of their reserved boxes.
   */
  districtFlattenM: 24,
  /** ...after staying flat for this far beyond them (more than the far land's mesh cells there). */
  districtFlatMarginM: 14,
  /** The mesh grid: cell size at the plaza, growth per step outwards (cells get coarser far away). */
  grid: { nearStep: 5, growth: 1.07 },
} as const;

/** Colours of the land: meadow in two tones, darker forest patches, bare earth paths. */
export const LAND_COLORS = {
  meadow: "#97b84c",
  meadowLight: "#b9c45c",
  forest: "#4a7a38",
  earth: "#c29a5c",
  /** Hills look lighter on top and darker in the folds: share of the colour change. */
  heightShade: 0.16,
  /** Patch noise: size in metres, where forest starts (0..1 noise) and how soft the edge is. */
  patch: { scale: 70, forestFrom: 0.56, soft: 0.1, seed: 47 },
  /** Meadow tone noise (light patches). */
  tone: { scale: 40, seed: 53 },
  /** Earth paths: a ridge of noise (the line where it crosses 0.5), width in noise units, scale in metres. */
  path: { scale: 110, width: 0.035, seed: 61, strength: 0.85 },
  /** Patch colours fade in between these radii (the near land keeps its soft gradient). */
  patchFade: { from: PLAZA.radius + 10, to: PLAZA.radius + 32 },
} as const;

/**
 * The land south of the plaza is behind the camera: forests and ground cover start at this angle
 * and end at the other (degrees, counted like the hills' polar angle).
 */
export const FLORA_ARC = { fromDeg: 120, toDeg: 350 } as const;

/** Far forests: clumps of cheap trees on the hills. */
export const FOREST = {
  seed: 71,
  /** Clumps and trees per clump at foliageScale 1 (the low tier builds a share of them). */
  clumps: 36,
  treesPerClump: { min: 9, max: 16 },
  clumpRadius: { min: 14, max: 30 },
  /** Clump centres: distance from the plaza centre. */
  distance: { min: PLAZA.radius + 24, max: 230 },
  /** No tree stands closer than this to the plaza centre (the near trees and the walk area are there). */
  minTreeRadius: PLAZA.radius + 18,
  /** Clumps keep this far from the coast (the quay) and from the plaza's walk area. */
  coastMarginM: 14,
  /** No forest tree stands closer than this to a district or a path (docs/adr/0019). */
  districtMarginM: 6,
  /** Share of the trees that are pines (the rest are round trees). */
  pineShare: 0.55,
  scale: { min: 1.3, max: 2.6 },
  /** Trees sink this far into the (faceted) ground so none hovers over a facet. */
  sinkM: 0.35,
  /** Keep away from the earth paths: no trees where the path colour is above this. */
  pathAvoid: 0.25,
  tints: ["#ffffff", "#e8f0c8", "#cfe0a8", "#e9e3b0", "#bcd6a0"],
} as const;

/** Prototypes of the cheap far trees (a single crown, hardly any trunk). */
export const FAR_TREE = {
  round: {
    radius: 2.4,
    y: 3.2,
    detail: 0,
    jitter: 0.18,
    trunk: { radius: 0.3, height: 2, segments: 4 },
  },
  pine: {
    segments: 4,
    tiers: [
      { radius: 2.1, height: 3.2, baseY: 0.8 },
      { radius: 1.5, height: 2.8, baseY: 2.6 },
      { radius: 0.9, height: 2.4, baseY: 4.3 },
    ],
  },
} as const;

/** Grass tufts and wild flowers sprinkled over the lawn and the hills. */
export const GROUND_COVER = {
  seed: 83,
  /** Tufts and flowers come in clusters of this many items, spread over this radius (metres). */
  patch: { size: 8, radiusM: 4.5 },
  tufts: {
    /** Seed of the one tuft prototype (its blade lean and heights). */
    seed: 5,
    count: 420,
    /** From the plaza rim (a little clear of the cobbles) out to this radius. */
    radius: { min: PLAZA.radius + 1.4, max: 110 },
    scale: { min: 0.8, max: 1.7 },
    tints: ["#ffffff", "#e7efb4", "#cfe39a", "#f1e9a8", "#b7d48a"],
    blades: { count: 3, radius: 0.1, height: 0.55, segments: 3, spread: 0.18, heightJitter: 0.45 },
  },
  flowers: {
    count: 120,
    radius: { min: PLAZA.radius + 1.6, max: 70 },
    colors: ["#f4ede0", "#f2c14e", "#f6e27a", "#e8741f", "#ff9a52"],
    /** The head is a small open five-petalled flower (`smallFlower`) at the top of the stem. */
    head: { radius: 0.12, y: 0.3 },
    stem: { radius: 0.025, height: 0.3, segments: 3 },
    stemColor: "#4f7d38",
  },
  /** Ground cover keeps away from house footprints, door approach points and the quay edge. */
  houseMarginM: 1.2,
  quayMarginM: 3,
  /** Nor on a district or a path (their builders dress them themselves). */
  districtMarginM: 1,
  /** Placement tries per item before it is dropped. */
  attempts: 12,
} as const;

/** Ivy and window boxes on the houses (merged into the house meshes). */
export const HOUSE_FLORA = {
  ivy: {
    /** Leaf lumps: radius range, how flat against the wall (0..1 of the radius) and the colours. */
    radius: { min: 0.22, max: 0.42 },
    thickness: 0.4,
    colors: ["#2f6a2f", "#3f7d36", "#548f3e", "#2a5a2c"],
    /** How far the ivy stands off the wall surface (metres). */
    lift: 0.02,
    /** Vine columns climbing from the ground: on each side wall and the front corners. */
    columnHeight: { min: 2.2, max: 4.4 },
    lumpsPerColumn: { min: 5, max: 7 },
    /** Share of the column's lumps that sprawl sideways. */
    sprawl: 0.5,
    sprawlWidth: 0.7,
    /** Ivy starts this far above the plinth, and the front columns stop this far under a jetty. */
    footLift: 0.1,
    underJetty: 0.25,
    /** A side column stands this far in front of the middle of its wall. */
    sideAhead: 0.8,
    /** Distance of a front-corner column from the corner. */
    cornerInset: 0.35,
  },
  box: {
    height: 0.2,
    depth: 0.26,
    /** Over the window's width. */
    overhang: 0.18,
    color: "#7a5230",
    /** Foliage strip on top and the blossoms. */
    leaf: { height: 0.2, color: "#3f7d36", colorLight: "#6aa044" },
    /** The blossoms spread over this share of the box width. */
    blossomSpread: 0.75,
    /** Roses along the box (config/flowers.ts), each turned a little out of the wall. */
    blossoms: {
      count: 3,
      radius: 0.06,
      tiltDeg: 35,
      colors: [
        ROSE_COLORS.red,
        ROSE_COLORS.yellow,
        ROSE_COLORS.white,
        ROSE_COLORS.orange,
        ROSE_COLORS.scarlet,
      ],
    },
  },
} as const;

/** The fountain's water jets and rim details. */
export const FOUNTAIN_JETS = {
  color: "#a8e0ee",
  colorLight: "#ffffff",
  /** Central jet: a thin cone above the finial. */
  centre: { radius: 0.11, height: 1.5, segments: 5 },
  /** Falling arcs from the upper bowl into the basin: points in (radius, height) of the radial plane. */
  arcs: {
    /** The tip of an arc is this share of its base radius. */
    tipShare: 0.6,
    count: 6,
    radius: 0.1,
    segments: 5,
    start: { r: 1.15, y: 2.4 },
    peak: { r: 1.5, y: 2.6 },
    end: { r: 1.7, y: 0.66 },
  },
  rim: {
    /** Stone knobs on the basin rim and the coping ring. */
    knobs: { count: 8, radius: 0.2, height: 0.34, segments: 6 },
    stone: "#efe4cc",
  },
  /** Pulse of the jets (height scale amplitude, cycles per second). */
  pulse: { amplitude: 0.07, speed: 2.4 },
} as const;

/** Flag cloth waves (castle flags move; boat and house flags keep a baked wave). */
export const FLAG_WAVE = {
  /** Segments of a waving cloth (along the length, across the height). */
  segments: { width: 5, height: 2 },
  amplitude: 0.22,
  /** Waves along the cloth and how fast they travel (radians per second). */
  waves: 1.15,
  speed: 3.2,
  /** Phase difference between flags of one mesh. */
  phaseStep: 1.3,
} as const;
