import { degToRad, type Vec3 } from "@/lib/geometry";

import { PARK_PADS } from "./layout";

/**
 * The park's play equipment (stage 12C, docs/adr/0019): a swing set, a slide with its climbing
 * tower, monkey bars, a seesaw, two spring riders and a sandbox. Plain data, metres, degrees, sRGB
 * hex colours. Stage 11 made the corner for a child-sized world; the character is drawn 1.3 times
 * life size (about 2.3 m), so the park's equipment is sized against it (`fit.ts`, unit-tested).
 * Every item stands at a place in world coordinates and is turned by its own yaw; `itemPoint` turns
 * a point of an item's own frame (x across, z in front when the yaw is 0) into world coordinates.
 */

export interface ParkItem {
  /** Centre of the item on the ground, in world coordinates. */
  at: { x: number; z: number };
  /** Turn of the item about the vertical axis (0: built facing +z, 90: facing +x). */
  yawDeg: number;
}

/** A point of an item's own frame in world coordinates (`y` is kept). */
export function itemPoint(item: ParkItem, local: { x: number; y?: number; z: number }): Vec3 {
  const yaw = degToRad(item.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: item.at.x + local.x * cos + local.z * sin,
    y: local.y ?? 0,
    z: item.at.z - local.x * sin + local.z * cos,
  };
}

/** Colours shared by the park's equipment. */
export const PLAYGROUND_COLORS = {
  frame: "#3f6fb0",
  frameDark: "#2f5487",
  red: "#d9483b",
  yellow: "#f2b632",
  green: "#5f9a3a",
  wood: "#c48c52",
  chain: "#8c8c8c",
  sand: "#e8d39a",
} as const;

/**
 * Swing set: two A-frames joined by a top beam, the seats hang on chains from pivots on the beam.
 * The seats are separate meshes so they can swing (and carry the character).
 */
export const SWING_SET = {
  item: { at: { x: -119, z: 57 }, yawDeg: 0 } satisfies ParkItem,
  /** Length of the top beam (x) and its height above the ground. */
  width: 4.2,
  beamHeight: 2.4,
  beamRadius: 0.07,
  /** The feet of each A-frame stand this far in front of and behind the beam. */
  legSpread: 0.9,
  legSize: 0.11,
  /** A cross brace joins the legs of each A-frame at this share of the height, this much thinner. */
  brace: { heightShare: 1 / 3, sizeShare: 0.7 },
  seats: {
    count: 3,
    /** Distance between the seats (centre to centre, along the beam). */
    spacing: 1.3,
    width: 0.5,
    depth: 0.24,
    thickness: 0.05,
    /** Height of the seat's top above the ground at rest. */
    height: 0.6,
    /** The two chains of a seat stand this far apart (along the beam). */
    chainSpread: 0.42,
    chainSize: 0.025,
  },
  segments: 6,
} as const;

/** Slide: a ladder at the back, a platform and a chute down towards the front (+z of its frame). */
export const SLIDE = {
  /** Turned a quarter: the ladder is on the west, the chute runs east, side on to the camera. */
  item: { at: { x: -88.5, z: 56 }, yawDeg: 90 } satisfies ParkItem,
  platform: { height: 2.4, size: 1.3, thickness: 0.1 },
  postSize: 0.12,
  /** Guard rails round the platform's back and sides. */
  rail: { height: 0.7, size: 0.06, frontShare: 0.6 },
  ladder: { width: 0.9, rungs: 6, railSize: 0.09, rungSize: 0.06, run: 1.4 },
  chute: { length: 4.6, width: 0.9, thickness: 0.06, wallHeight: 0.18, wallThickness: 0.06 },
} as const;

/** Horizontal run of the slide's chute (its foot lies this far in front of the platform). */
export const SLIDE_CHUTE_RUN = Math.sqrt(SLIDE.chute.length ** 2 - SLIDE.platform.height ** 2);

