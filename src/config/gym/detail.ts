import { GYM_BUDGET } from "../districts/gym";
import { PALETTE } from "../palette";
import { GYM_COLORS } from "./layout";

/**
 * The gym's level of detail and the finish of its parts (stage 15E', docs/adr/0022): an "iron gym"
 * of matte black steel, chrome, black rubber and accents in brick red and safety orange. Plain
 * data, metres, sRGB hex colours. The builders read the tier's `GymDetail` (`gymDetail`): the full
 * one on the desktop tiers (foliage scale 1), a thinner one on the low tier, so the phone's budget
 * (docs/adr/0019) holds with the same objects and the same draw calls.
 */

export interface GymDetail {
  /** Sides of a thin round part: a bar, a handle, a cable, a rope. */
  thinSides: number;
  /** Sides of a thick round part: a plate, a pulley, a bag, a roller, a tyre. */
  roundSides: number;
  /** Sides of a bumper plate (a plate is the gym's most repeated part). */
  plateSides: number;
  /** Sides and rings of latitude of a ball: a kettlebell, a medicine ball. */
  ballSides: number;
  ballRings: number;
  /** Tiny parts: bolt heads, hole rows, stitched seams, knurl bands, chain links, tread lugs. */
  small: boolean;
  /** Edge of one rubber floor tile (metres). */
  tileM: number;
  /** Lugs round the tractor tyre, and links of the bag's chain. */
  lugs: number;
  chainLinks: number;
  /** Segments of the battle ropes' wave. */
  ropeSegments: number;
}

export const GYM_DETAIL = {
  full: {
    thinSides: 8,
    roundSides: 16,
    plateSides: 10,
    ballSides: 14,
    ballRings: 8,
    small: true,
    tileM: 1,
    lugs: 20,
    chainLinks: 9,
    ropeSegments: 16,
  },
  reduced: {
    thinSides: 6,
    roundSides: 10,
    plateSides: 8,
    ballSides: 8,
    ballRings: 4,
    small: false,
    tileM: 2,
    lugs: 0,
    chainLinks: 0,
    ropeSegments: 8,
  },
} as const satisfies Record<"full" | "reduced", GymDetail>;

/** The foliage scale from which the full detail is built (the desktop tiers, `config/quality.ts`). */
const FULL_DETAIL_SCALE = 1;

/** The detail of a quality tier, from its foliage scale. */
export function gymDetail(foliageScale: number): GymDetail {
  return foliageScale >= FULL_DETAIL_SCALE ? GYM_DETAIL.full : GYM_DETAIL.reduced;
}

/**
 * The gym's triangle cap on the low tier (the other tiers keep to `GYM_BUDGET.triangles.medium`):
 * the reduced detail builds the same objects with fewer sides, the machines load their `.low.glb`
 * files and the spare decor machines are left out. A unit test holds it.
 */
export const GYM_LOW_TRIANGLES = GYM_BUDGET.triangles.low;

/** Finishes: the paint, steel and rubber the parts are made of. */
export const GYM_FINISH = {
  /** Matte black steel frames. */
  paint: GYM_COLORS.black,
  /** The darker steel of base plates, bolts and the inside of box sections. */
  darkSteel: GYM_COLORS.gunmetal,
  /** Polished chrome (bars, handles, pulleys) and brushed steel (hooks, pins, caps). */
  chrome: GYM_COLORS.chrome,
  steel: GYM_COLORS.steel,
  /** Black rubber (floor tiles, plates, grips, dumbbell heads, tyre). */
  rubber: PALETTE.rubberBlack,
  /** A little lighter, for lettering rings and scuffed edges. */
  rubberWorn: "#34383c",
  accentRed: GYM_COLORS.brick,
  accentOrange: GYM_COLORS.safety,
  /** Light varnished wood (lifting platforms, plyo boxes) and the dark edges of the boxes. */
  wood: "#b08a58",
  woodDark: PALETTE.walnut,
  /** Chalk on the bucket's rim. */
  chalk: PALETTE.bone,
  /** The mirror's tone: a warm grey (the blue sky light turns it into dark steel; a cool tone read as a bright blue sign by day). */
  mirror: "#7d786c",
} as const;

