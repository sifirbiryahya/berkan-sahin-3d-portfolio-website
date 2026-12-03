import { GYM_DISTRICT } from "../districts/gym";
import { DISTRICT_SHELL } from "../districts/shell";
import { PALETTE } from "../palette";
import { GYM_COLORS } from "./layout";

/**
 * The gym's dressing (stage 12D, docs/adr/0019): palms on the sand, two benches facing the sea (they
 * can be sat on), a lifeguard tower and a shower post. World coordinates, metres, degrees (a
 * bench's yaw 0 faces south, 90 east: towards the sea), sRGB hex colours. On the low quality tier
 * only the `essential` items are built (the benches always are: they are used).
 */

export interface GymBench {
  id: string;
  x: number;
  z: number;
  yawDeg: number;
}

/** Two benches on the sand, looking out to sea. */
export const GYM_BENCHES: readonly GymBench[] = [
  { id: "north", x: 23.8, z: 60, yawDeg: 90 },
  { id: "south", x: 23.8, z: 75.6, yawDeg: 90 },
];

/** Ids of the seats of the gym's benches start with this. */
export const GYM_BENCH_SEAT_PREFIX = "gym-bench:";

export function gymBenchSeatId(id: string): string {
  return `${GYM_BENCH_SEAT_PREFIX}${id}`;
}

export interface GymPlaced {
  id: string;
  x: number;
  z: number;
  /** Built on every quality tier; the others only above the low one. */
  essential: boolean;
}

/** A palm: where it stands, which way it leans, how tall (times the base height), and its seed. */
export interface GymPalm extends GymPlaced {
  yawDeg: number;
  scale: number;
  seed: number;
}

/**
 * The camera's lane behind the arrival point (stage 16C): south of the arrival, within this many
 * metres of its x, no palm or awning post stands (the camera follows from the south and above; a
 * trunk or post there would hide the character). A unit test holds it.
 */
export const GYM_CAMERA_LANE = { halfWidthM: 4 } as const;

/**
 * Ten palms on the sand and the lawn edge. None in the camera's lane (`GYM_CAMERA_LANE`): the
 * camera looks north from behind the arrival point and a trunk there would hide the character.
 */
export const GYM_PALMS: readonly GymPalm[] = [
  { id: "ne-1", x: 21.5, z: 52.6, yawDeg: 20, scale: 1.05, seed: 11, essential: true },
  { id: "ne-2", x: 26.4, z: 54.8, yawDeg: 110, scale: 0.95, seed: 12, essential: false },
  { id: "e-1", x: 27, z: 58.6, yawDeg: 70, scale: 1.1, seed: 13, essential: true },
  { id: "e-2", x: 22, z: 62.4, yawDeg: 160, scale: 0.9, seed: 14, essential: false },
  { id: "e-3", x: 26.8, z: 63.8, yawDeg: 90, scale: 1, seed: 15, essential: true },
  { id: "se-1", x: 26.6, z: 77.2, yawDeg: 40, scale: 1.05, seed: 16, essential: false },
  { id: "se-2", x: 22.2, z: 80, yawDeg: 130, scale: 1, seed: 17, essential: true },
  { id: "se-3", x: 27, z: 83.2, yawDeg: 80, scale: 1.1, seed: 18, essential: false },
  { id: "w-1", x: -0.4, z: 57, yawDeg: 200, scale: 1, seed: 19, essential: true },
  { id: "w-2", x: -0.6, z: 66.2, yawDeg: 250, scale: 0.95, seed: 20, essential: false },
];

/**
 * One palm's shape (the builder grows it from a seed): a trunk that leans and bends, ringed, and a
 * crown of drooping fronds. Metres, degrees. A frond is a strip of segments, folded along its rib,
 * that rises and then droops; both sides are drawn.
 */
export const PALM = {
  trunk: {
    height: 5.2,
    radiusBottom: 0.26,
    radiusTop: 0.15,
    sides: 7,
    rings: 9,
    /** Every other ring is this much thicker (the trunk's rings). */
    ringBulge: 0.025,
    /** The trunk leans this far (m) at the top, varied by the seed, and bends along a curve. */
    lean: 0.9,
    leanVariation: 0.3,
    colorLight: "#a98558",
    colorDark: "#7e5f3b",
  },
  fronds: {
    count: 8,
    /** The frond's length, with a variation, and its width at the widest. */
    length: 2.7,
    lengthVariation: 0.35,
    width: 0.62,
    segments: 5,
    /** The frond leaves the crown rising by this angle and ends drooping by this much more. */
    riseDeg: 28,
    droopDeg: 75,
    /** The two halves of a frond are folded down by this angle off the rib. */
    foldDeg: 28,
    /** How the droop builds up along the rib (above 1: straight at first, bending late) and how the width swells (below 1: widest early). */
    bendExponent: 1.4,
    widthExponent: 0.7,
    /** The crown's fronds are turned a little (random) off an even spread. */
    spreadJitterDeg: 14,
    colorBase: "#2f6b3a",
    colorTip: "#6aa84a",
  },
} as const;

/** The gym's only gate (the sign stands over it) and the shell's numbers its sign is set from. */
const SIGN_GATE = GYM_DISTRICT.gates[0];
if (!SIGN_GATE) throw new Error("The gym has no gate");

