import { DISTRICT_MODELS } from "../models";
import { PALETTE } from "../palette";
import { modelSize } from "../roomModels";
import type { BulbSign } from "./decor";

/**
 * The fun fair's props (stage 15E'): drums and crates (the Poly Haven models of the atlas group
 * `lunapark`, `DISTRICT_MODELS.lunaparkProps`), the dart stall with its three dartboards, standing
 * lanterns and two standing signs. World coordinates, metres, degrees (yaw 0 faces south, +z), sRGB
 * hex colours. Every prop is a solid obstacle (`obstacles.ts`); a model that did not load is
 * replaced by a plain drum or box of the same size, so no obstacle ever blocks an empty spot.
 */

export type LunaparkPropKind = "drum" | "crate";

export interface LunaparkProp {
  id: string;
  kind: LunaparkPropKind;
  x: number;
  z: number;
  yawDeg: number;
  /** How many crates are stacked (a drum is always one). */
  stack: number;
}

/** The model of a prop kind. */
export const LUNAPARK_PROP_MODEL: Record<LunaparkPropKind, string> = {
  drum: DISTRICT_MODELS.lunaparkProps.drum,
  crate: DISTRICT_MODELS.lunaparkProps.crate,
};

/**
 * Drums and crates beside the dart stall, the ship's and the wheel's platforms and behind the four
 * food and drink stalls. None of them stands on a path, a boarding point or a ride's footprint.
 */
export const LUNAPARK_PROPS: readonly LunaparkProp[] = [
  { id: "dart-crates", kind: "crate", x: -24.6, z: 99.4, yawDeg: 8, stack: 2 },
  { id: "dart-drum", kind: "drum", x: -24.8, z: 101.8, yawDeg: 0, stack: 1 },
  { id: "ship-drum", kind: "drum", x: -26.6, z: 74.4, yawDeg: 0, stack: 1 },
  { id: "wheel-drum", kind: "drum", x: -49.6, z: 69.8, yawDeg: 0, stack: 1 },
  { id: "wheel-crates", kind: "crate", x: -62.2, z: 69.4, yawDeg: 14, stack: 2 },
  { id: "west-drum", kind: "drum", x: -54.4, z: 109.4, yawDeg: 0, stack: 1 },
  { id: "east-crate", kind: "crate", x: -26.4, z: 108.6, yawDeg: 15, stack: 1 },
];

/** A drum's solid radius and a crate's solid footprint (its baked size, turned by its yaw, with a margin). */
export const LUNAPARK_PROP_SOLID_MARGIN_M = 0.1;

/** A crate on top of another is turned this much more (degrees), so a stack looks stacked by hand. */
export const LUNAPARK_STACK_TURN_DEG = 17;

/** Sides of the plain drum and the plain dartboard disc drawn when their models did not load. */
export const LUNAPARK_STAND_IN_SIDES = { drum: 10, disc: 14 } as const;

export function propFootprint(kind: LunaparkPropKind): { width: number; depth: number } {
  const size = modelSize(LUNAPARK_PROP_MODEL[kind]);
  return { width: size.width, depth: size.depth };
}

/** The colours of the plain stand-ins drawn when a prop's model did not load (a drum and a crate). */
export const LUNAPARK_PROP_STAND_IN = { drum: PALETTE.navy, crate: PALETTE.walnut } as const;

/**
 * The dart stall: a booth of painted timber and steel facing south (towards the arrival and the
 * camera) with a counter across its front, three dartboards on its back wall, a striped awning and
 * a sign in bulbs on the roof. Its footprint is `widthM` along x and `depthM` along z.
 */