/** The base of a post: a steel plate, bolted down with four bolts. */
export const BASE_PLATE = {
  /** Plate edge as a multiple of the post's edge, and its thickness. */
  sizeRatio: 2.2,
  thicknessM: 0.02,
  bolt: { sizeM: 0.03, heightM: 0.012 },
  color: GYM_FINISH.darkSteel,
  boltColor: GYM_FINISH.steel,
  /** A weld bead round the post's foot: a little wider than the post, this high. */
  weld: { growM: 0.012, heightM: 0.02 },
} as const;

/** Holes in an upright (a rack's numbered holes): spacing, size and how deep they look. */
export const HOLE_ROW = {
  pitchM: 0.1,
  sizeM: 0.026,
  depthM: 0.004,
  /** The rows start this far over the ground and stop this far under the top. */
  fromM: 0.35,
  toMarginM: 0.25,
  color: GYM_FINISH.rubber,
} as const;

/** The Olympic-style bar all barbells share (the bench press, the squat and power racks). */
export const OLYMPIC_BAR = {
  lengthM: 2.2,
  shaftRadiusM: 0.02,
  sleeve: { radiusM: 0.027, fromM: 0.72 },
  /** The grip zones: dark knurl bands with chrome gaps, this far from the middle. */
  knurl: { fromM: 0.22, toM: 0.62, bands: 3, bandShare: 0.6, color: GYM_FINISH.darkSteel },
  /** The collar that holds the plates: a black ring with a chrome clamp. */
  collar: { radiusM: 0.04, lengthM: 0.05, clampRadiusM: 0.045, clampLengthM: 0.014 },
  color: GYM_FINISH.chrome,
} as const;

/**
 * A bumper plate: black rubber with a raised lip, a recessed face with a lettering ring in a
 * colour, and a hub with a hole (a ring of geometry, not text). Metres.
 */
export const PLATE = {
  radiusM: 0.22,
  thicknessM: 0.05,
  lipM: 0.018,
  faceDipM: 0.007,
  hubRadiusM: 0.05,
  hubLipM: 0.012,
  holeRadiusM: 0.0285,
  /** The lettering ring: where it lies on the face (as shares of the way from hub to lip). */
  ring: { fromShare: 0.28, toShare: 0.5 },
  color: GYM_FINISH.rubber,
  hubColor: GYM_FINISH.steel,
} as const;

/** The grips on the pull-up bar: orange rubber sleeves where the hands go. */
export const PULLUP_DETAIL = {
  coreRadiusM: 0.05,
  grip: { radiusM: 0.06, fromM: 0.22, toM: 0.56, ringM: 0.012 },
  flange: { sizeM: 0.26, thicknessM: 0.02 },
  gusset: { lengthM: 0.5, thicknessM: 0.03, heightM: 0.5 },
  coreColor: GYM_FINISH.darkSteel,
  gripColor: GYM_FINISH.accentOrange,
  capColor: GYM_FINISH.steel,
} as const;

/** A padded bench: the cushion has a vertical lower part, a bevelled upper part and a seam between. */
export const PAD_DETAIL = {
  /** Share of the thickness that is the vertical lower part. */
  lowerShare: 0.42,
  /** The bevel: how far the top is inset all round. */
  bevelM: 0.03,
  seamM: 0.008,
  seamGrowM: 0.004,
  seamColor: GYM_FINISH.steel,
  /** The steel board under the cushion. */
  boardThicknessM: 0.012,
  boardWidthShare: 0.7,
  boardColor: GYM_FINISH.darkSteel,
  /** The rubber cap on the end of a foot beam. */
  footCap: { lengthM: 0.025, growM: 0.006, color: GYM_FINISH.rubber },
} as const;

/** The safety arms and J-hooks of the racks. */
export const HOOK_DETAIL = {
  /** A J-hook: a back plate on the upright, an arm forwards, a lip up at the end. */
  plateHeightM: 0.2,
  plateThicknessM: 0.012,
  armThicknessM: 0.03,
  lipHeightM: 0.045,
  lipThicknessM: 0.016,
  /** The hook's width as a share of its upright's, and the gap between the bar and the upright's plate. */
  widthShare: 0.8,
  barClearanceM: 0.008,
  color: GYM_FINISH.steel,
  /** A strip of rubber on the arm where the bar rests. */
  linerThicknessM: 0.006,
  linerWidthShare: 0.8,
  linerOverM: 0.02,
  linerColor: GYM_FINISH.accentRed,
  /** Safety arms: a tube with a rubber end. */
  safetyRadiusM: 0.022,
  safetyColor: GYM_FINISH.accentOrange,
} as const;
