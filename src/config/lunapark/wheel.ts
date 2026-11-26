import { PALETTE } from "../palette";
import { HALF, vec, type BeamPart, type BoxPart } from "./parts";

/**
 * The ferris wheel (stage 12F, docs/adr/0019 and 0020): a steel lattice wheel on chrome legs with
 * open painted cabins (maroon, navy, bone, forest) that hang from its rim and stay upright. Its
 * frame, hub and legs are drawn with the shiny metal material (stage 15E'; brass collars and caps). The wheel stands in the x-y plane, so it shows its face to the
 * camera (which looks north, -z). World coordinates, metres, sRGB hex colours. Angles measured on
 * the wheel: 0 is the bottom, positive turns towards +x (the cabin at the bottom goes up on the
 * east side).
 */

export const WHEEL = {
  center: { x: -56, z: 64 },
  hubY: 14,
  radiusM: 11.5,
  /** Cabins on the rim, and slots to board: one per cabin. */
  cabinCount: 12,
  /** The two rims stand this far either side of the cabins' plane. */
  rimOffsetZ: 1.1,
  rimSegments: 24,
  rimBeamM: 0.26,
  spokeBeamM: 0.13,
  crossBeamM: 0.12,
  hubSizeM: 1.3,
  /** The cross lattice between the spokes, at these shares of the radius (not built on the low tier). */
  latticeRadii: [0.5, 0.78],
  latticeBeamM: 0.08,
  /** A string of bulbs along each spoke's front face (from this share of the radius out to the rim, evenly) and a ring on the hub. */
  spokeBulbs: { perSpoke: 5, fromShare: 0.2, toShare: 0.92, hubRing: 12, hubRingRadiusM: 1.15 },
  colors: {
    frame: PALETTE.warmChrome,
    frameShade: PALETTE.warmSteel,
    /** The thin cross lattice between the spokes. */
    lattice: PALETTE.bone,
    /** The hub's painted drum, its brass end caps and the brass clamps on the rim and the legs. */
    hub: PALETTE.oxblood,
    brass: PALETTE.brass,
    axle: PALETTE.gunmetal,
    leg: PALETTE.warmChrome,
    /** The painted steel foot plate under each leg. */
    foot: PALETTE.navy,
  },
  /** Brass: a clamp on each rim where a cabin hangs (both rims), collars on the legs, the hub's caps. */
  trim: {
    clampM: 0.4,
    /** A leg's collar sits at these shares of its length from the axle (a ring: slightly wider than the leg). */
    collarShares: [0.04, 0.5],
    collarM: 0.58,
    collarLengthM: 0.3,
    capLengthM: 0.16,
    capOverM: 0.34,
    /** A foot plate under each leg, and a tie beam between the two legs of a side. */
    footM: 1.0,
    footHeightM: 0.12,
    tieShare: 0.55,
    tieBeamM: 0.2,
  },
  /** The four legs: from the axle ends down to the ground, splayed along z (and a little along x). */
  legs: { groundDx: 2.4, groundDz: 6.2, axleDz: 1.5, beamM: 0.42, solidRadiusM: 0.4 },
  axle: { lengthM: 3.4, beamM: 0.5 },
  /** The low loading platform in front of the lowest cabin (on the camera's side). */
  platform: {
    width: 5,
    depth: 2,
    /** The lowest cabin's floor is this high: the platform meets it (hub height - radius - hang + floor). */
    height: 0.42,
    offsetZ: 1.9,
    color: "#9b6a45",
    trim: PALETTE.oxblood,
    trimM: 0.08,
    trimOverhangM: 0.1,
  },
  /** The lower part of the wheel, where cabins pass at head height: closed off for walkers. */
  lowerSolid: { halfWidth: 7.8, depth: 2.4 },
  /**
   * Bulbs along both rims (`rimPerSide` on each, the low tier hangs the share `foliageScale` of them),
   * on the front spokes (`spokeBulbs`) and on the hub. They all merge into the wheel's one bulb mesh.
   */
  bulbs: { rimPerSide: 96, radiusM: 0.11, spokeRadiusM: 0.09, hubRadiusM: 0.3 },
  /** Cabin: open, with half walls, a roof and a bench; its origin is the hook on the rim, the body hangs below. */
  cabin: {
    hangM: 2.2,
    width: 1.9,
    depth: 1.6,
    floorM: 0.12,
    wallHeightM: 0.95,
    wallM: 0.1,
    benchHeightM: 0.45,
    benchDepthM: 0.5,
    /** The bench sits against the back (north) wall; the rider faces south. */
    benchZ: -0.7,
    roofM: 0.16,
    roofOverhangM: 0.18,
    roofHeightM: 0.35,
    hookBeamM: 0.08,
    colors: {
      floor: "#ffffff",
      wall: "#ffffff",
      roof: PALETTE.warmWhite,
      bench: PALETTE.bone,
      hook: PALETTE.steel,
    },
    /** Instance tints, one per cabin (cycled). */
    tints: [
      PALETTE.oxblood,
      PALETTE.navy,
      PALETTE.bone,
      PALETTE.forest,
      PALETTE.brick,
      PALETTE.charcoal,
      PALETTE.brass,
      PALETTE.cobalt,
      PALETTE.walnut,
      PALETTE.olive,
      PALETTE.gunmetal,
      PALETTE.leather,
    ],
  },
  /** Motion (radians per second are derived from the periods; see `three/rides/rideMotion.ts`). */
  motion: {
    idlePeriodS: 90,
    runPeriodS: 48,
    /** Bringing the rider's cabin back down, forward only: faster than the ride so the worst stop is ~16 s. */
    stopCruiseRadS: 0.45,
    accelRadS2: 0.2,
    decelRadS2: 0.2,
  },
} as const;

