/**
 * Real-looking flowers (stage 11 revision, docs/adr/0017): every flower of the square and the rooms
 * is a rose built petal by petal, with serrated compound leaves on thin stems, instead of the
 * 20-triangle balls they were. Plain data; sizes are metres or shares of a bloom's radius, angles
 * degrees, colours sRGB hex. `src/three/builders/flowers` turns it into geometry.
 */

export type RoseDetail = "square" | "room";
/** A bloom may also be drawn coarser still: "far" (a window box on a house, seen from the square). */
export type BloomDetail = RoseDetail | "far";

/** One ring of petals round the bloom's heart, innermost first. */
export interface PetalRing {
  count: number;
  /** Tilt of the petal from upright at its base, and how much more it bends out at its tip. */
  openDeg: number;
  curlDeg: number;
  /** Length and width of a petal, shares of the bloom's radius. */
  length: number;
  width: number;
  /** How deeply the petal is cupped across (share of its half width). */
  cup: number;
  /** Distance of the petal's foot from the axis, share of the radius. */
  foot: number;
  /** Brightness at the foot of the petal and at its tip (multiplied with the bloom's colour). */
  shade: readonly [number, number];
}

export const ROSE = {
  /**
   * The petal rings of an open bloom, Fibonacci-turned (each petal a golden angle on from the last),
   * so neighbouring petals overlap like a real rose's. A bud uses the inner rings only, closed.
   */
  rings: [
    {
      count: 3,
      openDeg: 6,
      curlDeg: 4,
      length: 0.62,
      width: 0.5,
      cup: 0.95,
      foot: 0.04,
      shade: [0.42, 0.7],
    },
    {
      count: 5,
      openDeg: 24,
      curlDeg: 14,
      length: 0.85,
      width: 0.62,
      cup: 0.7,
      foot: 0.1,
      shade: [0.5, 0.88],
    },
    {
      count: 6,
      openDeg: 52,
      curlDeg: 38,
      length: 1,
      width: 0.72,
      cup: 0.42,
      foot: 0.16,
      shade: [0.58, 1],
    },
  ] satisfies readonly PetalRing[],
  /** A bud: the two inner rings, closed this much more (degrees taken off their tilt). */
  bud: { rings: 2, closeDeg: 10, scale: 0.75 },
  /**
   * Mesh detail: petals per ring kept (a share, at least one less ring on the square), and the
   * grid of each petal (columns across, rows along). The square is seen from twenty metres off.
   */
  detail: {
    far: { ringCounts: [1, 2, 4], across: 1, along: 2, leafAcross: 1, leafAlong: 2 },
    square: { ringCounts: [1, 3, 5], across: 2, along: 2, leafAcross: 1, leafAlong: 2 },
    room: { ringCounts: [3, 5, 6], across: 3, along: 4, leafAcross: 1, leafAlong: 3 },
  } satisfies Record<
    BloomDetail,
    {
      ringCounts: readonly number[];
      across: number;
      along: number;
      leafAcross: number;
      leafAlong: number;
    }
  >,
  /** Five green sepals under the bloom (room detail only), shares of the radius. */
  sepals: { count: 5, length: 0.55, width: 0.18, droopDeg: 70 },
  /**
   * Petal half width along its length t (0 foot, 1 tip): t^footExponent (narrow at the foot), times
   * 1 - tipNarrowing * t^3 (a broad, rounded tip rather than a point).
   */
  petalShape: { footExponent: 0.55, tipNarrowing: 0.45 },
  /** Petals darken a little towards their edges (share at the edge). */
  edgeDarkening: 0.08,
  /** The golden angle, degrees. */
  goldenAngleDeg: 137.508,
} as const;

