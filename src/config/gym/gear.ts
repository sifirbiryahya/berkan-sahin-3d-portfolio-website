import type { ParkItem } from "../park/equipment";
import { PALETTE } from "../palette";
import { GYM_FINISH } from "./detail";

/**
 * The gym's decor equipment (stage 15E', docs/adr/0022): a power rack on a lifting platform, a cable
 * crossover, a plate tree, a row of kettlebells, a heavy bag on a chain, three plyo boxes, a battle
 * rope round an anchor post, a tractor tyre, medicine balls, a chalk bucket and a mirror. None of it
 * is used by the character: each piece only stands there and is a navigation obstacle (`solid`, a
 * footprint in the item's frame, listed in `obstacles.ts`). World coordinates, metres, degrees; an
 * item faces +z (south, towards the arrival camera) at yaw 0. The zones: free weights and the rack
 * zone along the north side, conditioning (tyre, rope, boxes, balls) and the kettlebells on the
 * south side, the bag corner in the north-east. Every piece keeps clear of the three stations'
 * approaches and of the lane from the gate to the south opening.
 */

/** A footprint as a navigation obstacle: a box in the item's own frame, `offset` from its origin. */
export interface GearSolid {
  width: number;
  depth: number;
  offsetX?: number;
  offsetZ?: number;
}

/** A round footprint at `offset` from the item's origin. */
export interface GearRound {
  radius: number;
  offsetX?: number;
  offsetZ?: number;
}

/** Wood and rubber of a lifting platform (a wooden middle with a rubber strip each side). */
export const LIFTING_PLATFORM = {
  widthM: 2.6,
  depthM: 2.5,
  thicknessM: 0.05,
  /** Width of each rubber strip at the sides. */
  stripM: 0.55,
  /** The wood's boards: this many across the middle, separated by a dark seam. */
  boards: 4,
  seamM: 0.008,
  woodColor: GYM_FINISH.wood,
  stripColor: GYM_FINISH.rubber,
} as const;

/** The power rack: four uprights, a top frame, a pull-up bar, J-hooks, spotter arms and plate pegs. */
/**
 * Work lights (bulbs on the glass batch, they shine at night): a row along the mirror's top edge,
 * one under the power rack's top front rail and one under the cable crossover's beam.
 */
export const GYM_LIGHTS = {
  radiusM: 0.04,
  color: PALETTE.warmWhite,
  mirror: { count: 9, liftM: 0.06 },
  rack: { count: 4, dropM: 0.06, frontM: 0.05 },
  cable: { count: 5, dropM: 0.07 },
} as const;

export const POWER_RACK = {
  item: { at: { x: 8.2, z: 56.7 }, yawDeg: 0 } satisfies ParkItem,
  halfWidth: 0.85,
  halfDepth: 0.75,
  height: 2.5,
  postSize: 0.08,
  railSize: 0.07,
  /** Where the pull-up bar, the J-hooks and the spotter arms are on the uprights. */
  pullupY: 2.28,
  hookY: 1.3,
  spotterY: 0.78,
  pullupRadiusM: 0.025,
  /** The barbell in the hooks: its plates, outside the uprights. */
  bar: { plateOffsets: [0.98, 1.04] as readonly number[] },
  /** Peg for plates on the rear uprights, outside: heights, length, how many plates on each. */
  pegs: {
    ys: [0.5, 1.0] as readonly number[],
    lengthM: 0.3,
    radiusM: 0.02,
    plates: [1, 1] as readonly number[],
    /** The first plate's centre this far out along the peg from the upright's face. */
    firstPlateM: 0.07,
  },
  platform: { centerZ: 0.1 },
  /** A band of brick red round the top of each upright. */
  capBand: { heightM: 0.12, growM: 0.006, color: GYM_FINISH.accentRed },
  frameColor: GYM_FINISH.paint,
  solid: { width: 2.3, depth: 2.3, offsetZ: 0.2 } satisfies GearSolid,
  essential: true,
} as const;