/**
 * How many bulbs the wheel carries (every one of them is a part of the wheel's one bulb mesh, so a
 * bulb costs triangles, never a draw call): on both rims, on the front spokes and on the hub. The low
 * tier (`foliageScale` below 1) hangs that share of the rim and spoke bulbs.
 */
export function wheelBulbCounts(foliageScale: number): {
  rimPerSide: number;
  perSpoke: number;
  hub: number;
  total: number;
} {
  const { bulbs, spokeBulbs, cabinCount } = WHEEL;
  const rimPerSide = Math.max(cabinCount, Math.round(bulbs.rimPerSide * foliageScale));
  const perSpoke = Math.max(2, Math.round(spokeBulbs.perSpoke * foliageScale));
  const hub = spokeBulbs.hubRing + 1;
  return {
    rimPerSide,
    perSpoke,
    hub,
    total: rimPerSide * 2 + perSpoke * cabinCount + hub,
  };
}

/** Where the cabin's seat is relative to its hook: straight below, on the bench. */
export const WHEEL_SEAT = {
  y: -WHEEL.cabin.hangM + WHEEL.cabin.floorM + WHEEL.cabin.benchHeightM,
  z: WHEEL.cabin.benchZ + WHEEL.cabin.benchDepthM / 2,
} as const;

/**
 * The cabin as boxes and beams (its origin is the hook; the body hangs below it): a floor, a back
 * wall and two side walls of half height, a low rail across the front, a bench against the back
 * wall, four posts under a roof and two hangers up to the hook. The tinted parts are white: the
 * instance colour shows through.
 */
const CABIN_FLOOR_Y = -WHEEL.cabin.hangM;
const CABIN_ROOF_TOP = -WHEEL.cabin.hookBeamM * 2;

function cabinBoxes(): BoxPart[] {
  const { width, depth, floorM, wallHeightM, wallM, benchDepthM, benchHeightM, colors } =
    WHEEL.cabin;
  const wallY = CABIN_FLOOR_Y + floorM + wallHeightM * HALF;
  const railHeight = wallHeightM * HALF;
  const postBottom = CABIN_FLOOR_Y + floorM + wallHeightM;
  const postTop = CABIN_ROOF_TOP - WHEEL.cabin.roofM;
  const boxes: BoxPart[] = [
    {
      size: vec(width, floorM, depth),
      at: vec(0, CABIN_FLOOR_Y + floorM * HALF, 0),
      color: colors.floor,
    },
    {
      size: vec(width, wallHeightM, wallM),
      at: vec(0, wallY, -depth * HALF + wallM * HALF),
      color: colors.wall,
    },
    {
      size: vec(width, railHeight, wallM),
      at: vec(0, CABIN_FLOOR_Y + floorM + railHeight * HALF, depth * HALF - wallM * HALF),
      color: colors.wall,
    },
    {
      size: vec(width - wallM * 2, wallM, benchDepthM),
      at: vec(
        0,
        CABIN_FLOOR_Y + floorM + benchHeightM - wallM * HALF,
        WHEEL.cabin.benchZ + benchDepthM * HALF,
      ),
      color: colors.bench,
    },
    {
      size: vec(
        width + WHEEL.cabin.roofOverhangM * 2,
        WHEEL.cabin.roofM,
        depth + WHEEL.cabin.roofOverhangM * 2,
      ),
      at: vec(0, CABIN_ROOF_TOP - WHEEL.cabin.roofM * HALF, 0),
      color: colors.roof,
    },
  ];
  for (const side of [-1, 1]) {
    boxes.push({
      size: vec(wallM, wallHeightM, depth),
      at: vec(side * (width * HALF - wallM * HALF), wallY, 0),
      color: colors.wall,
    });
    for (const end of [-1, 1]) {
      boxes.push({
        size: vec(wallM, postTop - postBottom, wallM),
        at: vec(
          side * (width * HALF - wallM * HALF),
          (postTop + postBottom) * HALF,
          end * (depth * HALF - wallM * HALF),
        ),
        color: colors.wall,
      });
    }
  }
  return boxes;
}

function cabinBeams(): BeamPart[] {
  const { width, roofOverhangM, hookBeamM, colors } = WHEEL.cabin;
  return [-1, 1].map((side) => ({
    from: vec(side * (width * HALF - roofOverhangM), CABIN_ROOF_TOP, 0),
    to: vec(0, 0, 0),
    size: hookBeamM,
    color: colors.hook,
  }));
}

export const CABIN_BOXES: readonly BoxPart[] = cabinBoxes();
export const CABIN_BEAMS: readonly BeamPart[] = cabinBeams();
