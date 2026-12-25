import { PALETTE } from "../palette";
import { HALF, vec, type BoxPart } from "./parts";

/**
 * The carousel: a turning platform with two rings of horses that rise and fall under a tall striped
 * canopy, in the middle of a round garden with lamps, benches and one opening, to the south. It is
 * the Sketchfab carousel (stage 18, docs/adr/0024, `FAIR_MODELS.carousel`), and the measures here are
 * that model's; the carousel of cylinders and boxes (stage 12F) is drawn to the same measures when
 * the model did not load. World coordinates, metres, sRGB
 * hex colours. Angles measured on the platform: 0 faces +z (south, the camera's side, where the
 * visitor gets on) and positive turns towards +x.
 */

export const CAROUSEL = {
  center: { x: -40, z: 84 },
  platformRadiusM: 4.94,
  platformHeightM: 0.65,
  platformSegments: 18,
  trimHeightM: 0.12,
  trimOverhangM: 0.05,
  /** Horses, and slots to board: one per horse. */
  horseCount: 12,
  /** The rings the horses stand on, by slot in turn: the outer one (white horses), then the inner (black). */
  ringRadiiM: [3.911, 2.408],
  /** The paved apron round the garden (decoration, flat on the ground). */
  apron: { radiusM: 12.2, segments: 32 },
  /** The solid footprint for walkers (the platform and a margin). */
  solidRadiusM: 5.2,
  /** The visitor gets on from this far outside it, in the garden's opening. */
  boardingOffM: 1.1,
  /**
   * The garden round it: a ring of flower beds, benches and lamps between two radii, solid all round
   * but for the opening (`openingDeg` to each side of south). The ring is made solid with circles
   * of `solidM`, `count` of them for a whole turn.
   */
  garden: {
    innerM: 7.2,
    outerM: 9.85,
    openingDeg: 19,
    solidM: 1.35,
    count: 40,
    /**
     * The kiosk under a parasol that closes the ring in the north (part of the model), from the
     * middle of the carousel. A rope on brass posts keeps the ground in front of it free (`queue`,
     * `width` wide, between two distances north of the middle): the parasol would hide whoever
     * stands closer from the camera.
     */
    kiosk: { x: -0.3, z: -8.6, roofRadiusM: 1.5, roofM: 2.9 },
    queue: {
      width: 3,
      fromM: 9.95,
      toM: 11.8,
      postM: 0.08,
      postHeightM: 0.95,
      rope: { y: 0.85, sagM: 0.18, thicknessM: 0.05 },
      colors: { post: PALETTE.brass, rope: PALETTE.oxblood },
    },
    /** Drawn when the garden's model did not load: a low hedge of blocks round the same ring. */
    standIn: { blocks: 24, heightM: 0.7, color: "#5f7a4a" },
  },
  hub: { radiusM: 0.75, heightM: 4, segments: 8 },
  /** Each horse stands on its pole. */
  pole: { beamM: 0.09, color: PALETTE.brass },
  /** Brass bands: on the platform's edge, round the canopy's rim and round the hub column at its foot and its top. */
  trim: {
    edgeRing: { heightM: 0.06, overM: 0.09 },
    rimRing: { heightM: 0.16, overM: 0.1 },
    collar: { radiusOverM: 0.14, heightM: 0.28, footM: 0.25 },
  },
  canopy: {
    /** The canopy's side, from the rim to the finial: how wide it is (metres) at each height. */
    profile: [
      { radiusM: 5.28, y: 5.9 },
      { radiusM: 2.5, y: 6.4 },
      { radiusM: 1.7, y: 6.9 },
      { radiusM: 1.25, y: 7.7 },
      { radiusM: 0.87, y: 8.5 },
      { radiusM: 0.25, y: 9.8 },
    ],
    /** The painted band that hangs under the rim, and the finial on the top. */
    rimBandM: 1.4,
    finial: { radiusM: 0.3, heightM: 1.6, segments: 6 },
    segments: 16,
    /** Scalloped hem: a small downward cone per segment (not built on the low tier). */
    scallops: { count: 16, radiusM: 0.6, heightM: 0.5, segments: 5 },
    colors: { cone: PALETTE.bone, hem: PALETTE.oxblood, apex: PALETTE.brass },
  },
  colors: { platform: PALETTE.walnut, trim: PALETTE.oxblood, hub: PALETTE.warmChrome },
  /**
   * The canopy's bulbs, all in the carousel's one bulb mesh: a ring round the rim (`rimCount`), and
   * one on each of `seams` seams at every height of the canopy's side but the first and the last. The
   * low tier (`foliageScale` below 1) hangs that share of the ring and the seams.
   */
  bulbs: { rimCount: 72, radiusM: 0.12, y: 5.6, rimM: 5.36, seams: 16, seamRadiusM: 0.08 },
  /** Horse: its origin is on the pole's axis at the level of the saddle's seat; +z is forward. */
  horse: {
    seatM: 0.9,
    /** The saddle is this far behind the pole. */
    seatZ: -0.24,
    bodyLengthM: 1.35,
    bodyWidthM: 0.5,
    bodyHeightM: 0.55,
    legM: 0.12,
    legHeightM: 0.42,
    neckLengthM: 0.55,
    neckM: 0.28,
    headLengthM: 0.55,
    headM: 0.24,
    earM: 0.07,
    tailM: 0.1,
    saddleM: 0.06,
    colors: { saddle: "#7a1f1f", mane: "#3a2a1c", leg: "#ffffff", body: "#ffffff" },
    /** Instance tints, one per horse (cycled): real coats (chestnut, black, bone white, dapple grey, bay, dun). */
    tints: [
      "#8b4a2b",
      "#2e2e31",
      "#e8e4da",
      "#9aa0a6",
      "#6b4226",
      "#b79a6a",
      "#7a3b22",
      "#45484c",
      "#cfd2d4",
      "#4a3222",
      "#c9a15a",
      "#5c3a28",
    ],
  },
  /** Horses stand this far over the platform's top at their lowest and rise by `bob.amplitudeM * 2`. */
  horseBaseM: 0.12,
  bob: { amplitudeM: 0.3, cyclesPerTurn: 4 },
  motion: {
    idlePeriodS: 20,
    runPeriodS: 12,
    /** Bringing the rider's horse back to the entrance: the ride's own speed, forward only. */
    stopCruiseRadS: (Math.PI * 2) / 12,
    accelRadS2: 0.4,
    decelRadS2: 0.4,
  },
} as const;

