import { LUNAPARK_GATE_X } from "./layout";

/**
 * The fun fair's dressing (stage 12F): the entrance arch with its bulb sign, the ticket booth, the
 * light strings along the main path and the benches beside it. World coordinates, metres, degrees
 * (a bench's yaw 0 faces south), sRGB hex colours. On the low quality tier only the `essential`
 * strings are built (half of them).
 */

/** The colours of the bulbs, in the order they are strung (warm white, red, yellow, turquoise). */
export const BULB_COLORS = ["#ffe2a8", "#ff5b4d", "#ffd23f", "#3fd9c8"] as const;

/**
 * A 5 x 7 dot font, only the letters the signs need (L U N A P R K B İ E T). Each glyph is seven
 * rows of five cells, `X` a bulb and `.` a gap; the rows run from the top down.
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
  // A capital I with the dot above it: the dot takes the top row, the letter the rest.
  İ: ["..X..", ".....", ".XXX.", "..X..", "..X..", "..X..", ".XXX."],
  E: ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "XXXXX"],
  T: ["XXXXX", "..X..", "..X..", "..X..", "..X..", "..X..", "..X.."],
};

/** Columns and rows of a glyph, and the blank columns between two letters. */
export const DOT_GLYPH = { columns: 5, rows: 7, gapColumns: 1 } as const;

/** A sign written with bulbs: the text, the spacing of the dots and the bulbs' size. */
export interface BulbSign {
  text: string;
  dotSpacingM: number;
  dotRadiusM: number;
  /** The colour the dots are written in (the board behind them is dark). */
  color: string;
}

/**
 * The entrance arch on the north gate: two posts just inside the fence, a dark board between them
 * and the sign "LUNAPARK" in bulbs on its south face (the side the camera sees from inside).
 */
export const LUNAPARK_ARCH = {
  x: LUNAPARK_GATE_X,
  z: 52,
  /** Each post stands this far to the side of the gate's middle (outside the gate's gap). */
  postOffsetX: 6.6,
  postSizeM: 0.55,
  postHeightM: 9.8,
  /** The gold cap on each post. */
  cap: { sizeM: 0.85, heightM: 0.35 },
  /** The sign's bulbs stand this far in front of the board. */
  bulbLiftM: 0.1,
  /** The board: its width, height, thickness and the height of its bottom edge. */
  board: { width: 14, height: 3, thickness: 0.3, bottomY: 7.2 },
  sign: {
    text: "LUNAPARK",
    dotSpacingM: 0.27,
    dotRadiusM: 0.085,
    color: "#ffd479",
  } satisfies BulbSign,
  /** The bulbs that frame the board: spacing along its edge. */
  frame: { spacingM: 0.9, radiusM: 0.1, insetM: 0.18 },
  colors: { post: "#d94f4f", board: "#2a2433", cap: "#ffd23f" },
  /** Each post is solid for walkers within this radius. */
  solidM: 0.55,
} as const;

/** The ticket booth just inside the gate, on its west side, with "BİLET" in bulbs above its roof. */
export const TICKET_BOOTH = {
  x: -47.4,
  z: 55.4,
  width: 3.6,
  depth: 2.6,
  wallHeightM: 2.5,
  roofOverhangM: 0.35,
  roofM: 0.25,
  /** The window on its east face, above the counter. */
  window: { height: 1, length: 2, thickness: 0.06, offsetY: 0.7, color: "#2a2433" },
  /** The sign's bulbs stand this far in front of its board. */
  bulbLiftM: 0.06,
  /** The counter on its east face (towards the path). */
  counter: { length: 2.2, depth: 0.5, height: 1.1, thickness: 0.1 },
  /** The sign board standing on the roof. */
  board: { width: 3.7, height: 1.05, thickness: 0.16 },
  sign: {
    text: "BİLET",
    dotSpacingM: 0.12,
    dotRadiusM: 0.045,
    color: "#ffd479",
  } satisfies BulbSign,
  colors: {
    wall: "#e9d2a4",
    roof: "#d9483b",
    counter: "#9b6a45",
    board: "#2a2433",
    trim: "#f4f1ea",
  },
  /** Solid for walkers: its footprint and a small margin. */
  solidM: 0.2,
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

/** The posts the strings hang from: along both sides of the main path, north and south of the carousel. */
export const LIGHT_POSTS: readonly LightPost[] = [
  { id: "n1w", x: -43.5, z: 57 },
  { id: "n1e", x: -36.5, z: 57 },
  { id: "n2w", x: -43.5, z: 63 },
  { id: "n2e", x: -36.5, z: 63 },
  { id: "n3w", x: -43.5, z: 69 },
  { id: "n3e", x: -36.5, z: 69 },
  { id: "s1w", x: -43.5, z: 96 },
  { id: "s1e", x: -36.5, z: 96 },
  { id: "s2w", x: -43.5, z: 103 },
  { id: "s2e", x: -36.5, z: 103 },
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
  { id: "w-s12", from: "s1w", to: "s2w", essential: false },
  { id: "e-s12", from: "s1e", to: "s2e", essential: true },
];

export const LIGHT_STRING = {
  /** The strings hang from this height on the posts and sag by `sagM` in the middle. */
  attachY: 4.5,
  sagM: 0.75,
  bulbSpacingM: 0.8,
  bulbRadiusM: 0.11,
  /** Posts: a slim pole with a cap. */
  postSizeM: 0.16,
  postHeightM: 4.7,
  capM: 0.3,
  postColor: "#4a3a30",
  capColor: "#ffd23f",
  wireColor: "#3a3a40",
  wireM: 0.025,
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
  { id: "n-west", x: -44.9, z: 60, yawDeg: 90 },
  { id: "n-east", x: -35.1, z: 66, yawDeg: -90 },
  { id: "s-west", x: -44.9, z: 99.5, yawDeg: 90 },
  { id: "s-east", x: -35.1, z: 99.5, yawDeg: -90 },
];
