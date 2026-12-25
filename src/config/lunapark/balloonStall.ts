import { degToRad, type Vec3 } from "@/lib/geometry";

import { PALETTE } from "../palette";
import { BALLOON_RULES } from "./balloonRules";
import type { BulbSign } from "./decor";
import { vec, type BoxPart } from "./parts";
import { FAIR_PLACES } from "./places";

/**
 * The stall of the balloon game (stage 18): the red striped stall with a board of balloons on its
 * back wall. Measures are in the stall's own frame (metres; +z is its front, where the visitor
 * stands, +x to the right of someone who looks out of it), turned into the world by `stallPoint`.
 */
const PLACE = FAIR_PLACES.find((place) => place.id === "stall-red");
if (!PLACE) throw new Error("The balloon game has no stall");

export const BALLOON_STALL = { x: PLACE.x, z: PLACE.z, yawDeg: PLACE.yawDeg } as const;

export const BALLOON_WALL = {
  /** The dark board the balloons hang on: its middle, and its frame. */
  board: {
    center: vec(0, 1.65, -1.08),
    size: vec(2.78, 1.46, 0.06),
    color: PALETTE.leather,
    frame: { sizeM: 0.07, color: PALETTE.brass },
    /** Bulbs round the frame: how many along its width and its height, corners included. */
    bulbs: { across: 7, up: 4, radiusM: 0.035, liftM: 0.05, color: "#ffd479" },
  },
  /** The balloons: the middle of the lowest left one, and the steps to the next. */
  columnM: 0.38,
  rowM: 0.43,
  bottomY: 1.02,
  z: -0.9,
  balloon: {
    /** The model (1.26 m tall, 0.88 m across) drawn at this scale. */
    scale: vec(0.34, 0.3, 0.34),
    /** The middle of the balloon over its knot, and how near a click must pass it. */
    middleM: 0.24,
    hitRadiusM: 0.17,
    /**
     * The light painted on the balloons: from the front, above and the left (the stall's frame), and
     * how dark their far side is.
     */
    shade: { from: vec(-0.45, 0.7, 0.55), darkest: 0.5 },
    /** From farther than this from the fun fair they are not drawn (a few pixels). */
    seenWithinM: 35,
    /** A plain ball in its place when its model did not load. */
    standIn: { radiusM: 0.45, detail: 1 },
  },
  /** While the game is on the rows slide to and fro, each its own way (not under reduced motion). */
  slide: { amplitudeM: 0.15, periodS: 3.2, rowPhaseRad: 2.1 },
  /** A popped balloon swells for a blink and is gone. */
  pop: { seconds: 0.1, swell: 0.35 },
  dart: {
    flightS: 0.2,
    /** It leaves the visitor's hand here and flies in a low arc. */
    from: vec(1.05, 1.5, 2),
    arcM: 0.16,
    lengthM: 0.24,
    shaftM: 0.022,
    tailM: 0.08,
    colors: { shaft: PALETTE.warmChrome, tail: PALETTE.scarlet },
  },
} as const;

/** Where the visitor stands, beside the camera's view of the balloons, and the way to the board. */
export const BALLOON_STAND = {
  at: { x: 1.15, z: 2.35 },
  lookAt: { x: 0, z: -1 },
} as const;

/** The camera of the game: in front of the stall at eye height, far enough for the whole board. */
export const BALLOON_CAMERA = {
  eye: { x: -0.35, y: 1.95, z: 0 },
  /** Its distance from the board: at least this, more when the screen is narrow. */
  minDistanceM: 5.2,
  /** Half the width that must fit on the screen. */
  halfWidthM: 1.55,
  /** The point it looks at; on a tall screen lower, so the board stands over the buttons. */
  lookAt: { x: 0, y: 1.5, tallY: 0.75, z: -1 },
  /** Screens narrower than this (width over height) count as tall. */
  tallBelowAspect: 1,
  /** How fast the camera goes there and back (per second). */
  smoothing: 4,
  /**
   * A wide, low screen (a phone on its side, stage 19): the panel stands on the right, so the view
   * shifts until the board stands beside it, and down where the brand panel (top left) would be over
   * the top row. Pixels are CSS pixels; the panel's widths and the heights mirror the classes of
   * `BalloonGameHud`.
   */
  side: {
    /** Screens at least this wide (width over height); below it the board stays in the middle. */
    minAspect: 1.3,
    /** Heights between which the panel is the narrow one (20rem to 28rem). */
    lowFromPx: 320,
    lowToPx: 448,
    panelPx: 320,
    narrowPanelPx: 256,
    panelRightPx: 16,
    /** Air between the balloons and what they must not be under, and at the screen's left edge. */
    gapPx: 8,
    /** Where the brand panel ends (`(square)/page.tsx`). */
    header: { rightPx: 277, bottomPx: 128 },
    /** Half a balloon's width and height as drawn (metres). */
    balloonHalfM: { x: 0.15, y: 0.19 },
  },
} as const;

