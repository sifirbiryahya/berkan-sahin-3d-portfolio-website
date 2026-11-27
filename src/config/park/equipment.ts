import { degToRad, type Vec3 } from "@/lib/geometry";

import { CHARACTER } from "../character";
import { hangFeetHeightM } from "./fit";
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

/**
 * Colours shared by the park's equipment (stage 15E': painted steel in navy and forest green,
 * oxblood seats and stainless steel; no pink or purple, nothing pastel).
 */
export const PLAYGROUND_COLORS = {
  frame: "#1f3354",
  frameDark: "#16253d",
  red: "#7a1f1c",
  brass: "#b08d57",
  green: "#2f4a35",
  wood: "#7a5230",
  chain: "#a6adb4",
  sand: "#e8d39a",
  /** Brushed stainless steel: the rails, the rungs, the chute (on the `metal` material). */
  steel: "#d3d8dc",
} as const;

/**
 * The small hardware that makes the equipment read as built, not modelled (stage 15E'): bolt heads
 * (a hexagonal head `radius` wide and `height` proud of the metal) and the links of the swing
 * chains (a link is a little ring seen from the side: `length` along the chain, `width` across,
 * `thickness` of its bar; the links stand `pitch` apart, every second one turned a quarter). The
 * low quality tier leaves the bolts out and uses fewer, longer links (`lowPitchScale`).
 */
export const PLAYGROUND_DETAIL = {
  bolt: { radius: 0.034, height: 0.024, sides: 6, color: "#b9bfc5" },
  chain: {
    length: 0.075,
    width: 0.045,
    thickness: 0.016,
    pitch: 0.062,
    lowPitchScale: 2,
    color: "#a6adb4",
  },
  /** Sides of a round rail or rung. */
  tubeSides: 8,
  /** Heights (metres under the platform's or the deck's top) of the two bolts through each post of the slide and of the tower. */
  postBolts: { slide: [-0.18, -0.4], tower: [-0.2, -0.45] },
} as const;

/** What the quality tier changes about the equipment's hardware (`foliageScale` below 1 is the low tier). */
export interface PlaygroundDetail {
  /** Draw the bolt heads. */
  bolts: boolean;
  /** How much further apart the chain links stand. */
  chainPitchScale: number;
}

export function playgroundDetail(foliageScale: number): PlaygroundDetail {
  const full = foliageScale >= 1;
  return { bolts: full, chainPitchScale: full ? 1 : PLAYGROUND_DETAIL.chain.lowPitchScale };
}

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
  },
  segments: 6,
  /**
   * The steel plate where the legs of an A-frame meet under the beam, in leg sizes: its width,
   * height and depth, how far its top is under the beam, and two bolts through it on each face
   * (their heights from its middle and how far they stand from the leg's axis).
   */
  plate: {
    width: 1.5,
    height: 2.4,
    depth: 1.6,
    drop: 0.9,
    boltRows: [-0.5, 0.5],
    boltOffset: 0.75,
    boltRise: 1.4,
  },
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
  roof: { clearance: 3, rise: 1.2, overhang: 0.4, color: "#6b211d" },
  /** The net: how far it leans out at the foot, its bars across and up, their size. */
  net: { run: 1.6, uprights: 5, rungs: 7, barSize: 0.045, color: "#a89a72" },
} as const;

/** Height of the rails' middle, and the sizes of a rail and a rung (the rungs sit on the rails). */
const BARS_HEIGHT_M = 3.15;
const BARS_RAIL_SIZE_M = 0.1;
const BARS_RUNG_SIZE_M = 0.07;

/** Height of the middle of the monkey bars' rungs (they rest on the rails): the hands hold there. */
export const MONKEY_BARS_RUNG_Y = BARS_HEIGHT_M + (BARS_RAIL_SIZE_M + BARS_RUNG_SIZE_M) / 2;

const HANG_ARMS = CHARACTER.pose.postures.hang;

/** How far above the ground the feet hang from the bars (the hands hold the rungs): the step's top is this high. */
export const HANG_FEET_HEIGHT_M = hangFeetHeightM(
  MONKEY_BARS_RUNG_Y,
  HANG_ARMS.upperArmDeg,
  HANG_ARMS.forearmDeg,
);

/** Monkey bars: two rails on A-frames with rungs across them, a step at the west end. */
export const MONKEY_BARS = {
  item: { at: { x: -103, z: 72 }, yawDeg: 0 } satisfies ParkItem,
  /**
   * Length of the rails (x) and the height of their middle above the ground (the rungs sit on top,
   * `MONKEY_BARS_RUNG_Y`). High enough that a hanging body's feet are well off the mat.
   */
  length: 5.4,
  heightM: BARS_HEIGHT_M,
  railSize: BARS_RAIL_SIZE_M,
  /** The rails stand this far either side of the middle line (clear of the hat's brim). */
  railSpread: 0.55,
  rungSize: BARS_RUNG_SIZE_M,
  rungSpacing: 0.6,
  /** The feet of each A-frame stand this far either side of the middle line. */
  legSpread: 1,
  legSize: 0.14,
  /** The two bolts through each rail and leg top stand this far (in leg sizes) either side of the leg's axis. */
  boltSpread: 0.35,
  /**
   * The step at the west end: its length (x), width (z), height and how far past the end it starts.
   * Its top is as high as the hanging body's soles (`HANG_FEET_HEIGHT_M`), so the hands that reach
   * for the first rung from the step find it where the hang holds them.
   */
  step: { length: 1, width: 1.4, height: HANG_FEET_HEIGHT_M, gap: 0.2 },
} as const;

/** Seesaw: a plank on a low fulcrum, a seat and a handle at each end. */
export const SEESAW = {
  item: { at: { x: -119, z: 73.6 }, yawDeg: 0 } satisfies ParkItem,
  pivotHeight: 0.45,
  base: { width: 0.4, depth: 0.6 },
  /** The pin the plank turns on: a tube across the base's top (this far under the pivot, this far out past the base, this thick). */
  pin: { drop: 0.04, overhang: 0.03, radius: 0.035 },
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
  colors: ["#8e2b22", "#1f3354"],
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
  /** The lamp heads: one merged mesh on the glowing glass material (stage 15 QA). */
  glass: "park:glass",
  swingSeat: (index: number) => `park:swing-seat:${index}`,
  seesawPlank: "park:seesaw-plank",
} as const;

/** x of each swing seat's pivot along the beam (the seats are centred on the swing set). */
export function swingSeatOffsets(): number[] {
  const { count, spacing } = SWING_SET.seats;
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing);
}
