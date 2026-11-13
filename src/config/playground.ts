import { degToRad, type Vec3 } from "@/lib/geometry";

import { PARK_DISTRICT } from "./districts/park";
import type { RectObstacle } from "./world";

/**
 * The playground corner (stage 11): a swing set, a slide, a seesaw and a sandbox. Stage 12A moved it
 * off the square into the park district (docs/adr/0019), a little inside its gate. Plain data, metres, degrees, sRGB hex
 * colours. Every item is placed in the corner's own frame (x across, z towards the camera when the
 * corner's yaw is 0); `playgroundPoint` turns such a point into world coordinates.
 */

export interface PlaygroundItem {
  /** Centre of the item in the corner's frame. */
  at: { x: number; z: number };
  /** Turn of the item about the vertical axis (0: built facing +z). */
  yawDeg: number;
}

/** How far behind the park's gate the corner's middle stands. */
const BEHIND_GATE_M = 12;

/** The corner itself: its centre (behind the park's gate) and its turn (built facing the camera). */
export const PLAYGROUND = {
  center: {
    x: PARK_DISTRICT.gates[0]?.at ?? (PARK_DISTRICT.bounds.minX + PARK_DISTRICT.bounds.maxX) / 2,
    z: PARK_DISTRICT.bounds.minZ + BEHIND_GATE_M,
  },
  yawDeg: 0,
} as const;

/** Colours shared by the playground items. */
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
 * The seats are separate meshes so they can swing (and later carry the character).
 */