/** The name in bulbs on the front of the awning. */
export const BALLOON_SIGN = {
  sign: {
    text: "BALON",
    dotSpacingM: 0.085,
    dotRadiusM: 0.036,
    color: "#ffd479",
  } satisfies BulbSign,
  board: { center: vec(0, 3.42, 1.02), size: vec(2.7, 0.78, 0.1), color: PALETTE.charcoal },
  trim: { sizeM: 0.06, color: PALETTE.brass },
  bulbLiftM: 0.04,
  /** The low tier (phones) writes the name and its board this many times as large. */
  lowScale: 1.7,
  /** And this much higher there, so the awning does not cut the letters' feet off. */
  lowLiftM: 0.65,
} as const;

/** The bears: the ones that show what can be won, and the places of the ones that were. */
export const BALLOON_BEARS = {
  /** On the counter's ends, looking out. */
  shown: [
    { bear: "white", at: vec(-1.12, 0.93, 0.98), yawDeg: 24, scale: 0.62 },
    { bear: "brown", at: vec(1.16, 0.93, 0.9), yawDeg: -20, scale: 0.58 },
  ],
  /** The visitor's prizes sit on the counter between them, under the balloons. */
  won: {
    places: [vec(0, 0.93, 0.95), vec(-0.5, 0.93, 0.95), vec(0.5, 0.93, 0.95)],
    yawDeg: -6,
    scale: 0.55,
  },
} as const;

/** A bear of boxes (sitting, looking to +z), when its model did not load. */
export function bearBoxes(color: string): readonly BoxPart[] {
  return [
    { size: vec(0.32, 0.34, 0.26), at: vec(0, 0.2, 0), color },
    { size: vec(0.28, 0.26, 0.26), at: vec(0, 0.5, 0.02), color },
    { size: vec(0.12, 0.12, 0.24), at: vec(-0.14, 0.07, 0.2), color },
    { size: vec(0.12, 0.12, 0.24), at: vec(0.14, 0.07, 0.2), color },
  ];
}

export const BEAR_STAND_IN_COLORS = { brown: "#6a4a35", white: "#efe0cf" } as const;

/** The click volume round the stall. */
export const BALLOON_CLICK = { radiusM: 1.7, heightM: 3 } as const;

const YAW = degToRad(BALLOON_STALL.yawDeg);
const COS = Math.cos(YAW);
const SIN = Math.sin(YAW);

/** A point of the stall's frame in the world (written into `out`). */
export function stallPoint(x: number, y: number, z: number, out: Vec3): Vec3 {
  out.x = BALLOON_STALL.x + x * COS + z * SIN;
  out.y = y;
  out.z = BALLOON_STALL.z - x * SIN + z * COS;
  return out;
}

/** A direction or, less the stall's place, a point of the world in the stall's frame. */
export function toStallFrame(x: number, z: number): { x: number; z: number } {
  return { x: x * COS - z * SIN, z: x * SIN + z * COS };
}

function standSpot(): { x: number; z: number; yaw: number } {
  const at = stallPoint(BALLOON_STAND.at.x, 0, BALLOON_STAND.at.z, vec(0, 0, 0));
  const look = stallPoint(BALLOON_STAND.lookAt.x, 0, BALLOON_STAND.lookAt.z, vec(0, 0, 0));
  return { x: at.x, z: at.z, yaw: Math.atan2(look.x - at.x, look.z - at.z) };
}

/** Where the character plays from, in the world (`yaw` in radians). */
export const BALLOON_SPOT = standSpot();

/** The middle of the first column, so the rows are centred on the board. */
export const BALLOON_LEFT_X = (-(BALLOON_RULES.columns - 1) * BALLOON_WALL.columnM) / 2;