/** A compound rose leaf: leaflets in pairs along a short stalk, one at its tip. */
export const ROSE_LEAF = {
  /** Leaflet size (metres) before the bush's scale; the pair below the tip is a little smaller. */
  length: 0.15,
  width: 0.095,
  pairs: 1,
  pairScale: 0.82,
  /** Spacing of the pairs along the stalk, and the angle they spread at. */
  step: 0.05,
  spreadDeg: 55,
  /** Fold along the midrib (share of the half width) and droop at the tip (metres per metre). */
  fold: 0.35,
  droop: 0.25,
  /** The leaf's colour is `dark` mixed this far towards `light`. */
  colors: { dark: "#2f5f27", light: "#5c9443", mix: 0.35 },
  /** Brightness at the foot and the midrib, rising by `gain` towards the tip and the edges. */
  shade: { foot: 0.75, gain: 0.25 },
} as const;

/** A rose bush: stems from the ground, each ending in a bloom or a bud, with leaves along it. */
export const ROSE_BUSH_SHAPE = {
  /** Stems, their height range (metres) and how far they lean out. */
  stems: { square: 4, room: 4 },
  height: { min: 0.5, max: 0.68 },
  leanDeg: { min: 8, max: 28 },
  stemRadius: 0.008,
  stemSegments: 4,
  stemColor: "#3d6b2e",
  /**
   * Leaves per stem, from this share of its height up: turned this far (radians) to alternating
   * sides of the stem and tilted up this far (radians).
   */
  leaves: {
    perStem: { square: 4, room: 4 },
    from: 0.2,
    to: 0.85,
    turn: { min: 0.6, max: 1.4 },
    pitch: { min: 0.2, max: 0.6 },
  },
  /** Bloom radius range (metres) and the share of stems that end in a bud. */
  bloomRadius: { min: 0.07, max: 0.095 },
  budShare: 0.25,
  /** A low ring of extra leaves round the foot, so the bush reads full from afar. */
  baseLeaves: {
    square: 12,
    room: 8,
    radius: 0.16,
    height: 0.12,
    /** Each a little larger than a stem's leaf, turned up to this far off even (radians), tilted (radians). */
    scale: 1.1,
    turnJitter: 0.2,
    pitch: { min: -0.1, max: 0.3 },
  },
  /**
   * The body of the bush: leaves scattered through an upright ellipsoid round the stems (its
   * radius, and from/to as shares of the tallest stem), turned every way, so the bush reads as a
   * full mound of leaves with the blooms on top rather than bare stems.
   */
  canopy: {
    square: 30,
    room: 20,
    radius: 0.24,
    from: 0.12,
    to: 0.8,
    pitch: { min: -0.5, max: 0.7 },
  },
} as const;

/**
 * Rose colours. The red is deep and cool (a warm sunset light turns an orange-red brown); the
 * others are strong, non-pastel garden roses (no pink, owner palette rule).
 */
export const ROSE_COLORS = {
  red: "#b3122e",
  crimson: "#8e0f2a",
  scarlet: "#d43a24",
  cream: "#f3e6c4",
  white: "#f6f1e7",
  yellow: "#f4c542",
  orange: "#e8741f",
} as const;

/** The little five-petalled flowers in the grass (and other small flowers): flat open stars. */
export const SMALL_FLOWER = {
  count: 5,
  /** Petal length and width, shares of the flower's radius; the heart's radius. */
  length: 1,
  width: 0.55,
  heart: 0.28,
  /** Petals rise this many degrees from flat; cup across. */
  liftDeg: 18,
  cup: 0.25,
  heartColor: "#f2c230",
  /** Petal width along its length: sin(pi * min(tip, foot + t)). */
  shape: { foot: 0.15, tip: 0.95 },
  /** Brightness at the petal's foot, rising by `gain` to its tip. */
  shade: { foot: 0.8, gain: 0.2 },
} as const;

/**
 * The garden's flower species (stage 12B, docs/adr/0019): each one a small clump of a few stems and
 * blooms, built from flat low-poly pieces (a petal is one or two triangles) so a clump costs
 * 40 to 120 triangles and still reads from twenty metres off. The roses are the roses above.
 * Metres, degrees, sRGB hex; every clump stands on y = 0 and is built from a seed.
 */
export const FLOWER_SPECIES_IDS = [
  "tulip",
  "rosemary",
  "daisy",
  "poppy",
  "hydrangea",
  "iris",
  "sunflower",
] as const;
export type FlowerSpeciesId = (typeof FLOWER_SPECIES_IDS)[number];

