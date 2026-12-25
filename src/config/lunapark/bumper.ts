import { degToRad } from "@/lib/geometry";

import type { GroundBox } from "../districts/types";
import { PALETTE } from "../palette";
import type { VehicleParams, VehicleSpec } from "../vehicleTypes";
import { GROUND_Y } from "../world";
import type { BulbSign } from "./decor";
import { BUMPER } from "./names";
import { HALF, vec, type BoxPart } from "./parts";

/**
 * The bumper cars between the wheel and the ship (stage 18, docs/adr/0020): the arena, the five cars
 * (the visitor's red one and four rivals), how they move, how they bump and how the rivals drive.
 * World coordinates, metres, seconds; degrees where a name says so (yaw 0 = +z, 90 = +x), sRGB hex
 * colours.
 */

/** The floor the cars drive on: the inner faces of the rubber wall. */
export const BUMPER_AREA: GroundBox = { minX: -70, maxX: -53.6, minZ: 75.8, maxZ: 88.2 };

/** The middle of the floor. */
export const BUMPER_CENTER = {
  x: (BUMPER_AREA.minX + BUMPER_AREA.maxX) * HALF,
  z: (BUMPER_AREA.minZ + BUMPER_AREA.maxZ) * HALF,
} as const;

/** The rail round the arena and the threshold: in full sun a white one glowed like a lamp (stage 19C). */
const RAIL_COLOR = "#aaa18c";

export const BUMPER_ARENA = {
  wall: {
    thicknessM: 0.4,
    /** The black rubber the cars bounce off, a red band and a pale rail on top of it. */
    layers: [
      { heightM: 0.3, insetM: 0, color: "#23262a" },
      { heightM: 0.14, insetM: 0.05, color: PALETTE.oxblood },
      { heightM: 0.06, insetM: 0, color: RAIL_COLOR },
    ],
    /** The bulbs along the top; the low tier has fewer of them. */
    bulbs: { spacingM: 0.8, lowSpacingM: 2.4, radiusM: 0.07, liftM: 0.07 },
  },
  /** Steel plates over the paving, every other one a shade darker. */
  floor: {
    plateM: { x: 2.05, z: 2.0667 },
    heightM: 0.02,
    colors: ["#565d64", "#4c5359"],
  },
  /** The way in on the east side: two posts with a lamp each, and a pale threshold on the wall between them. */
  gate: {
    z: 82,
    widthM: 1.9,
    post: { sizeM: 0.22, heightM: 1.25, color: PALETTE.oxblood },
    cap: { sizeM: 0.3, heightM: 0.08, color: PALETTE.brass },
    lamp: { radiusM: 0.13, color: PALETTE.amberBulb },
    step: { heightM: 0.12, color: RAIL_COLOR },
  },
  /**
   * The name in bulbs on the north wall, read from the south. Low, so the camera sees over it to who
   * stands at the wheel behind it.
   */
  sign: {
    text: "ÇARPIŞAN OTO",
    dotSpacingM: 0.13,
    dotRadiusM: 0.056,
    color: "#ffd479",
  } satisfies BulbSign,
  /** The low tier (phones) writes the name and its board this many times as large. */
  signLowScale: 1.2,
  signBoard: {
    center: { x: -61.8, y: 1.4, z: 75.5 },
    width: 9.9,
    height: 1.7,
    thickness: 0.18,
    bulbLiftM: 0.06,
    trimM: 0.12,
    postM: 0.22,
    /** The posts stand this far in from the board's ends. */
    postInsetM: 0.9,
    colors: { board: PALETTE.charcoal, trim: PALETTE.brass, post: PALETTE.oxblood },
  },
  /** A click this low over the floor, anywhere in the arena, walks to the cars. */
  click: { heightM: 1.2 },
} as const;

/** The ground the arena covers with its wall: closed to walkers. */
export const BUMPER_FOOTPRINT: GroundBox = {
  minX: BUMPER_AREA.minX - BUMPER_ARENA.wall.thicknessM,
  maxX: BUMPER_AREA.maxX + BUMPER_ARENA.wall.thicknessM,
  minZ: BUMPER_AREA.minZ - BUMPER_ARENA.wall.thicknessM,
  maxZ: BUMPER_AREA.maxZ + BUMPER_ARENA.wall.thicknessM,
};

export const BUMPER_SIM: VehicleParams = {
  maxSpeedMps: 4.5,
  /** Shift gives a little more. */
  boostFactor: 1.15,
  accelerationMps2: 3,
  brakeMps2: 2.6,
  maxTurnRateRadS: 2.8,
  fullTurnSpeedMps: 2.2,
  restitution: 0.6,
  radiusM: 0.85,
  minTurnSpeedMps: 1.4,
  maxBumpTurnRad: degToRad(40),
  maxStepS: 0.1,
};