/** Front-to-back extent of the slide: from the foot of the ladder to the foot of the chute. */
const SLIDE_BACK = SLIDE.platform.size / 2 + SLIDE.ladder.run;
const SLIDE_FRONT = SLIDE.platform.size / 2 + SLIDE_CHUTE_RUN;

/**
 * The climbing tower joined to the slide's platform on its north side: a deck at the platform's
 * height on four posts, a roof, a rope-net ladder up its west face (for show: the slide has the
 * ladder that is used).
 */
export const TOWER = {
  item: { at: { x: -88.5, z: 54.05 }, yawDeg: 0 } satisfies ParkItem,
  size: 2.6,
  platformThickness: 0.12,
  postSize: 0.16,
  rail: { height: 0.8, size: 0.06 },
  /** A pyramid roof: its foot is `clearance` over the deck, `rise` high, `overhang` past the posts. */
  roof: { clearance: 3, rise: 1.2, overhang: 0.4, color: "#c4553b" },
  /** The net: how far it leans out at the foot, its bars across and up, their size. */
  net: { run: 1.6, uprights: 5, rungs: 7, barSize: 0.045, color: "#e8d39a" },
} as const;

/** Monkey bars: two rails on A-frames with rungs across them, a step at the west end. */
export const MONKEY_BARS = {
  item: { at: { x: -103, z: 72 }, yawDeg: 0 } satisfies ParkItem,
  /**
   * Length of the rails (x) and the height of their middle above the ground (the rungs sit on top,
   * `MONKEY_BARS_RUNG_Y`). High enough that a hanging body's feet are well off the mat.
   */
  length: 5.4,
  heightM: 3.15,
  railSize: 0.1,
  /** The rails stand this far either side of the middle line (clear of the hat's brim). */
  railSpread: 0.55,
  rungSize: 0.07,
  rungSpacing: 0.6,
  /** The feet of each A-frame stand this far either side of the middle line. */
  legSpread: 1,
  legSize: 0.14,
  /** The step at the west end: its length (x), width (z), height and how far past the end it starts. */
  step: { length: 1, width: 1.4, height: 0.65, gap: 0.2 },
} as const;

/** Height of the middle of the monkey bars' rungs (they rest on the rails): the hands hold there. */
export const MONKEY_BARS_RUNG_Y =
  MONKEY_BARS.heightM + (MONKEY_BARS.railSize + MONKEY_BARS.rungSize) / 2;

/** Seesaw: a plank on a low fulcrum, a seat and a handle at each end. */
export const SEESAW = {
  item: { at: { x: -119, z: 73.6 }, yawDeg: 0 } satisfies ParkItem,
  pivotHeight: 0.45,
  base: { width: 0.4, depth: 0.6 },
  plank: { length: 3.8, width: 0.5, thickness: 0.1 },
  seat: { length: 0.6, lift: 0.05 },
  handle: { height: 0.35, size: 0.05, inset: 0.75, width: 0.44 },
} as const;

/**
 * At rest one end of the seesaw lies on its pad (the pad's top, not the ground under it): the
 * plank's tilt (radians, +x end up).
 */
export const SEESAW_REST_TILT = Math.asin(
  (SEESAW.pivotHeight - PARK_PADS.lift) / (SEESAW.plank.length / 2),
);

/** A spring rider (for show): a seat on a spring in the shape of a little animal. */
export const SPRING_RIDER = {
  items: [
    { at: { x: -122.2, z: 77.4 }, yawDeg: 25 },
    { at: { x: -116.2, z: 77.9 }, yawDeg: -20 },
  ] satisfies readonly ParkItem[],
  colors: ["#e8943a", "#4aa3a8"],
  base: { radius: 0.3, height: 0.08 },
  spring: { radius: 0.12, height: 0.5, segments: 6 },
  body: { length: 1, width: 0.42, height: 0.42 },
  head: { size: 0.4, forward: 0.62, up: 0.2 },
  ear: { size: 0.12, height: 0.18, spread: 0.12 },
  handle: { width: 0.5, size: 0.04, height: 0.2 },
  /** Radius as a navigation obstacle. */
  solidRadius: 0.55,
} as const;