/** The cable crossover: two towers with weight stacks, pulleys, cables and handles, a bar between. */
export const CABLE_STATION = {
  item: { at: { x: 4.2, z: 56.5 }, yawDeg: 0 } satisfies ParkItem,
  /** The towers stand this far either side of the middle. */
  halfSpan: 1.55,
  tower: { width: 0.46, depth: 0.5, height: 2.5, postSize: 0.07 },
  /** The beam between the towers. */
  beam: { size: 0.1, drop: 0.12 },
  stack: {
    plates: 14,
    width: 0.3,
    depth: 0.22,
    /** The stack's lowest plate is this far over the guide rods' lower end. */
    baseGapM: 0.02,
    thicknessM: 0.046,
    pitchM: 0.056,
    fromY: 0.14,
    /** The plate the pin sits in (0 is the lowest). */
    pinned: 5,
    rodRadiusM: 0.012,
    rodSpread: 0.11,
    color: GYM_FINISH.darkSteel,
    pinnedColor: GYM_FINISH.accentRed,
  },
  pulley: {
    radiusM: 0.075,
    thicknessM: 0.03,
    topY: 2.38,
    frontZ: 0.28,
    bracketM: 0.012,
    /** The groove's radius as a share of the wheel's. */
    grooveShare: 0.82,
  },
  cable: { radiusM: 0.011, color: GYM_FINISH.steel },
  handle: { y: 1.05, reachX: 0.32, frontZ: 0.55, gripLengthM: 0.16, gripRadiusM: 0.016 },
  pin: { lengthM: 0.1, radiusM: 0.011, knobM: 0.04, color: GYM_FINISH.accentOrange },
  frameColor: GYM_FINISH.paint,
  solid: { width: 4.0, depth: 1.0, offsetZ: 0.1 } satisfies GearSolid,
  essential: true,
} as const;

/** The plate tree: a post on a cross foot with arms that carry plates, facing the camera. */
export const PLATE_TREE = {
  item: { at: { x: 19.0, z: 64.9 }, yawDeg: 0 } satisfies ParkItem,
  postRadiusM: 0.035,
  postHeightM: 1.3,
  foot: { length: 0.8, size: 0.06 },
  /** Arms: the height of each level, how far from the post the plate sits, and the arm's radius. */
  levels: [
    { y: 0.3, plateZ: 0.17 },
    { y: 0.62, plateZ: 0.25 },
    { y: 0.94, plateZ: 0.17 },
  ] as readonly { y: number; plateZ: number }[],
  armRadiusM: 0.018,
  /** An arm reaches this far past the outer face of its plate. */
  armPastPlateM: 0.04,
  /** The lowest level carries a second plate (outside the first). */
  secondPlateLevel: 0,
  solid: { radius: 0.5 } satisfies GearRound,
  essential: true,
} as const;

/** A row of kettlebells on the floor, graded in size: body radius, in the item's x order. */
export const KETTLEBELLS = {
  item: { at: { x: 4.1, z: 66.9 }, yawDeg: 0 } satisfies ParkItem,
  radii: [0.095, 0.11, 0.125, 0.14, 0.155] as readonly number[],
  gapM: 0.16,
  /** The handle: its mean radius as a share of the body's, and its tube's radius. */
  handle: { radiusShare: 0.62, tubeRadiusM: 0.014, riseShare: 0.7, profilePoints: 4 },
  /** A flat base under the body, as a share of its radius. */
  baseShare: 0.62,
  colors: [
    GYM_FINISH.rubber,
    GYM_FINISH.accentRed,
    GYM_FINISH.rubber,
    GYM_FINISH.accentOrange,
    GYM_FINISH.rubber,
  ] as readonly string[],
  solid: { width: 2.5, depth: 0.5 } satisfies GearSolid,
  essential: true,
} as const;

/** The heavy bag: a post and an arm over it, a chain and the bag; the item's origin is under the bag. */
export const HEAVY_BAG = {
  item: { at: { x: 18.1, z: 60.8 }, yawDeg: 0 } satisfies ParkItem,
  /** The post stands this far east of the bag; the arm runs from it over the bag. */
  postOffsetX: 1.15,
  postSize: 0.14,
  armY: 2.55,
  armSize: 0.1,
  bag: {
    radiusM: 0.2,
    heightM: 1.1,
    bottomY: 0.35,
    strapBands: 3,
    strapM: 0.05,
    /** The rounded ends: the flat bottom's radius as a share of the bag's, and the rounding's height. */
    roundShare: 0.8,
    cornerM: 0.06,
    /** The steel ring on top that takes the chain. */
    ringRadiusM: 0.05,
    ringHeightM: 0.04,
  },
  chain: { linkRadiusM: 0.028, tubeRadiusM: 0.008, profilePoints: 4 },
  gusset: { lengthM: 0.55, sizeM: 0.05 },
  bagColor: GYM_FINISH.accentRed,
  strapColor: GYM_FINISH.rubber,
  solids: {
    post: { radius: 0.22, offsetX: 1.15 } satisfies GearRound,
    bag: { radius: 0.4 } satisfies GearRound,
  },
  essential: true,
} as const;

/** Three plyo boxes side by side: wood with dark edges. Heights and widths per box, in x order. */
export const PLYO_BOXES = {
  item: { at: { x: 15.3, z: 67.2 }, yawDeg: 0 } satisfies ParkItem,
  boxes: [
    { widthM: 0.62, heightM: 0.5, yawDeg: 4 },
    { widthM: 0.7, heightM: 0.6, yawDeg: -3 },
    { widthM: 0.8, heightM: 0.75, yawDeg: 5 },
  ] as readonly { widthM: number; heightM: number; yawDeg: number }[],
  depthM: 0.6,
  gapM: 0.18,
  edgeM: 0.035,
  /** The hand holes in the front face: a dark inset. */
  hole: { widthM: 0.26, heightM: 0.07, riseShare: 0.66, depthM: 0.004 },
  edgeColor: GYM_FINISH.woodDark,
  woodColor: GYM_FINISH.wood,
  solid: { width: 2.8, depth: 0.9 } satisfies GearSolid,
  essential: true,
} as const;

