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
    room: { ringCounts: [3, 5, 6], across: 4, along: 4, leafAcross: 2, leafAlong: 4 },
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
  stems: { square: 4, room: 5 },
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
    perStem: { square: 4, room: 6 },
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
    room: 14,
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
    room: 36,
    radius: 0.24,
    from: 0.12,
    to: 0.8,
    pitch: { min: -0.5, max: 0.7 },
  },
} as const;

/**
 * Rose colours. The red is deep and cool (a warm sunset light turns an orange-red brown); the
 * others are classic garden roses.
 */
export const ROSE_COLORS = {
  red: "#b3122e",
  crimson: "#8e0f2a",
  pink: "#f27aa0",
  blush: "#f7c4cf",
  white: "#f6f1e7",
  yellow: "#f4c542",
  coral: "#f0715a",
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

/** A ring of petals round a sunflower's head. */
export const SUNFLOWER_PETALS = {
  count: 14,
  /** From the heart's edge (share of the head's radius) out: length, width; lift and cup. */
  inner: 0.45,
  length: 0.85,
  width: 0.26,
  liftDeg: 12,
  cup: 0.2,
} as const;
