import { PALETTE } from "../palette";
import { LUNAPARK_GATE_X } from "./layout";

/**
 * The fun fair's dressing (stage 12F): the entrance arch with its bulb sign, the ticket booth, the
 * light strings along the main path and the benches beside it. World coordinates, metres, degrees
 * (a bench's yaw 0 faces south), sRGB hex colours. On the low quality tier only the `essential`
 * strings are built (half of them).
 */

/** The colours of the bulbs, in the order they are strung: warm white and amber filament bulbs (stage 15E'). */
export const BULB_COLORS = [PALETTE.warmWhite, PALETTE.amberBulb, "#ffd479", "#ffe2a8"] as const;

/**
 * A 5 x 7 dot font, only the letters the signs need (L U N A P R K B İ E T G Y M D O). Each glyph is seven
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
  G: [".XXX.", "X...X", "X....", "X.XXX", "X...X", "X...X", ".XXX."],
  Y: ["X...X", "X...X", ".X.X.", "..X..", "..X..", "..X..", "..X.."],
  M: ["X...X", "XX.XX", "X.X.X", "X.X.X", "X...X", "X...X", "X...X"],
  D: ["XXXX.", "X...X", "X...X", "X...X", "X...X", "X...X", "XXXX."],
  O: [".XXX.", "X...X", "X...X", "X...X", "X...X", "X...X", ".XXX."],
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
    dotSpacingM: 0.29,
    dotRadiusM: 0.115,
    color: "#ffd479",
  } satisfies BulbSign,
  /** The bulbs that frame the board: spacing along its edge. */
  frame: { spacingM: 0.9, radiusM: 0.1, insetM: 0.18 },
  colors: { post: PALETTE.oxblood, board: PALETTE.charcoal, cap: PALETTE.brass },
  /** Each post is solid for walkers within this radius. */
  solidM: 0.55,
} as const;

/**
 * The entrance from the baked Coaster Kit gatehouse (`park-entrance`, stage 15E): two small
 * buildings with the passage between them, scaled 5 times, centred on the gate and just inside the
 * fence. Each building is solid for walkers; the sign board of the arch (LUNAPARK in bulbs) stands in
 * front of the gatehouse at its bridge's height, the flags of the gatehouse over it.
 */
export const LUNAPARK_ARCH_MODEL = {
  z: 53,
  /** The two buildings: their middle is this far to each side of the gate's middle, and they are this wide and deep. */
  buildingOffsetX: 5.2,
  buildingWidthM: 5,
  buildingDepthM: 5.8,
  /** The sign board in front of the gatehouse: its plane and the height of its bottom edge. */
  board: { z: 56.4, bottomY: 6.6 },
} as const;

/**
 * The baked stall's front looks along -z; this turn (degrees) makes the booth look west, towards the
 * path. The single source of the booth's direction: `TICKET_BOOTH.facing` is derived from it.
 */
const TICKET_BOOTH_YAW_DEG = 90;
/** The booth across its front and from front to back (the baked stall's own frame, before its turn). */
const TICKET_BOOTH_WIDTH_M = 2.8;
const TICKET_BOOTH_DEPTH_M = 3.2;
/** A quarter turn (90 or -90 degrees) swaps which side of the booth lies along x. */
const TICKET_BOOTH_TURNED = Math.abs(Math.sin((TICKET_BOOTH_YAW_DEG * Math.PI) / 180)) > 1 / 2;

/**
 * The ticket booth (the Coaster Kit information stall, stage 15E) just inside the gate on the east
 * side of the path, clear of the gatehouse and in sight of the arrival, its counter towards the path
 * (west). The procedural booth (a box with a red roof and "BİLET" in bulbs) is the fallback.
 */