export const SWING_SET = {
  item: { at: { x: -2.4, z: -1.4 }, yawDeg: 0 } satisfies PlaygroundItem,
  /** Length of the top beam (x) and its height above the ground. */
  width: 3.4,
  beamHeight: 2.4,
  beamRadius: 0.07,
  /** The feet of each A-frame stand this far in front of and behind the beam. */
  legSpread: 0.9,
  legSize: 0.11,
  /** A cross brace joins the legs of each A-frame at this share of the height, this much thinner. */
  brace: { heightShare: 1 / 3, sizeShare: 0.7 },
  seats: {
    count: 2,
    /** Distance between the two seats (centre to centre, along the beam). */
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

/** Slide: a ladder at the back, a small platform and a chute down towards the front. */
export const SLIDE = {
  item: { at: { x: 2.6, z: -1.2 }, yawDeg: 0 } satisfies PlaygroundItem,
  platform: { height: 1.5, size: 0.9, thickness: 0.08 },
  postSize: 0.09,
  /** Guard rails round the platform's back and sides. */
  rail: { height: 0.55, size: 0.05, frontShare: 0.6 },
  ladder: { width: 0.6, rungs: 5, railSize: 0.07, rungSize: 0.05, run: 0.7 },
  chute: { length: 3, width: 0.6, thickness: 0.05, wallHeight: 0.14, wallThickness: 0.05 },
} as const;

/** Seesaw: a plank on a low fulcrum, a seat and a handle at each end. */
export const SEESAW = {
  item: { at: { x: -1.4, z: 3.2 }, yawDeg: 10 } satisfies PlaygroundItem,
  pivotHeight: 0.45,
  base: { width: 0.36, depth: 0.5 },
  plank: { length: 3.4, width: 0.3, thickness: 0.07 },
  seat: { length: 0.36, lift: 0.04 },
  handle: { height: 0.3, size: 0.05, inset: 0.45, width: 0.26 },
} as const;

/** At rest one end of the seesaw lies on the ground: the plank's tilt (radians). */
export const SEESAW_REST_TILT = Math.asin(SEESAW.pivotHeight / (SEESAW.plank.length / 2));

/** Horizontal run of the slide's chute (its foot lies this far in front of the platform). */
export const SLIDE_CHUTE_RUN = Math.sqrt(SLIDE.chute.length ** 2 - SLIDE.platform.height ** 2);

/** Front-to-back extent of the slide: from the foot of the ladder to the foot of the chute. */
const SLIDE_BACK = SLIDE.platform.size / 2 + SLIDE.ladder.run;
const SLIDE_FRONT = SLIDE.platform.size / 2 + SLIDE_CHUTE_RUN;

/** Sandbox: a low timber frame, the sand and a bucket. */
export const SANDBOX = {
  item: { at: { x: 2.8, z: 3.2 }, yawDeg: -8 } satisfies PlaygroundItem,
  size: 2.6,
  border: { height: 0.26, thickness: 0.16 },
  sandHeight: 0.16,
  bucket: {
    radiusTop: 0.15,
    radiusBottom: 0.11,
    height: 0.22,
    segments: 8,
    at: { x: 0.45, z: -0.35 },
  },
  /** A little heap of sand. */
  heap: { radius: 0.45, height: 0.22, segments: 7, at: { x: -0.4, z: 0.3 } },
} as const;

/** Idle motion: the empty swings sway a little, as if in a breeze (none under reduced motion). */
export const PLAYGROUND_MOTION = {
  /**
   * The breeze: amplitude, speed, phase between the seats, and how fast a seat that was ridden
   * settles back into it (smoothing per second), so it never jumps from the ride's arc.
   */
  swing: { amplitudeDeg: 4, speed: 1.6, phaseStep: 1.9, settlePerS: 1.2 },
} as const;

/**
 * Solid footprints (in each item's frame, centred on the item) for the navigation grid: the
 * character walks round the frames, the slide and the sandbox.
 */
export const PLAYGROUND_SOLIDS = {
  swing: { width: SWING_SET.width + 0.2, depth: SWING_SET.legSpread * 2 + 0.1, offsetZ: 0 },
  slide: {
    width: SLIDE.chute.width + 0.5,
    depth: SLIDE_BACK + SLIDE_FRONT,
    offsetZ: (SLIDE_FRONT - SLIDE_BACK) / 2,
  },
  seesaw: { width: SEESAW.plank.length, depth: SEESAW.base.depth, offsetZ: 0 },
  sandbox: { width: SANDBOX.size, depth: SANDBOX.size, offsetZ: 0 },
} as const;

/** Mesh names of the moving parts (the animation finds them by name). */
export const PLAYGROUND_NAMES = {
  group: "playground",
  swingSeat: (index: number) => `playground:swing-seat:${index}`,
} as const;

/** A point of the corner's frame in world coordinates (on the ground, y = 0). */
export function playgroundPoint(local: { x: number; z: number }): Vec3 {
  const yaw = degToRad(PLAYGROUND.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: PLAYGROUND.center.x + local.x * cos + local.z * sin,
    y: 0,
    z: PLAYGROUND.center.z - local.x * sin + local.z * cos,
  };
}

/** x of each swing seat's pivot along the beam (the seats are centred on the swing set). */
export function swingSeatOffsets(): number[] {
  const { count, spacing } = SWING_SET.seats;
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing);
}

/** World yaw of an item (the corner's turn plus its own). */
export function playgroundYawDeg(item: PlaygroundItem): number {
  return PLAYGROUND.yawDeg + item.yawDeg;
}

/** The playground items as rectangles for the navigation grid (world coordinates). */
export const PLAYGROUND_OBSTACLES: readonly RectObstacle[] = (
  [
    ["swing", SWING_SET.item, PLAYGROUND_SOLIDS.swing],
    ["slide", SLIDE.item, PLAYGROUND_SOLIDS.slide],
    ["seesaw", SEESAW.item, PLAYGROUND_SOLIDS.seesaw],
    ["sandbox", SANDBOX.item, PLAYGROUND_SOLIDS.sandbox],
  ] as const
).map(([id, item, solid]) => {
  const yaw = degToRad(item.yawDeg);
  // The solid's centre lies `offsetZ` in front of the item's centre, in the item's frame.
  const local = {
    x: item.at.x + Math.sin(yaw) * solid.offsetZ,
    z: item.at.z + Math.cos(yaw) * solid.offsetZ,
  };
  return {
    kind: "rect",
    id: `playground:${id}`,
    center: playgroundPoint(local),
    yawDeg: playgroundYawDeg(item),
    width: solid.width,
    depth: solid.depth,
  };
});
