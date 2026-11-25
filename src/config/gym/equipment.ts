import { degToRad } from "@/lib/geometry";

import type { ParkItem } from "../park/equipment";
import { GYM_COLORS } from "./layout";

/**
 * The gym's equipment (stage 12D, docs/adr/0019), raw numbers: the three stations the character
 * uses (a pull-up bar, a bench press with its rack and barbell, a decline bench for sit-ups) and
 * the four it only looks at (parallel bars, a rings frame, a squat rack, a dumbbell rack). Metres,
 * degrees. Every item stands at a place in world coordinates and is turned by its own yaw
 * (`itemPoint` of the park turns a point of the item's own frame into world coordinates). The
 * heights that depend on the drawn character (the bar, the bench) are derived in `fit.ts`.
 */

/** The pull-up station: two posts joined by a bar (x across, +z in front). */
export const PULLUP = {
  /** Where the body hangs at rest; the bar is in front of it by the reach of the hands. */
  item: { at: { x: 5, z: 63 }, yawDeg: 0 } satisfies ParkItem,
  /** The posts stand this far either side of the middle. */
  halfWidth: 1.15,
  postSize: 0.14,
  /** A foot beam under each post, running along z (this long, centred on the post). */
  foot: { length: 1.1, size: 0.12 },
  /**
   * The bar is a square section this thick, with a cap over each post. Thicker than a real bar and
   * dark: from the follow camera a thin light bar vanished against the sand and the sky.
   */
  barSize: 0.11,
  cap: 0.2,
  /** The soles hang this high over the ground when the arms are straight. */
  hangClearanceM: 0.35,
  frameColor: GYM_COLORS.black,
  barColor: GYM_COLORS.gunmetal,
} as const;

/** The barbell the bench press lifts (a moving mesh of its own, `GYM_NAMES.barbell`). */
export const BARBELL = {
  /** Bar length (along the item's lateral axis) and thickness (a square section). */
  length: 2.2,
  barSize: 0.045,
  /** Plates: radius, thickness, their distance from the middle, two each side. */
  plate: { radius: 0.22, thickness: 0.05, offsets: [0.83, 0.89], segments: 14 },
  collar: { size: 0.07, offset: 0.95 },
  barColor: GYM_COLORS.steel,
  plateColor: GYM_COLORS.gunmetal,
  plateRimColor: GYM_COLORS.safety,
} as const;

/** The bench press: a flat bench along z (the head at -z, the hips at z = 0) and a rack behind the head. */
export const BENCH_PRESS = {
  /** The item's frame: +z runs towards the feet, so yaw 90 puts the head in the west. */
  item: { at: { x: 11.3, z: 63 }, yawDeg: 90 } satisfies ParkItem,
  /** The pad: width, thickness and its ends along z. */
  pad: { width: 0.5, thickness: 0.12, from: -1.4, to: 0.85 },
  /** Two supports under it: a post and a cross foot, at these z. */
  support: { size: 0.1, footWidth: 0.72, footSize: 0.08, zs: [-1.15, 0.55] },
  /** The rack: uprights behind the bar, either side, with a foot each and a hook for the bar. */
  rack: {
    behindBarM: 0.12,
    halfWidth: 0.68,
    size: 0.09,
    footLength: 1.05,
    footSize: 0.09,
    /** The uprights reach this far over the bar. */
    overBarM: 0.28,
    hook: { length: 0.14, size: 0.05, below: 0.06 },
  },
  /** Half the depth (across the bench) of its navigation footprint: room for the barbell's plates. */
  solidHalfDepth: 0.95,
  frameColor: GYM_COLORS.gunmetal,
  padColor: GYM_COLORS.cushion,
} as const;

/** The sit-up bench: a decline bench along z with a roller for the feet. */
export const SITUP = {
  item: { at: { x: 16.6, z: 63 }, yawDeg: 90 } satisfies ParkItem,
  /** The pad slopes up towards the feet by this much (so the head is the low end). */
  declineDeg: 16,
  /** The pad's ends along z (measured level, the pad itself is longer by the slope). */
  pad: { width: 0.5, thickness: 0.12, from: -1.3, to: 1.05 },
  /** The head end of the pad stays this far off the ground. */
  headEndClearanceM: 0.28,
  /** The roller over the feet: how far along the pad from the hips, how far above its surface. */
  roller: {
    radius: 0.08,
    length: 0.8,
    segments: 10,
    along: 0.66,
    above: 0.205,
    armSize: 0.06,
    armSpread: 0.4,
  },
  support: { size: 0.1, footWidth: 0.7, footSize: 0.08, zs: [-0.95, 0.65] },
  solidHalfDepth: 0.5,
  frameColor: GYM_COLORS.black,
  padColor: GYM_COLORS.cushion,
  rollerColor: GYM_COLORS.safety,
} as const;