/** Sandbox: a low timber frame, the sand, a bucket and a heap. */
export const SANDBOX = {
  item: { at: { x: -86.5, z: 74.5 }, yawDeg: 0 } satisfies ParkItem,
  size: 6,
  border: { height: 0.3, thickness: 0.2 },
  sandHeight: 0.2,
  bucket: {
    radiusTop: 0.2,
    radiusBottom: 0.15,
    height: 0.3,
    segments: 8,
    at: { x: 1.2, z: -0.9 },
  },
  /** A heap of sand. */
  heap: { radius: 0.9, height: 0.4, segments: 7, at: { x: -1.3, z: 0.8 } },
} as const;

/** Idle motion: the empty swings sway a little, as if in a breeze (none under reduced motion). */
export const PARK_MOTION = {
  /**
   * The breeze: amplitude, speed, phase between the seats, and how fast a seat that was ridden
   * settles back into it (smoothing per second), so it never jumps from the ride's arc.
   */
  swing: { amplitudeDeg: 4, speed: 1.6, phaseStep: 1.9, settlePerS: 1.2 },
  /**
   * The seesaw ridden: one rock (down and up) takes this long. It starts from its rest tilt and
   * rocks less and less until it swings `ridePeakShare` of that tilt each way (`rideSettlePerS`:
   * how fast), so the low seat stays high enough for the rider's feet. Left empty, it settles to
   * its rest tilt at `settlePerS` (smoothing per second).
   */
  seesaw: { periodS: 3.4, ridePeakShare: 0.55, rideSettlePerS: 1.5, settlePerS: 3 },
} as const;

/**
 * Solid footprints (in each item's frame, centred on the item, `offsetX`/`offsetZ` from its centre)
 * for the navigation grid: the character walks round the frames, the slide, the tower, the
 * bars' feet and the sandbox.
 */
export const PARK_SOLIDS = {
  swing: {
    width: SWING_SET.width + 0.2,
    depth: SWING_SET.legSpread * 2 + 0.1,
    offsetX: 0,
    offsetZ: 0,
  },
  slide: {
    width: SLIDE.chute.width + 0.5,
    depth: SLIDE_BACK + SLIDE_FRONT,
    offsetX: 0,
    offsetZ: (SLIDE_FRONT - SLIDE_BACK) / 2,
  },
  tower: {
    width: TOWER.size + TOWER.net.run,
    depth: TOWER.size,
    offsetX: -TOWER.net.run / 2,
    offsetZ: 0,
  },
  seesaw: { width: SEESAW.plank.length, depth: SEESAW.base.depth, offsetX: 0, offsetZ: 0 },
  sandbox: { width: SANDBOX.size, depth: SANDBOX.size, offsetX: 0, offsetZ: 0 },
  /** The feet of the monkey bars: a post each (radius), and the step (a box). */
  barFoot: { radius: MONKEY_BARS.legSize * 1.5 },
  barStep: {
    width: MONKEY_BARS.step.length,
    depth: MONKEY_BARS.step.width,
    offsetX: -(MONKEY_BARS.length / 2 + MONKEY_BARS.step.gap + MONKEY_BARS.step.length / 2),
    offsetZ: 0,
  },
} as const;

/** Names of the moving parts in the built world (the animation finds them by name). */
export const PARK_NAMES = {
  group: "park",
  swingSeat: (index: number) => `park:swing-seat:${index}`,
  seesawPlank: "park:seesaw-plank",
} as const;

/** x of each swing seat's pivot along the beam (the seats are centred on the swing set). */
export function swingSeatOffsets(): number[] {
  const { count, spacing } = SWING_SET.seats;
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing);
}
