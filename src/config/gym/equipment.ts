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
  /** A cap over each post (the bar itself is drawn from `PULLUP_DETAIL`, thick and dark enough to read from the follow camera). */
  cap: 0.2,
  /** The soles hang this high over the ground when the arms are straight. */
  hangClearanceM: 0.35,
  frameColor: GYM_COLORS.black,
} as const;

/** The barbell the bench press lifts (a moving mesh of its own, `GYM_NAMES.barbell`). */
export const BARBELL = {
  /**
   * Two bumper plates each side (their centres' distance from the middle, outwards of the hands, so
   * the lifter's arms stay clear of them) and the collar that holds them. The bar and the plates
   * themselves are `OLYMPIC_BAR` and `PLATE` of `detail.ts`.
   */
  plateOffsets: [0.9, 0.96] as readonly number[],
  collarOffset: 1.03,
  /** The inner plate's lettering ring is orange, the outer one's red. */
  ringColors: [GYM_COLORS.safety, GYM_COLORS.brick] as readonly string[],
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
    /**
     * The uprights stand this far behind the bar, past the lifter's head: nearer, they hid the
     * lifter's arms from the follow camera. The J-hooks reach forward from them to the bar.
     */
    behindBarM: 0.34,
    halfWidth: 0.68,
    size: 0.09,
    footLength: 1.05,
    footSize: 0.09,
    /** The uprights reach this far over the bar. */
    overBarM: 0.28,
    /** The safety arms stand this far under the bar's lowest point, and reach forward this far. */
    safetyBelowM: 0.07,
    safetyLengthM: 0.5,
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
    /** A band of dark rubber at each end of the roller. */
    cap: { lengthM: 0.05, color: GYM_COLORS.black },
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
  item: { at: { x: 8.4, z: 60.3 }, yawDeg: 0 } satisfies ParkItem,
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
  hook: { height: 1.55, length: 0.16 },
  safety: { height: 0.75, length: 0.7 },
  frameColor: GYM_COLORS.black,
  /** The plates on the bar (their centres' distance from the middle), outside the uprights. */
  plateOffsets: [1.0, 1.055] as readonly number[],
  essential: true,
} as const;

/**
 * The dumbbell rack: two shelves on a frame, ten pairs of hex rubber dumbbells on each (a pair is
 * a left and a right one, so a shelf holds ten dumbbells side by side, their handles pointing at the
 * visitor). They grow with the weight: a hex head's width and length go from the `from` to the `to`
 * value along the row, the handle is chrome with a band of dark knurl.
 */
export const DUMBBELL_RACK = {
  item: { at: { x: 18.85, z: 58.2 }, yawDeg: 0 } satisfies ParkItem,
  width: 1.8,
  depth: 0.62,
  /** The shelves' heights and thickness, the frame's post size. */
  shelves: [0.42, 0.9],
  shelfThickness: 0.05,
  /** The frame's posts reach this far over the top dumbbells. */
  overDumbbellsM: 0.12,
  postSize: 0.07,
  dumbbell: {
    perShelf: 10,
    /** The handle: its length and radius, and the dark knurl round its middle (a share of its half length). */
    handle: { length: 0.3, radius: 0.0175, knurlShare: 0.7, knurlColor: GYM_COLORS.gunmetal },
    /** Across the flats of a hex head, and its length along the handle, from the lightest to the heaviest. */
    head: { sizeFrom: 0.1, sizeTo: 0.15, lengthFrom: 0.07, lengthTo: 0.1 },
    /** The gap between neighbours (the head's width aside), a chrome end cap and a chamfer. */
    gapM: 0.03,
    cap: { share: 0.55, lengthM: 0.012 },
    /** Every fifth pair has a band of colour round its heads (a weight marker). */
    markEvery: 5,
    markColors: [GYM_COLORS.safety, GYM_COLORS.brick] as readonly string[],
  },
  /** A lip on each shelf, feet and a back brace. */
  detail: {
    lip: { heightM: 0.07, thicknessM: 0.03 },
    lipColor: GYM_COLORS.gunmetal,
    foot: { heightM: 0.05, depthM: 0.09, overhangM: 0.04 },
  },
  frameColor: GYM_COLORS.black,
  /** Footprint as a navigation obstacle. */
  solid: { width: 1.9, depth: 0.7 },
  essential: true,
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