/** A range of numbers (min inclusive). */
export interface Range {
  min: number;
  max: number;
}

/** A stem: a thin prism, leaning out of the vertical by a random angle from `leanDeg`. */
export interface StemSpec {
  radius: number;
  sides: number;
  leanDeg: Range;
}

/**
 * Leaf blades round the foot of a clump: `count` blades, each bent over at its upper half. Tilt
 * plus bend stays under 90 degrees, so no blade tip reaches below the ground.
 */
export interface BladeSpec {
  count: number;
  length: Range;
  width: number;
  bendDeg: number;
  /** How far the blade leans out of the vertical at its foot. */
  tiltDeg: Range;
  color: string;
}

/** A ring of flat petals (see `petalFan`): triangles or kites round an axis. */
export interface PetalFanSpec {
  count: number;
  /** From this share of the radius out (the heart's edge). */
  inner: number;
  /** The petal's width as a share of the angle one petal has. */
  width: number;
  /** Petals rise this many degrees from flat. */
  liftDeg: number;
  /** 0: a triangle; otherwise a kite, widest at this share of the way out. */
  kiteAt: number;
}

/** Brightness at the foot and at the top of a part (multiplied with its colour). */
export type ShadeRange = readonly [foot: number, tip: number];

/** What every species shares. */
export const FLOWER_STYLE = {
  stemColor: "#4f8a3a",
  /** A stem is darker at the foot. */
  stemShade: [0.7, 1] as ShadeRange,
  /** The leaf blades are darker at the foot. */
  bladeShade: [0.65, 1] as ShadeRange,
  /** A clump's flowers stand within this share of its reach, spread evenly over its disc (random angles). */
  reachSpread: 0.9,
} as const;