/** The decline in radians, where the builders and the fit need it. */
export const SITUP_DECLINE_RAD = degToRad(SITUP.declineDeg);

/** Parallel bars (for show): two rails on four posts. */
export const PARALLEL_BARS = {
  item: { at: { x: 4.2, z: 58.4 }, yawDeg: 0 } satisfies ParkItem,
  length: 2.4,
  height: 1.3,
  /** The rails stand this far either side of the middle. */
  halfSpread: 0.3,
  railSize: 0.07,
  postSize: 0.09,
  footSize: 0.09,
  footLength: 0.9,
  color: GYM_COLORS.brick,
  railColor: GYM_COLORS.steel,
  /** The end posts stand this far in from the rails' ends. */
  postInset: 0.15,
  essential: true,
} as const;

/** The rings frame (for show): two posts, a beam and two rings on straps. */
export const RINGS_FRAME = {
  item: { at: { x: 8.4, z: 58.4 }, yawDeg: 0 } satisfies ParkItem,
  halfWidth: 1.0,
  height: 3.6,
  postSize: 0.14,
  beamSize: 0.12,
  foot: { length: 1.3, size: 0.12 },
  /** The rings hang this far either side of the middle, on straps down to this height. */
  rings: { spread: 0.38, height: 2.25, radius: 0.12, barSize: 0.025, sides: 6, strapSize: 0.03 },
  frameColor: GYM_COLORS.gunmetal,
  ringColor: GYM_COLORS.safety,
  strapColor: GYM_COLORS.white,
  essential: false,
} as const;

/** The squat rack (for show): two uprights, a top beam, hooks and safety arms, a barbell in the hooks. */
export const SQUAT_RACK = {
  item: { at: { x: 16.7, z: 58.2 }, yawDeg: 0 } satisfies ParkItem,
  halfWidth: 0.9,
  height: 2.5,
  size: 0.12,
  /** The uprights have a foot each running along z. */
  foot: { length: 1.4, size: 0.1 },
  hook: { height: 1.55, length: 0.16, size: 0.06 },
  safety: { height: 0.75, length: 0.7, size: 0.05 },
  frameColor: GYM_COLORS.black,
  barColor: GYM_COLORS.steel,
  barSize: 0.04,
  /** The bar's length and the plates on it (radius, thickness, distance from the middle). */
  barLength: 2.1,
  plate: { radius: 0.2, thickness: 0.05, offset: 0.8, segments: 12 },
  plateColor: GYM_COLORS.gunmetal,
  essential: true,
} as const;

/** The dumbbell rack (for show): two shelves on a frame, a row of dumbbells on each. */
export const DUMBBELL_RACK = {
  item: { at: { x: 18.75, z: 58.2 }, yawDeg: 0 } satisfies ParkItem,
  width: 1.5,
  depth: 0.6,
  /** The shelves' heights and thickness, the frame's post size. */
  shelves: [0.45, 0.95],
  shelfThickness: 0.06,
  /** The frame's posts reach this far over the top dumbbells. */
  overDumbbellsM: 0.1,
  postSize: 0.07,
  dumbbell: { count: 4, handle: { length: 0.3, size: 0.04 }, head: { size: 0.13, length: 0.1 } },
  /** Detail of stage 15E: a lip on each shelf, feet, a back brace and a steel cap on every dumbbell head. */
  detail: {
    lip: { heightM: 0.07, thicknessM: 0.03 },
    lipColor: GYM_COLORS.gunmetal,
    foot: { heightM: 0.05, depthM: 0.09, overhangM: 0.04 },
    cap: { share: 0.55, lengthM: 0.025, color: GYM_COLORS.steel },
  },
  frameColor: GYM_COLORS.black,
  colors: [GYM_COLORS.brick, GYM_COLORS.safety, GYM_COLORS.steel, GYM_COLORS.gunmetal],
  /** Footprint as a navigation obstacle. */
  solid: { width: 1.6, depth: 0.7 },
  essential: false,
} as const;

/** Solid footprints (navigation obstacles) of the equipment and the decor. */
export const GYM_SOLIDS = {
  pullupPost: { radius: 0.22 },
  parallelBars: { width: PARALLEL_BARS.length + 0.3, depth: PARALLEL_BARS.halfSpread * 2 + 0.5 },
  ringsPost: { radius: 0.25 },
  squatRack: { width: SQUAT_RACK.halfWidth * 2 + 0.4, depth: 1.5 },
  lifeguardTower: { width: 2.2, depth: 2.2 },
  showerPost: { radius: 0.3 },
  palm: { radius: 0.3 },
} as const;
