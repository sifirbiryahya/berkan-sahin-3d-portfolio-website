import { PALETTE } from "../palette";
import { LUNAPARK_GATE_X } from "./layout";

/**
 * The fun fair's dressing: the tall entrance arch with its bulb sign, the light strings along the
 * paths, the standing lanterns, the benches and the litter bins. World coordinates, metres, degrees
 * (a bench's yaw 0 faces south), sRGB hex colours. On the low quality tier only the `essential`
 * strings are built (half of them). What is a model of its own stands in `places.ts`.
 */

/** The colours of the bulbs, in the order they are strung: warm white and amber filament bulbs (stage 15E'). */
export const BULB_COLORS = [PALETTE.warmWhite, PALETTE.amberBulb, "#ffd479", "#ffe2a8"] as const;

/**
 * A 5 x 7 dot font, only the letters the signs need (L U N A P R K B İ I E T G Y M D O H Z C Ç Ş S V). Each glyph is seven
 * rows of five cells, `X` a bulb and `.` a gap; the rows run from the top down. A glyph with more
 * rows (İ: its dot) stands that much higher than the others, on the same line.
 */
export const DOT_FONT: Readonly<Record<string, readonly string[]>> = {
  L: ["X....", "X....", "X....", "X....", "X....", "X....", "XXXXX"],
  U: ["X...X", "X...X", "X...X", "X...X", "X...X", "X...X", ".XXX."],
  N: ["X...X", "XX..X", "XX..X", "X.X.X", "X..XX", "X..XX", "X...X"],
  A: [".XXX.", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  P: ["XXXX.", "X...X", "X...X", "XXXX.", "X....", "X....", "X...."],
  R: ["XXXX.", "X...X", "X...X", "XXXX.", "X.X..", "X..X.", "X...X"],
  K: ["X...X", "X..X.", "X.X..", "XX...", "X.X..", "X..X.", "X...X"],
  B: ["XXXX.", "X...X", "X...X", "XXXX.", "X...X", "X...X", "XXXX."],
  // A capital as tall as the others, the dot over it: with the dot inside its height it read as "i".
  İ: ["..X..", ".....", "XXXXX", "..X..", "..X..", "..X..", "..X..", "..X..", "XXXXX"],
  I: [".XXX.", "..X..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
  H: ["X...X", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  Z: ["XXXXX", "....X", "...X.", "..X..", ".X...", "X....", "XXXXX"],
  E: ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "XXXXX"],
  T: ["XXXXX", "..X..", "..X..", "..X..", "..X..", "..X..", "..X.."],
  G: [".XXX.", "X...X", "X....", "X.XXX", "X...X", "X...X", ".XXX."],
  Y: ["X...X", "X...X", ".X.X.", "..X..", "..X..", "..X..", "..X.."],
  M: ["X...X", "XX.XX", "X.X.X", "X.X.X", "X...X", "X...X", "X...X"],
  D: ["XXXX.", "X...X", "X...X", "X...X", "X...X", "X...X", "XXXX."],
  O: [".XXX.", "X...X", "X...X", "X...X", "X...X", "X...X", ".XXX."],
  S: [".XXXX", "X....", "X....", ".XXX.", "....X", "....X", "XXXX."],
  V: ["X...X", "X...X", "X...X", "X...X", "X...X", ".X.X.", "..X.."],
  C: [".XXX.", "X...X", "X....", "X....", "X....", "X...X", ".XXX."],
  // The letter takes five rows and the cedilla hooks down through the last two, to be seen.
  Ç: [".XXX.", "X...X", "X....", "X...X", ".XXX.", "..X..", ".XX.."],
  Ş: [".XXXX", "X....", ".XXX.", "....X", "XXXX.", "..X..", ".XX.."],
};

/** Columns and rows of a glyph, and the blank columns between two letters. */
export const DOT_GLYPH = { columns: 5, rows: 7, gapColumns: 1 } as const;

/**
 * The low tier writes solid bars, this many cells wide and high for one cell of a glyph: a phone
 * draws them about a pixel thick, and thinner strokes broke up into noise (stage 20B).
 */
export const LOW_SIGN_WEIGHT = 1.35;

/** A sign written with bulbs: the text, the spacing of the dots and the bulbs' size. */
export interface BulbSign {
  text: string;
  dotSpacingM: number;
  dotRadiusM: number;
  /** The colour the dots are written in (the board behind them is dark). */
  color: string;
}

/**
 * The entrance arch on the north gate: two tall lattice masts just inside the fence and a dark board
 * between them, high enough to be seen over the carousel from the arrival. "LUNAPARK" is written in
 * bulbs on its south face (the side the camera sees from inside) and, above the low tier, on its
 * north face too, for whoever comes along the promenade.
 */
export const LUNAPARK_ARCH = {
  x: LUNAPARK_GATE_X,
  z: 52,
  /** Each mast stands this far to the side of the gate's middle (outside the gate's gap). */
  postOffsetX: 7.4,
  postHeightM: 16.6,
  /** A mast: four thin legs `mastM` apart, joined by rungs and slanted braces every `bayM`. */
  mast: { mastM: 0.8, legM: 0.14, braceM: 0.08, bayM: 1.66 },
  /** The stone foot and the brass cap of each mast. */
  foot: { sizeM: 1.4, heightM: 0.6 },
  cap: { sizeM: 1.1, heightM: 0.3 },
  /** The sign's bulbs stand this far in front of the board. */
  bulbLiftM: 0.1,
  /** The board: its width, height, thickness and the height of its bottom edge. */
  board: { width: 14, height: 3.2, thickness: 0.4, bottomY: 12.6 },
  sign: {
    text: "LUNAPARK",
    dotSpacingM: 0.285,
    dotRadiusM: 0.12,
    color: "#ffd479",
  } satisfies BulbSign,
  /** The bulbs that frame the board: spacing along its edge. */
  frame: { spacingM: 0.7, radiusM: 0.1, insetM: 0.2 },
  /** The bulbs down each mast, on the side the camera sees. */
  mastBulbs: { spacingM: 0.83, radiusM: 0.09, liftM: 0.12 },
  colors: {
    post: PALETTE.oxblood,
    brace: PALETTE.bone,
    foot: "#8a8378",
    board: PALETTE.charcoal,
    cap: PALETTE.brass,
  },
  /** Each mast is solid for walkers within this radius. */
  solidM: 0.8,
} as const;

/** A string of bulbs hung between two posts. */
export interface LightPost {
  id: string;
  x: number;
  z: number;
}

export interface LightString {
  id: string;
  from: string;
  to: string;
  /** Built on every quality tier; the others only above the low one. */
  essential: boolean;
}

/**
 * The posts the strings hang from: along both sides of the main path north and south of the
 * carousel, round the bumper cars and south of the ship in the west, and in front of the fun
 * house and the tent in the east (their caps throw a shadow about 5 m north and 3 m east: `e1m`
 * stands where it falls between the two, not on the tent's white cloth).
 */
export const LIGHT_POSTS: readonly LightPost[] = [
  { id: "n1w", x: -43.4, z: 56 },
  { id: "n1e", x: -36.6, z: 56 },
  { id: "n2w", x: -43.4, z: 62 },
  { id: "n2e", x: -36.6, z: 62 },
  { id: "n3w", x: -43.4, z: 68 },
  { id: "n3e", x: -36.6, z: 68 },
  { id: "s1w", x: -43.4, z: 98.6 },
  { id: "s1e", x: -36.6, z: 98.6 },
  { id: "s2w", x: -43.4, z: 105.4 },
  { id: "s2e", x: -36.6, z: 105.4 },
  { id: "s3w", x: -43.4, z: 113.6 },
  { id: "s3e", x: -36.6, z: 113.6 },
  { id: "w1e", x: -50.4, z: 69.6 },
  { id: "w1w", x: -68.5, z: 69.6 },
  { id: "w2e", x: -51.4, z: 90.4 },
  { id: "w2w", x: -68.5, z: 90.4 },
  { id: "w3e", x: -49.6, z: 110.6 },
  { id: "w3w", x: -68.5, z: 110.6 },
  { id: "e1w", x: -30.6, z: 112.4 },
  { id: "e1m", x: -21.9, z: 113.4 },
  { id: "e1e", x: -10.2, z: 112.4 },
];

export const LIGHT_STRINGS: readonly LightString[] = [
  // Across the path.
  { id: "x-n1", from: "n1w", to: "n1e", essential: true },
  { id: "x-n2", from: "n2w", to: "n2e", essential: false },
  { id: "x-n3", from: "n3w", to: "n3e", essential: true },
  { id: "x-s1", from: "s1w", to: "s1e", essential: true },
  { id: "x-s2", from: "s2w", to: "s2e", essential: false },
  // Along its two sides.
  { id: "w-n12", from: "n1w", to: "n2w", essential: false },
  { id: "w-n23", from: "n2w", to: "n3w", essential: true },
  { id: "e-n12", from: "n1e", to: "n2e", essential: true },
  { id: "e-n23", from: "n2e", to: "n3e", essential: false },
  { id: "w-s12", from: "s1w", to: "s2w", essential: true },
  { id: "e-s12", from: "s1e", to: "s2e", essential: true },
  { id: "w-s23", from: "s2w", to: "s3w", essential: false },
  { id: "e-s23", from: "s2e", to: "s3e", essential: false },
  // The west side: round the bumper cars, and south of the ship.
  { id: "west-n", from: "w1w", to: "w1e", essential: true },
  { id: "west-s", from: "w2w", to: "w2e", essential: true },
  { id: "west-in", from: "w1e", to: "n3w", essential: false },
  { id: "west-e", from: "w1e", to: "w2e", essential: false },
  { id: "west-w", from: "w1w", to: "w2w", essential: false },
  { id: "ship-s", from: "w3w", to: "w3e", essential: false },
  { id: "ship-in", from: "w3e", to: "s3w", essential: false },
  // In front of the fun house and the tent.
  { id: "east-w", from: "e1w", to: "e1m", essential: true },
  { id: "east-e", from: "e1m", to: "e1e", essential: false },
];

export const LIGHT_STRING = {
  /** The strings hang from this height on the posts and sag by `sagM` in the middle. */
  attachY: 4.5,
  sagM: 0.75,
  bulbSpacingM: 0.55,
  /** The low tier's wire bends at every so many bulbs only (it strays 2 cm from the curve). */
  lowBulbsPerBend: 3,
  bulbRadiusM: 0.08,
  /** Posts: a slim pole with a cap. */
  postSizeM: 0.16,
  postHeightM: 4.7,
  capM: 0.3,
  postColor: PALETTE.walnut,
  capColor: PALETTE.brass,
  wireColor: PALETTE.gunmetal,
  wireM: 0.025,
  solidM: 0.2,
} as const;

export interface LunaparkBench {
  id: string;
  x: number;
  z: number;
  yawDeg: number;
}

/** A standing lantern: a brass foot, a chrome post, a brass cage and an amber bulb in it (the bulb glows at night). */
export interface LunaparkLantern {
  id: string;
  x: number;
  z: number;
}

/** Beside the ways to the rides: the wheel's deck, the ship's stairs and the garden's opening. */
export const LUNAPARK_LANTERNS: readonly LunaparkLantern[] = [
  { id: "wheel-west", x: -61.6, z: 68.6 },
  { id: "wheel-east", x: -55.4, z: 68.6 },
  { id: "ship-stairs", x: -52.4, z: 105.2 },
  { id: "garden-west", x: -43.6, z: 94.6 },
  { id: "garden-east", x: -36.4, z: 94.6 },
];

export const LANTERN = {
  footM: 0.34,
  footHeightM: 0.12,
  postM: 0.07,
  postHeightM: 1.1,
  cageM: 0.3,
  cageHeightM: 0.4,
  capM: 0.38,
  capHeightM: 0.1,
  /** The rods of the cage: one at each corner, one down each face and a band round the middle. */
  rodM: 0.03,
  /** Small and a shade dimmer than the signs' bulbs: at night a lamp in a cage, not a yellow ball. */
  bulbRadiusM: 0.1,
  bulbColor: "#d9973f",
  colors: {
    foot: PALETTE.brass,
    post: PALETTE.warmChrome,
    cage: PALETTE.brass,
    cap: PALETTE.brass,
  },
  /** Solid for walkers within this radius. */
  solidM: 0.2,
} as const;

export interface LunaparkBench {
  id: string;
  x: number;
  z: number;
  yawDeg: number;
}

/** Four benches beside the main path, facing it. */
export const LUNAPARK_BENCHES: readonly LunaparkBench[] = [
  { id: "n-west", x: -44.9, z: 65, yawDeg: 90 },
  { id: "n-east", x: -35.1, z: 65, yawDeg: -90 },
  { id: "s-west", x: -45.1, z: 100.2, yawDeg: 90 },
  { id: "s-east", x: -34.9, z: 111.6, yawDeg: -90 },
];

/** Litter bins beside the benches and the food. */
export const LUNAPARK_BINS: readonly { id: string; x: number; z: number }[] = [
  { id: "bin-nw", x: -44.9, z: 62.9 },
  { id: "bin-ne", x: -35.1, z: 67.2 },
  { id: "bin-sw", x: -45.4, z: 113.6 },
  { id: "bin-se", x: -34.6, z: 106.5 },
];

/** A bin is a solid obstacle of this radius (the baked bin is 1.02 m across). */
export const LUNAPARK_BIN_SOLID_M = 0.51;

/** The plain post drawn in place of a bin when its model is missing. */
export const LUNAPARK_BIN_STAND_IN = { heightM: 0.8, color: "#5e6a73" } as const;
