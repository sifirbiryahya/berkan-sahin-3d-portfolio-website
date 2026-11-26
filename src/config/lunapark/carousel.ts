import { PALETTE } from "../palette";
import { HALF, vec, type BoxPart } from "./parts";

/**
 * The carousel (stage 12F, docs/adr/0019 and 0020): a turning platform with a ring of horses that
 * rise and fall, brass poles and a conical canopy of bone and oxblood stripes with a scalloped edge.
 * The poles, the hub column, the rings and the finial are brass and chrome, drawn with the shiny
 * metal material (stage 15E'). World coordinates, metres, sRGB
 * hex colours. Angles measured on the platform: 0 faces +z (south, the camera's side, where the
 * visitor gets on) and positive turns towards +x.
 */

export const CAROUSEL = {
  center: { x: -40, z: 80 },
  platformRadiusM: 6,
  platformHeightM: 0.5,
  platformSegments: 18,
  trimHeightM: 0.12,
  trimOverhangM: 0.05,
  /** Horses on one ring, and slots to board: one per horse. */
  horseCount: 12,
  ringRadiusM: 4.6,
  /** The paved apron round the carousel (decoration, flat on the ground). */
  apron: { radiusM: 9.2, segments: 20, color: "#e9d6a6" },
  /** The solid footprint for walkers (the platform and a margin). */
  solidRadiusM: 6.3,
  hub: { radiusM: 0.55, heightM: 4.8, segments: 8 },
  /** A pole stands `aheadM` in front of each horse's seat (along the way it goes), where the hands hold on. */
  pole: { beamM: 0.09, color: PALETTE.brass, aheadM: 0.42 },
  /** Brass bands: on the platform's edge, round the canopy's rim and round the hub column at its foot and its top. */
  trim: {
    edgeRing: { heightM: 0.06, overM: 0.09 },
    rimRing: { heightM: 0.16, overM: 0.1 },
    collar: { radiusOverM: 0.14, heightM: 0.28, footM: 0.25 },
  },
  canopy: {
    rimY: 5,
    /** The band under the cone's rim, and the finial on its apex. */
    rimBandM: 0.35,
    finial: { radiusM: 0.3, heightM: 0.8, segments: 6 },
    apexY: 7.6,
    radiusM: 6.5,
    segments: 16,
    /** Scalloped hem: a small downward cone per segment (not built on the low tier). */
    scallops: { count: 16, radiusM: 0.78, heightM: 0.7, segments: 5 },
    colors: { cone: PALETTE.bone, hem: PALETTE.oxblood, apex: PALETTE.brass },
  },
  colors: { platform: PALETTE.walnut, trim: PALETTE.oxblood, hub: PALETTE.warmChrome },
  /**
   * The canopy's bulbs, all in the carousel's one bulb mesh: a ring round the rim (`rimCount`), one at
   * each scallop's tip and `perSeam` along each seam of the cone (from `fromShare` to `toShare` of the
   * way up). The low tier (`foliageScale` below 1) hangs that share of the ring and the seams.
   */
  bulbs: {
    rimCount: 72,
    radiusM: 0.12,
    y: 4.88,
    perSeam: 5,
    seamFromShare: 0.14,
    seamToShare: 0.82,
    seamRadiusM: 0.09,
  },
  /** Horse: its origin is on the pole's axis at the level of the saddle's seat; +z is forward. */
  horse: {
    seatM: 1.35,
    bodyLengthM: 1.35,
    bodyWidthM: 0.5,
    bodyHeightM: 0.55,
    legM: 0.12,
    legHeightM: 0.6,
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

/** The bulbs of the canopy: its rim ring, the scallop tips (as many as there are scallops) and the seams. */
export function carouselBulbCounts(foliageScale: number): {
  rim: number;
  tips: number;
  perSeam: number;
  seams: number;
  total: number;
} {
  const { bulbs, canopy } = CAROUSEL;
  const rim = Math.max(CAROUSEL.horseCount, Math.round(bulbs.rimCount * foliageScale));
  const perSeam = Math.max(2, Math.round(bulbs.perSeam * foliageScale));
  const tips = foliageScale < 1 ? 0 : canopy.scallops.count;
  return {
    rim,
    tips,
    perSeam,
    seams: canopy.segments,
    total: rim + tips + perSeam * canopy.segments,
  };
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
  const bodyZ = -0.05;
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
