import { degToRad } from "@/lib/geometry";

import type { ParkItem } from "../park/equipment";
import { GYM_COLORS } from "./layout";

/**
 * The gym's equipment (stage 12D, docs/adr/0019), raw numbers: the first stations the character
 * used (a pull-up bar, a bench press with its rack and barbell, a decline bench for sit-ups) and
 * the rings frame it only looks at (stage 16 swapped the parallel bars, the squat rack and the
 * dumbbell rack for baked models: `machines.ts`). Metres,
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

/** The bench press's place (the baked weight bench stands on it since stage 16C; its fit is in `fit.ts`). */
export const BENCH_PRESS = {
  /** The item's frame: +z runs towards the feet, so yaw 90 puts the head in the west. */
  item: { at: { x: 11.3, z: 63 }, yawDeg: 90 } satisfies ParkItem,
  /** Half the depth (across the bench) of its navigation footprint: room for the barbell's plates. */
  solidHalfDepth: 0.95,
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

/**
 * A hex rubber dumbbell (the free dumbbells of the stations, stage 16D): a chrome handle with a band
 * of dark knurl and a hexagonal head at each end, growing with the weight from the `from` to the
 * `to` size, a chrome end cap on each head.
 */
export const HEX_DUMBBELL = {
  handle: { length: 0.3, radius: 0.0175, knurlShare: 0.7, knurlColor: GYM_COLORS.gunmetal },
  head: { sizeFrom: 0.1, sizeTo: 0.15, lengthFrom: 0.07, lengthTo: 0.1 },
  cap: { share: 0.55 },
  /** The band on the free dumbbells' heads (the racks' have one per tray). */
  markColor: GYM_COLORS.safety,
} as const;

/**
 * The EZ bar of the EZ curl (stage 16D, a moving part): a chrome bar along x, cambered in its grip
 * (the `camber` points: along the bar, and how far the bar is bent forwards there), with a sleeve,
 * a small iron plate and a collar at each end. Metres.
 */
export const EZ_BAR = {
  radiusM: 0.014,
  camber: [
    { x: 0, z: 0.035 },
    { x: 0.12, z: 0 },
    { x: 0.26, z: 0.04 },
    { x: 0.4, z: 0 },
  ] as readonly { x: number; z: number }[],
  sleeve: { fromM: 0.4, toM: 0.62, radiusM: 0.024 },
  plate: { atM: 0.5, radiusM: 0.12, thicknessM: 0.03 },
  collar: { atM: 0.45, radiusM: 0.034, lengthM: 0.03 },
  color: GYM_COLORS.chrome,
  plateColor: GYM_COLORS.gunmetal,
  collarColor: GYM_COLORS.black,
} as const;

/** The EZ bar's stand (stage 16D): two posts on a foot with a hook each, black steel. */
export const EZ_STAND = {
  postSizeM: 0.05,
  footM: { length: 0.42, size: 0.05 },
  halfWidthM: 0.32,
  hook: { reachM: 0.07, sizeM: 0.03 },
  color: GYM_COLORS.black,
  hookColor: GYM_COLORS.steel,
} as const;

/** Solid footprints (navigation obstacles) of the equipment and the decor. */
export const GYM_SOLIDS = {
  pullupPost: { radius: 0.22 },
  ringsPost: { radius: 0.25 },
  lifeguardTower: { width: 2.2, depth: 2.2 },
  showerPost: { radius: 0.3 },
  palm: { radius: 0.3 },
} as const;