/** The visitor's car: parked by the gate, its nose to the north. */
export const BUMPER_VEHICLE: VehicleSpec = {
  id: BUMPER.id,
  sim: BUMPER_SIM,
  dock: {
    x: -54.9,
    z: 82,
    yawDeg: 180,
    boarding: { x: -52.3, z: 82 },
    boardingYawDeg: 90,
    dockRadiusM: 1.6,
    mooredM: 0.05,
  },
  // Down past the gate first, so it comes in with its nose the way it parks.
  back: { timeoutS: 8, arriveM: 0.9, boost: false, via: { x: -55.4, z: 85.6 } },
  rider: { offset: { x: 0, y: 0.22, z: -0.33 }, yawDeg: 0 },
  groundMiddle: BUMPER_CENTER,
  surfaceY: GROUND_Y,
};

/** The colours of the cars, each with a model of its own (`FAIR_MODELS.bumperCars`). */
export const BUMPER_COLORS = ["red", "navy", "amber"] as const;
export type BumperColor = (typeof BUMPER_COLORS)[number];

/** Where a rival waits for the next round: along the west wall, facing the gate. */
export interface BumperRival {
  color: BumperColor;
  x: number;
  z: number;
  yawDeg: number;
}

export const BUMPER_PLAYER_COLOR: BumperColor = "red";

export const BUMPER_RIVALS: readonly BumperRival[] = [
  { color: "navy", x: -68.4, z: 77.6, yawDeg: 90 },
  { color: "amber", x: -68.4, z: 80.5, yawDeg: 90 },
  { color: "navy", x: -68.4, z: 83.5, yawDeg: 90 },
  { color: "amber", x: -68.4, z: 86.4, yawDeg: 90 },
];

/**
 * A bump: two cars of the same weight bounce off each other as balls do (`carRestitution` of the
 * speed between them comes back), a wall gives back `wallRestitution`. What a bump gives a car
 * that is not along its nose becomes a shove that dies away (`pushDampPerS`), and a hit beside the
 * middle turns the car a little (`spinPerMps`, at most `maxSpinRadS`, dying away too).
 */
export const BUMPER_BUMP = {
  carRestitution: 0.85,
  wallRestitution: 0.55,
  pushDampPerS: 2.6,
  /** A shove slower than this is over. */
  stillPushMps: 0.03,
  spinPerMps: 0.55,
  maxSpinRadS: 2.4,
  spinDampPerS: 4,
  stillSpinRadS: 0.02,
  /** Rounds of pushing the cars apart in a frame, so three in a corner do not stay in one another. */
  passes: 4,
  /** A bump counts (the probe) when the cars met at least this fast. */
  countedMps: 0.5,
} as const;

/** How the rivals drive: to a random spot, now and then after the visitor, a little slower than the visitor. */
export const BUMPER_BRAIN = {
  seed: 1807,
  /** Their top speed, a share of the visitor's, each its own. */
  throttle: { min: 0.68, max: 0.9 },
  /** This often the new goal is the visitor's car, for `chaseS` at most. */
  chaseShare: 0.38,
  chaseS: 4,
  /** A spot is reached this close, and given up after `goalS`. */
  reachM: 1.6,
  goalS: 6,
  /** Spots keep this far from the wall. */
  edgeM: 1.7,
  /** Slower than `stuckMps` for this long: it goes somewhere else. */
  stuckS: { min: 1.1, max: 1.6 },
  stuckMps: 0.5,
  /** After a bump it lets go of the pedal for a moment. */
  dazeS: 0.35,
} as const;

/** The empty cars drive back to their places by themselves, then ease in (and at once after `timeoutS`). */
export const BUMPER_HOMING = {
  throttle: 0.6,
  /** The last bit is a slide into place, turning. */
  nearM: 1.3,
  timeoutS: 9,
  glideMps: 1.6,
  turnRadS: 2.6,
  /** Turned this close to the way it parks it stands in its place. */
  parkedTurnRad: 0.01,
  minThrottle: 0.25,
} as const;

/** A car of boxes (one, in its own frame, the nose to +z), when its model did not load. */
export function bumperCarBoxes(color: BumperColor): readonly BoxPart[] {
  const paint = { red: PALETTE.scarlet, navy: PALETTE.navy, amber: "#c98a2b" }[color];
  return [
    { size: vec(1.02, 0.22, 1.84), at: vec(0, 0.16, 0), color: "#23262a" },
    { size: vec(0.86, 0.26, 0.8), at: vec(0, 0.4, 0.42), color: paint },
    { size: vec(0.86, 0.5, 0.2), at: vec(0, 0.5, -0.66), color: paint },
    { size: vec(0.05, 1.8, 0.05), at: vec(0, 1.2, -0.6), color: PALETTE.warmChrome },
  ];
}

/** Where the two posts of the sign stand (x). */
export const BUMPER_SIGN_POSTS_X = [-1, 1].map(
  (side) =>
    BUMPER_ARENA.signBoard.center.x +
    side * (BUMPER_ARENA.signBoard.width * HALF - BUMPER_ARENA.signBoard.postInsetM),
);