/** How far the sign's board hangs above the DOM name label that floats over the gate (metres). */
const LABEL_CLEARANCE_M = 1.2;
/** The poles reach this far above the board's top edge. */
const POLE_OVERSHOOT_M = 0.3;
const SIGN_POLE_SIZE_M = 0.16;
const SIGN_BOARD = { width: 5.4, height: 2.5, thickness: 0.18 } as const;
/** The board's bottom edge: over the name label (at `labelHeightM`) and its clearance, seen from the arrival camera. */
const SIGN_BOARD_BOTTOM_Y = DISTRICT_SHELL.labelHeightM + LABEL_CLEARANCE_M;

/**
 * The sign over the gym's gate (stage 15E): "GYM" in bulbs on a board, on two poles that reach up
 * from the shell's gate posts, facing south (the way the camera looks in from). Iron gym colours. World
 * coordinates, metres. Everything is derived from the gym's gate and the shell: the poles stand on
 * the gate posts (outside the walkable gate corridor, so they need no obstacle of their own), the
 * board sits on their south face and hangs above the DOM name label that floats over the gate at
 * `DISTRICT_SHELL.labelHeightM`, so the label never covers the bulbs (the camera looks from the
 * south and above, so a higher board appears higher on the screen).
 */
export const GYM_GATE_SIGN = {
  /** The gate's middle on the north edge of the district. */
  x: SIGN_GATE.at,
  /** The fence line the gate posts and the poles stand on. */
  z: GYM_DISTRICT.bounds.minZ,
  poleSizeM: SIGN_POLE_SIZE_M,
  /** The poles stand on the gate posts: this far to each side of the gate's middle. */
  poleOffsetX: (SIGN_GATE.width + DISTRICT_SHELL.gatePost.size) / 2,
  poleHeightM: SIGN_BOARD_BOTTOM_Y + SIGN_BOARD.height + POLE_OVERSHOOT_M,
  poleColor: GYM_COLORS.black,
  /** The board: width, height, thickness and the height of its bottom edge. */
  board: { ...SIGN_BOARD, bottomY: SIGN_BOARD_BOTTOM_Y },
  /** The board's middle plane: against the poles' south face. */
  boardZ: GYM_DISTRICT.bounds.minZ + SIGN_POLE_SIZE_M / 2 + SIGN_BOARD.thickness / 2,
  boardColor: "#24324a",
  /** The bulbs are this far in front of the board. */
  bulbLiftM: 0.08,
  sign: { text: "GYM", dotSpacingM: 0.3, dotRadiusM: 0.1, color: PALETTE.amberBulb },
  /** A line of warm white bulbs frames the board: spacing and size. */
  frame: { spacingM: 0.55, radiusM: 0.085, insetM: 0.16, color: PALETTE.warmWhite },
} as const;

/** A lifeguard tower: a cabin on stilts with a ladder, looking out to sea. */
export const LIFEGUARD_TOWER = {
  at: { x: 25.8, z: 80.8 },
  yawDeg: 90,
  /** Stilts: their spacing (centre to centre), height of the deck and thickness. */
  legSpread: 1.5,
  deckHeight: 2.2,
  legSize: 0.14,
  /** The diagonal braces start and end this far from the ground and the deck. */
  braceInsetM: 0.2,
  deckSize: 2,
  deckThickness: 0.12,
  /** The cabin on the deck: its width, depth, height and the roof's overhang. */
  cabin: {
    width: 1.6,
    depth: 1.5,
    height: 1.6,
    roofOverhang: 0.25,
    roofThickness: 0.1,
    /** The walls' thickness as a share of the depth. */
    wallShare: 0.08,
    /** A window in each side wall and in the back wall: size, height of its middle over the deck, glass inset. */
    window: { width: 0.5, height: 0.5, riseShare: 0.55, frameM: 0.06 },
    /** The red band on the back wall: its height and thickness (shares of the cabin's), how far up, how far in. */
    band: { heightShare: 0.18, depthShare: 0.1, riseShare: 0.7, insetShare: 0.09 },
  },
  /** The ladder at the back (west). */
  ladder: {
    rungs: 7,
    width: 0.6,
    railSize: 0.06,
    rungSize: 0.05,
    color: "#a9824f",
    /** It leans from this far out at the foot to this far behind the deck. */
    footM: 0.9,
    reachM: 0.1,
  },
  deckColor: "#c9a878",
  bodyColor: GYM_COLORS.white,
  accentColor: PALETTE.scarlet,
  legColor: GYM_COLORS.gunmetal,
  essential: false,
} as const;

/** A beach shower: a post with a rose and a tap over a drain. */
export const SHOWER_POST = {
  at: { x: 22.5, z: 55.6 },
  height: 2.5,
  postSize: 0.11,
  head: { radius: 0.2, height: 0.08, segments: 8, reach: 0.3 },
  tap: { size: 0.07, height: 1.0, reach: 0.12 },
  base: { radius: 0.5, height: 0.04, segments: 8, color: GYM_COLORS.gunmetal },
  color: GYM_COLORS.steel,
  essential: false,
} as const;