export const DART_STALL = {
  x: -28.4,
  z: 99,
  widthM: 3.6,
  depthM: 2.4,
  wallHeightM: 2.6,
  wallM: 0.12,
  /** The front posts and their brass caps. */
  post: { sizeM: 0.14, capM: 0.22, capHeightM: 0.12 },
  roof: { overhangFrontM: 0.55, overhangSideM: 0.25, thicknessM: 0.16, stripes: 6, valanceM: 0.28 },
  /** The counter's top across the front, its height and its depth (it sits in the booth's front plane). */
  counter: { heightM: 1.05, depthM: 0.55, topM: 0.08, rail: { sizeM: 0.05, y: 0.28 } },
  /** The dartboards: a row on the back wall at this height over the ground, their spacing, and a step off the wall. */
  boards: { count: 3, centerY: 1.75, spacingM: 1.1, offWallM: 0.01 },
  /** The sign on the roof: a board and its dots. */
  signBoard: { width: 2.3, height: 0.8, thickness: 0.14 },
  /** The two struts behind the sign stand at this share of its width from its middle. */
  strutShare: 0.4,
  sign: {
    text: "DART",
    dotSpacingM: 0.092,
    dotRadiusM: 0.036,
    color: "#ffd479",
  } satisfies BulbSign,
  /** The sign's bulbs stand this far in front of its board. */
  bulbLiftM: 0.06,
  /** The bulbs along the awning's front edge (count) and their size. */
  edgeBulbs: { count: 9, radiusM: 0.07 },
  /**
   * The inside is lit at night (stage 15 QA: it was pitch black): a row of glowing bulbs under the
   * roof above the boards (`count`, their size, how far under the roof and in front of the back
   * wall), and a glowing brass plate behind each board, `plateGrow` times the board's size, so the
   * boards stand out dark against a warm glow. All of it is glass (one call, shared with the signs).
   * A pool of light lies on the floor under it (`NIGHT_POOLS.lunapark.dartInside`).
   */
  inner: {
    bulbs: { count: 5, radiusM: 0.06, belowRoofM: 0.22, fromBackM: 0.45 },
    plate: { grow: 1.5, thicknessM: 0.02, offWallM: 0.004, color: PALETTE.brass },
  },
  colors: {
    wall: PALETTE.navy,
    inside: PALETTE.charcoal,
    post: PALETTE.warmChrome,
    cap: PALETTE.brass,
    counter: "#9b6a45",
    counterFront: PALETTE.oxblood,
    rail: PALETTE.brass,
    awning: [PALETTE.oxblood, PALETTE.bone],
    bulb: [PALETTE.warmWhite, PALETTE.amberBulb],
    board: PALETTE.charcoal,
  },
  /** Solid for walkers: the footprint and this margin on each side. */
  solidM: 0.2,
} as const;

/** A standing lantern: a brass foot, a chrome post, a brass cage and an amber bulb in it (the bulb glows at night). */
export interface LunaparkLantern {
  id: string;
  x: number;
  z: number;
}

export const LUNAPARK_LANTERNS: readonly LunaparkLantern[] = [
  { id: "dart-west", x: -31.2, z: 101.9 },
  { id: "dart-east", x: -25.7, z: 96.9 },
  { id: "ship-west", x: -25.2, z: 72.2 },
  { id: "ship-east", x: -18.9, z: 72.2 },
  { id: "wheel-west", x: -60.2, z: 67.2 },
  { id: "wheel-east", x: -51.8, z: 67.2 },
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
  /** The four rods of the cage. */
  rodM: 0.03,
  bulbRadiusM: 0.13,
  bulbColor: PALETTE.amberBulb,
  colors: {
    foot: PALETTE.brass,
    post: PALETTE.warmChrome,
    cage: PALETTE.brass,
    cap: PALETTE.brass,
  },
  /** Solid for walkers within this radius. */
  solidM: 0.2,
} as const;

/** A standing A-frame sign: two charcoal boards leaning on each other, brass edging, bulbs along its top. */
export interface LunaparkSignBoard {
  id: string;
  x: number;
  z: number;
  /** Degrees, 0 faces south. */
  yawDeg: number;
}

export const LUNAPARK_SIGN_BOARDS: readonly LunaparkSignBoard[] = [
  { id: "dart", x: -31.6, z: 97.4, yawDeg: 0 },
  { id: "gate", x: -33.2, z: 62.2, yawDeg: 0 },
];

export const SIGN_BOARD = {
  widthM: 0.9,
  heightM: 1.25,
  thicknessM: 0.06,
  /** Each board leans this far from upright (radians), so the two meet at the top. */
  leanRad: 0.2,
  /** Bulbs along the top edge and the brass edging's thickness. */
  topBulbs: { count: 5, radiusM: 0.05 },
  edgeM: 0.05,
  colors: { board: PALETTE.charcoal, edge: PALETTE.brass, stripe: PALETTE.oxblood },
  stripeHeightM: 0.28,
  /** The stripe: its width as a share of the board's, how far over the board's middle it sits (share of the height) and how far it stands proud. */
  stripeWidthShare: 0.8,
  stripeLiftShare: 0.1,
  stripeProudM: 0.01,
  /** The top bulbs spread over this share of the board's width, in amber. */
  bulbSpanShare: 0.8,
  bulbColor: PALETTE.amberBulb,
  /** Solid for walkers within this radius. */
  solidM: 0.5,
} as const;