export const FLOWER_SPECIES = {
  tulip: {
    palette: ["#d7263d", "#f4c542", "#f6f1e7", "#c0392b", "#f08a3c"],
    maxTriangles: 100,
    flowers: { min: 3, max: 4 },
    reach: 0.2,
    height: { min: 0.34, max: 0.5 },
    stem: { radius: 0.014, sides: 3, leanDeg: { min: 0, max: 12 } },
    /** A closed cup of six petals: widest at `waist` of its height, narrowing to `tip` at the top. */
    cup: {
      petals: 6,
      radius: 0.1,
      height: 0.19,
      waist: 0.45,
      tip: 0.5,
      shade: [0.72, 1] as ShadeRange,
    },
    blades: {
      count: 2,
      length: { min: 0.28, max: 0.38 },
      width: 0.11,
      bendDeg: 40,
      tiltDeg: { min: 8, max: 24 },
      color: "#4d8a3a",
    },
  },
  /** Rosemary (was lavender): grey-green foliage with small white and pale-blue flower spikes. */
  rosemary: {
    palette: ["#e8eef2", "#a9bfd2", "#f6f1e7"],
    maxTriangles: 130,
    spikes: { min: 3, max: 4 },
    reach: 0.2,
    height: { min: 0.42, max: 0.56 },
    stem: { radius: 0.008, sides: 3, leanDeg: { min: 5, max: 22 } },
    /** The flower spike at the top of a stem: a tapered prism. */
    head: { length: 0.26, radius: 0.075, tip: 0.35, sides: 4, shade: [0.75, 1] as ShadeRange },
    blades: {
      count: 3,
      length: { min: 0.2, max: 0.28 },
      width: 0.045,
      bendDeg: 50,
      tiltDeg: { min: 20, max: 45 },
      color: "#6b8c78",
    },
  },
  daisy: {
    palette: ["#fbfbf4", "#fff6d8"],
    heart: "#f2c230",
    maxTriangles: 110,
    flowers: { min: 3, max: 3 },
    reach: 0.2,
    height: { min: 0.22, max: 0.34 },
    stem: { radius: 0.008, sides: 3, leanDeg: { min: 0, max: 18 } },
    head: {
      radius: 0.14,
      petals: { count: 8, inner: 0.25, width: 0.8, liftDeg: 10, kiteAt: 0 } satisfies PetalFanSpec,
      heartRadius: 0.052,
      heartSides: 5,
      heartLift: 0.006,
      shade: [0.8, 1] as ShadeRange,
    },
    blades: {
      count: 2,
      length: { min: 0.12, max: 0.18 },
      width: 0.06,
      bendDeg: 30,
      tiltDeg: { min: 30, max: 55 },
      color: "#5d9a45",
    },
  },
  poppy: {
    palette: ["#e3342f", "#d62828", "#f0553d"],
    heart: "#2b1d1d",
    maxTriangles: 120,
    flowers: { min: 3, max: 3 },
    reach: 0.22,
    height: { min: 0.4, max: 0.6 },
    stem: { radius: 0.008, sides: 3, leanDeg: { min: 8, max: 24 } },
    /** Four broad petals, cupped (they rise steeply from the heart). */
    head: {
      radius: 0.12,
      petals: {
        count: 4,
        inner: 0.1,
        width: 0.95,
        liftDeg: 38,
        kiteAt: 0.6,
      } satisfies PetalFanSpec,
      heartRadius: 0.04,
      heartSides: 5,
      heartLift: 0.01,
      shade: [0.75, 1] as ShadeRange,
    },
    blades: {
      count: 2,
      length: { min: 0.2, max: 0.28 },
      width: 0.08,
      bendDeg: 35,
      tiltDeg: { min: 20, max: 50 },
      color: "#6b9a52",
    },
  },
  hydrangea: {
    palette: ["#6f8fd6", "#2f5fb0", "#f2f0ea", "#d7263d"],
    maxTriangles: 110,
    /** The leafy mound (a squashed low icosahedron) the ball-shaped flower heads sit on. */
    shrub: { radius: 0.5, height: 0.42, color: "#3f7a3a", shade: [0.8, 1] as ShadeRange },
    balls: {
      count: { min: 3, max: 4 },
      radius: { min: 0.25, max: 0.31 },
      /** They sit on a ring this far from the middle, this high (share of the shrub's height). */
      ring: 0.2,
      lift: 0.8,
      shade: [0.8, 1] as ShadeRange,
    },
  },
  iris: {
    palette: ["#2f5fb0", "#3b6fc4", "#e8d44d"],
    maxTriangles: 80,
    flowers: { min: 2, max: 3 },
    reach: 0.18,
    height: { min: 0.5, max: 0.75 },
    stem: { radius: 0.01, sides: 3, leanDeg: { min: 0, max: 10 } },
    /** Three drooping falls and three upright standards. */
    bloom: {
      fallLength: 0.17,
      fallWidthDeg: 52,
      fallDroopDeg: 55,
      standardLength: 0.15,
      standardWidthDeg: 40,
      standardRadius: 0.035,
      shade: [0.75, 1] as ShadeRange,
    },
    blades: {
      count: 3,
      length: { min: 0.45, max: 0.65 },
      width: 0.07,
      bendDeg: 25,
      tiltDeg: { min: 4, max: 18 },
      color: "#4f8a3a",
    },
  },
  sunflower: {
    palette: ["#f2c230", "#f6b81f"],
    heart: "#6b4524",
    maxTriangles: 90,
    height: { min: 1.4, max: 1.9 },
    stem: { radius: 0.04, sides: 4, leanDeg: { min: 0, max: 5 } },
    /** The head faces forward (+z), tilted this far up; its dark heart stands a little in front. */
    head: {
      radius: 0.34,
      tiltDeg: 25,
      petals: {
        count: 14,
        inner: 0.45,
        width: 0.85,
        liftDeg: 12,
        kiteAt: 0.55,
      } satisfies PetalFanSpec,
      heartRadius: 0.19,
      heartSides: 8,
      heartAhead: 0.03,
      shade: [0.85, 1] as ShadeRange,
    },
    /** Two broad leaves on the stem, at this share of its height. */
    blades: {
      count: 2,
      length: { min: 0.36, max: 0.44 },
      width: 0.2,
      bendDeg: 35,
      tiltDeg: { min: 50, max: 70 },
      color: "#4e8a38",
    },
    leafHeight: 0.45,
  },
} as const;