/** The bulbs of the canopy: its rim ring and the strings up its seams. */
export function carouselBulbCounts(foliageScale: number): {
  rim: number;
  perSeam: number;
  seams: number;
  total: number;
} {
  const { bulbs, canopy } = CAROUSEL;
  const rim = Math.max(CAROUSEL.horseCount, Math.round(bulbs.rimCount * foliageScale));
  const seams = Math.round(bulbs.seams * foliageScale);
  const perSeam = canopy.profile.length - 2;
  return { rim, perSeam, seams, total: rim + perSeam * seams };
}

/** The radius of the ring the horse of `slot` stands on. */
export function horseRingM(slot: number): number {
  const { ringRadiiM } = CAROUSEL;
  return ringRadiiM[slot % ringRadiiM.length] ?? ringRadiiM[0];
}

/** How far the horse's neck leans forward, its head dips and its tail hangs back (radians). */
const HORSE_TILT = { neck: 0.5, head: 0.5, tail: 0.5 } as const;

/**
 * The horse as boxes (its origin is on the ring at the level of the platform top; +z is the way it
 * goes): a body with a saddle at the seat's height, a neck with a mane, a head with ears, four
 * legs and a tail. The coat parts are white: the instance colour shows through.
 */
function horseBoxes(): BoxPart[] {
  const { horse } = CAROUSEL;
  const { colors, seatM, bodyLengthM, bodyWidthM, bodyHeightM, legM, legHeightM } = horse;
  const bodyTop = seatM - horse.saddleM;
  const bodyY = bodyTop - bodyHeightM * HALF;
  const bodyZ = horse.seatZ;
  const neckLength = horse.neckLengthM * 1.3;
  const neck = vec(0, bodyTop + horse.neckLengthM * 0.4, bodyLengthM * HALF - 0.1);
  const head = vec(0, neck.y + horse.neckLengthM * 0.7, neck.z + horse.neckLengthM * 0.55);
  const boxes: BoxPart[] = [
    {
      size: vec(bodyWidthM, bodyHeightM, bodyLengthM),
      at: vec(0, bodyY, bodyZ),
      color: colors.body,
    },
    {
      size: vec(bodyWidthM + 0.04, horse.saddleM, bodyLengthM * 0.4),
      at: vec(0, seatM - horse.saddleM * HALF, bodyZ - 0.05),
      color: colors.saddle,
    },
    {
      size: vec(horse.neckM, neckLength, horse.neckM),
      at: neck,
      turn: vec(HORSE_TILT.neck, 0, 0),
      color: colors.body,
    },
    {
      size: vec(horse.headM, horse.headM, horse.headLengthM),
      at: head,
      turn: vec(HORSE_TILT.head, 0, 0),
      color: colors.body,
    },
    {
      size: vec(horse.earM, horse.neckLengthM * 1.2, horse.earM * 2),
      at: vec(0, neck.y + 0.06, neck.z - horse.neckM * 0.6),
      turn: vec(HORSE_TILT.neck, 0, 0),
      color: colors.mane,
    },
    {
      size: vec(horse.tailM, horse.neckLengthM, horse.tailM),
      at: vec(0, bodyY - 0.1, bodyZ - bodyLengthM * HALF - 0.12),
      turn: vec(HORSE_TILT.tail, 0, 0),
      color: colors.mane,
    },
  ];
  for (const side of [-1, 1]) {
    boxes.push({
      size: vec(horse.earM, horse.earM * 2, horse.earM),
      at: vec(side * horse.headM * 0.35, head.y + horse.headM * 0.85, head.z - 0.15),
      color: colors.body,
    });
    for (const end of [-1, 1]) {
      boxes.push({
        size: vec(legM, legHeightM, legM),
        at: vec(
          side * (bodyWidthM * HALF - legM * HALF),
          bodyY - bodyHeightM * HALF - legHeightM * HALF + legM,
          bodyZ + end * (bodyLengthM * HALF - legM),
        ),
        color: colors.leg,
      });
    }
  }
  return boxes;
}

export const HORSE_BOXES: readonly BoxPart[] = horseBoxes();