/** A battle rope looped round an anchor post, its two ends lying in waves on the floor. */
export const BATTLE_ROPE = {
  item: { at: { x: 3.3, z: 69.6 }, yawDeg: 0 } satisfies ParkItem,
  post: { size: 0.12, heightM: 0.95 },
  ring: { y: 0.6, radiusM: 0.1, tubeRadiusM: 0.012, profilePoints: 4 },
  /** The ropes: where they drop (the first share of their length) and how soon the waves reach full height. */
  rope: {
    radiusM: 0.024,
    lengthM: 3.4,
    waveAmplitudeM: 0.14,
    waves: 2.5,
    spreadM: 0.07,
    dropShare: 0.12,
    rampShare: 0.25,
  },
  colors: [GYM_FINISH.accentOrange, GYM_FINISH.paint] as readonly string[],
  postColor: GYM_FINISH.paint,
  solid: { radius: 0.3 } satisfies GearRound,
  essential: true,
} as const;

/** The tractor tyre, lying flat: a fat torus with tread lugs round its outer edge. */
export const TRACTOR_TYRE = {
  item: { at: { x: 7.9, z: 69.8 }, yawDeg: 0 } satisfies ParkItem,
  /** The tube's circle: mean radius of the ring, and its half-width and half-height. */
  ringRadiusM: 0.6,
  halfWidthM: 0.22,
  halfHeightM: 0.22,
  /** Points of the tube's outline. */
  profilePoints: 10,
  /** A lug: its height out of the tread, its length across the tread and its width, and how far it sinks in. */
  lug: { widthM: 0.1, heightM: 0.03, lengthM: 0.3, sinkM: 0.01 },
  color: GYM_FINISH.rubber,
  lugColor: GYM_FINISH.rubberWorn,
  solid: { radius: 0.9 } satisfies GearRound,
  essential: true,
} as const;

/** Medicine balls on the floor, in a loose group: their places in the item's frame. */
export const MEDICINE_BALLS = {
  item: { at: { x: 17.6, z: 69.4 }, yawDeg: 0 } satisfies ParkItem,
  radiusM: 0.125,
  balls: [
    { x: -0.3, z: -0.2, color: GYM_FINISH.accentRed },
    { x: 0.25, z: -0.3, color: GYM_FINISH.accentOrange },
    { x: 0.05, z: 0.25, color: GYM_FINISH.rubber },
    { x: 0.6, z: 0.12, color: GYM_FINISH.darkSteel },
  ] as readonly { x: number; z: number; color: string }[],
  seamColor: GYM_FINISH.rubber,
  solid: { width: 1.5, depth: 1.1 } satisfies GearSolid,
  essential: false,
} as const;

/** The chalk bucket by the pull-up bar. */
export const CHALK_BUCKET = {
  item: { at: { x: 2.95, z: 64.3 }, yawDeg: 0 } satisfies ParkItem,
  topRadiusM: 0.2,
  bottomRadiusM: 0.17,
  heightM: 0.32,
  /** The wall's thickness at the rim. */
  rimM: 0.012,
  /** The chalk fills it to this far under the rim, and the band round it. */
  chalkDropM: 0.04,
  band: { fromShare: 0.35, toShare: 0.55 },
  color: GYM_FINISH.paint,
  bandColor: GYM_FINISH.accentRed,
  solid: { radius: 0.3 } satisfies GearRound,
  essential: false,
} as const;

/** The big mirror on the north side, behind the squat rack and the dumbbells, facing south. */
export const GYM_MIRROR = {
  item: { at: { x: 17.5, z: 56.3 }, yawDeg: 0 } satisfies ParkItem,
  widthM: 4.2,
  /** The panel leans back by this angle, so its glass reflects the sky (not the dark ground). */
  tiltDeg: 12,
  /** Each leg reaches this far behind the panel's top, down to the floor. */
  legReachM: 0.4,
  heightM: 1.9,
  bottomY: 0.5,
  frame: { sizeM: 0.06, depthM: 0.06 },
  /** The closed back of the panel: its depth as a share of the frame's. */
  backShare: 0.5,
  /** The glass stands this far in front of the frame's back. */
  glassLiftM: 0.034,
  postSizeM: 0.1,
  posts: 3,
  frameColor: GYM_FINISH.paint,
  color: GYM_FINISH.mirror,
  solid: { width: 4.4, depth: 1.05, offsetZ: -0.45 } satisfies GearSolid,
  essential: true,
} as const;