export const TICKET_BOOTH = {
  x: -29.5,
  z: 58.6,
  /** Across the front and front to back, as the baked stall is before its turn. */
  width: TICKET_BOOTH_WIDTH_M,
  depth: TICKET_BOOTH_DEPTH_M,
  /** Its footprint on the ground once turned by `yawDeg`: the procedural booth is drawn to it too. */
  footprint: TICKET_BOOTH_TURNED
    ? { alongX: TICKET_BOOTH_DEPTH_M, alongZ: TICKET_BOOTH_WIDTH_M }
    : { alongX: TICKET_BOOTH_WIDTH_M, alongZ: TICKET_BOOTH_DEPTH_M },
  /** Which way the counter looks along x: -1 west, 1 east (a quarter turn of +90 degrees looks west). */
  facing: -Math.sign(TICKET_BOOTH_YAW_DEG),
  yawDeg: TICKET_BOOTH_YAW_DEG,
  wallHeightM: 2.5,
  roofOverhangM: 0.35,
  roofM: 0.25,
  /** The window on its west face (the side of the counter), above the counter. */
  window: { height: 1, length: 2, thickness: 0.06, offsetY: 0.7, color: "#2b2f33" },
  /** The sign's bulbs stand this far in front of its board. */
  bulbLiftM: 0.06,
  /** The counter on its west face (towards the path). */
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
    roof: PALETTE.oxblood,
    counter: "#9b6a45",
    board: PALETTE.charcoal,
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
  bulbSpacingM: 0.55,
  bulbRadiusM: 0.11,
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

/** Four benches beside the main path, facing it. */
export const LUNAPARK_BENCHES: readonly LunaparkBench[] = [
  { id: "n-west", x: -44.9, z: 60, yawDeg: 90 },
  { id: "n-east", x: -35.1, z: 66, yawDeg: -90 },
  { id: "s-west", x: -44.9, z: 99.5, yawDeg: 90 },
  { id: "s-east", x: -35.1, z: 99.5, yawDeg: -90 },
];

/** A stall of the fun fair: food or drinks, its front (the counter) towards `yawDeg`'s direction. */
export interface LunaparkStall {
  id: string;
  kind: "food" | "drinks";
  x: number;
  z: number;
  /** Degrees: the baked stall's front looks along -z at 0; -90 makes it look east (+x), 90 west. */
  yawDeg: number;
}

/**
 * The stalls that fill the south half, in sight of the arrival: a pair each side of the path, their
 * counters towards it. Their footprint (turned a quarter) is `LUNAPARK_STALL_FOOTPRINT`.
 */
export const LUNAPARK_STALLS: readonly LunaparkStall[] = [
  { id: "food-west", kind: "food", x: -50.5, z: 92, yawDeg: -90 },
  { id: "drinks-east", kind: "drinks", x: -29.5, z: 92, yawDeg: 90 },
  { id: "drinks-west", kind: "drinks", x: -50.5, z: 108, yawDeg: -90 },
  { id: "food-east", kind: "food", x: -29.5, z: 108, yawDeg: 90 },
];

/** A stall's footprint with its front towards east or west: along x and along z. */
export const LUNAPARK_STALL_FOOTPRINT = { alongX: 3.4, alongZ: 2.9 } as const;

/** Litter bins beside the stalls. */
export const LUNAPARK_BINS: readonly { id: string; x: number; z: number }[] = [
  { id: "bin-nw", x: -46.5, z: 95.6 },
  { id: "bin-ne", x: -33.5, z: 95.6 },
  { id: "bin-sw", x: -46.5, z: 106 },
  { id: "bin-se", x: -33.5, z: 106 },
];

/** A bin is a solid obstacle of this radius (the baked bin is 1.02 m across). */
export const LUNAPARK_BIN_SOLID_M = 0.51;

/** A queue piece: a 2.4 m square tile lying along x, with a barrier along each of its long sides. */
export interface LunaparkQueuePiece {
  id: string;
  x: number;
  z: number;
}

/** Two short lanes of barriers that lead from the path to the food stall and the drinks stall of the north pair. */
export const LUNAPARK_QUEUE: readonly LunaparkQueuePiece[] = [
  { id: "q-w-1", x: -46.3, z: 90.6 },
  { id: "q-w-2", x: -43.9, z: 90.6 },
  { id: "q-w-3", x: -46.3, z: 93.4 },
  { id: "q-w-4", x: -43.9, z: 93.4 },
  { id: "q-e-1", x: -33.7, z: 90.6 },
  { id: "q-e-2", x: -36.1, z: 90.6 },
  { id: "q-e-3", x: -33.7, z: 93.4 },
  { id: "q-e-4", x: -36.1, z: 93.4 },
];

/** A queue piece's footprint: its length (along x) and its width (between its two barriers, along z). */
export const LUNAPARK_QUEUE_FOOTPRINT = { length: 2.4, width: 2.4 } as const;

/**
 * The plain boxes drawn in place of the gatehouse, stalls, bins and queue barriers when their Coaster
 * Kit models are missing, so every solid obstacle of the fair still has something visible. A stall is a
 * box of its footprint, a bin a square post of its solid diameter and a queue piece a low box of
 * its footprint; heights in metres, sRGB hex colours.
 */
export const LUNAPARK_FALLBACK = {
  stall: { heightM: 2.3, colors: { food: PALETTE.oxblood, drinks: PALETTE.navy } },
  bin: { heightM: 0.8, color: "#5e6a73" },
  queue: { heightM: 0.9, color: "#f4f1ea" },
  /** A gatehouse building: a box of its footprint (`LUNAPARK_ARCH_MODEL.building*`), lower than the posts. */
  arch: { heightM: 4.5, color: PALETTE.oxblood },
} as const;
