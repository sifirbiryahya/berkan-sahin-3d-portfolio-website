import { radToDeg, type Vec3 } from "@/lib/geometry";

import { PALETTE } from "../palette";
import track from "./coasterTrack.json";
import { HALF, vec, type BoxPart } from "./parts";
import type { BulbSign } from "./decor";

/**
 * The roller coaster on the fun fair's east side (stage 18, docs/adr/0024, `FAIR_MODELS.coaster`): a
 * steel track with a hill and a loop. `coasterTrack.json` is the line its train follows, traced from
 * the model's rails by `scripts/trace-coaster.mjs` in the order the train runs it: point 0 is where
 * the front car stands at the station. World coordinates, metres, sRGB hex colours.
 */
export const COASTER = {
  /** Where the model's origin stands; it is sunk a little, so the lowest rail runs just over the ground. */
  center: { x: -18, y: -1.4, z: 75 },
  /** The ground under the track is closed to walkers: the rails come down to it. */
  solid: { minX: -27.6, maxX: -8.6, minZ: 53, maxZ: 97 },
  /**
   * Drawn when the track's model did not load: two rails of beams along the line, `everyPoints` points
   * to a beam, and a post under every `postEvery`-th beam that runs level enough (its up points up).
   */
  standIn: {
    everyPoints: 2,
    railM: 0.18,
    postEvery: 6,
    postM: 0.4,
    postMinUpY: 0.5,
    color: "#3a4047",
  },
  /** "İn" waits this long at most for the train to come round to the station (a whole round is about half a minute). */
  stopTimeoutS: 50,
  /**
   * The bow of the track along the promenade, between the camera and whoever walks to the gate north
   * of it: the camera rises over it (`CAMERA.canopy.roofs`), to look `clearanceM` over the rails.
   * It is the part of the line north of `toZ` and higher than `fromM`, as discs of `radiusM` on
   * every `everyPoints`-th point.
   * The discs are wide, so the camera is up before the walker is behind the rails: zoomed in it would
   * otherwise rise through them.
   */
  northBow: { toZ: 60, fromM: 3.4, everyPoints: 4, radiusM: 4, clearanceM: 1.1 },
  /** Half the distance between the two rails. */
  halfGaugeM: 0.555,
  /**
   * The train: its cars run one behind the other on the line, the front one ahead. A car lies along
   * the chord between the points `halfBaseM` before and behind its middle (its wheels). The seat is
   * the place of the rider's hips in the car's frame (its middle at rail height, the nose to +z).
   */
  train: {
    cars: 4,
    spacingM: 2.45,
    halfBaseM: 0.7,
    liftM: 0.06,
    seat: { y: 0.5, z: -0.12 },
  },
  /**
   * How the train moves (`trackMotion.ts`): it rolls by its own weight, slowed by the wheels
   * (`rolling`, a share of its weight) and the air (`dragPerM`); where that leaves it slower than
   * `liftMps` (the climbs) the chain pulls it. In the last `stationM` before the stop it brakes, by
   * `brakeMps2` at most, to a stop or, on a ride that goes on, to `passMps`.
   */
  motion: {
    gravityMps2: 9.81,
    rolling: 0.008,
    dragPerM: 0.002,
    liftMps: 3,
    liftMps2: 1.6,
    stationM: 13,
    brakeMps2: 7,
    passMps: 3,
    creepMps: 0.25,
    stepS: 1 / 60,
  },
  /**
   * The timber station west of the front car's stop: a platform with stairs down to the west. Metres
   * from the middle of the track (`gapM` to the platform's edge) and the rails' height (`liftM`).
   */
  station: {
    gapM: 0.82,
    lengthM: 2.2,
    widthM: 3.4,
    liftM: 0.1,
    stairs: { lengthM: 3.4, steps: 12 },
    /** Where the visitor stands before the first step, past the stairs' foot. */
    standOffM: 1.1,
    /** Where the visitor steps into the car from. */
    besideM: 1.3,
  },
  /** Click volumes (upright cylinders): the station, the loop and the high hill. */
  click: [
    { x: -27.2, z: 62.5, radiusM: 2.8, heightM: 4.6 },
    { x: -19.2, z: 76.5, radiusM: 4.2, heightM: 11 },
    { x: -9.8, z: 74, radiusM: 4.5, heightM: 14 },
  ],
  /** The name in bulbs over the station, on two posts north of it (read from the south). */
  sign: {
    text: "HIZLI TREN",
    dotSpacingM: 0.108,
    dotRadiusM: 0.048,
    color: "#ffd479",
  } satisfies BulbSign,
  /** The low tier (phones) writes the name and its board this many times as large. */
  signLowScale: 1.35,
  signBoard: {
    center: { x: -30.4, y: 5.3, z: 58.4 },
    width: 6.9,
    height: 1.3,
    thickness: 0.16,
    bulbLiftM: 0.05,
    postM: 0.2,
    postInsetM: 0.5,
    solidM: 0.25,
    colors: { board: PALETTE.charcoal, trim: PALETTE.oxblood, post: PALETTE.walnut },
    trimM: 0.12,
  },
} as const;

export interface CoasterLine {
  lengthM: number;
  /** Points on the line between the rails, evenly spaced round the closed track (world, metres). */
  points: readonly Vec3[];
  /** The way up out of the car at each point (unit vectors). */
  ups: readonly Vec3[];
}

function toVec(point: readonly number[]): Vec3 {
  const [x, y, z] = point;
  // A faulty trace must not bend the track to the origin unseen.
  if (x === undefined || y === undefined || z === undefined) {
    throw new Error("coasterTrack.json: a point has no three coordinates");
  }
  return { x, y, z };
}

/** The train's line in the world. */
export const COASTER_LINE: CoasterLine = {
  lengthM: track.lengthM,
  points: track.points.map((point) => {
    const { x, y, z } = toVec(point);
    return { x: x + COASTER.center.x, y: y + COASTER.center.y, z: z + COASTER.center.z };
  }),
  ups: track.ups.map(toVec),
};

/** The point of the line where the front car stands at the station, and which way the train leaves it. */
function stationStop(): { stop: Vec3; outX: number; outZ: number } {
  const { points } = COASTER_LINE;
  const stop = points[0] ?? { x: 0, y: 0, z: 0 };
  // The station lies along the train at rest: the way from its last car to the front one.
  const trainM = (COASTER.train.cars - 1) * COASTER.train.spacingM;
  const back = Math.round((trainM / COASTER_LINE.lengthM) * points.length);
  const tail = points[points.length - back] ?? stop;
  const dx = stop.x - tail.x;
  const dz = stop.z - tail.z;
  const length = Math.hypot(dx, dz) || 1;
  // To the left of the way the train leaves (west, as it leaves to the north).
  return { stop, outX: dz / length, outZ: -dx / length };
}

const { stop: STOP, outX: OUT_X, outZ: OUT_Z } = stationStop();

/** The point `metres` out from the front car's stop, across the platform and down its stairs. */
function outward(metres: number, y: number): Vec3 {
  return { x: STOP.x + OUT_X * metres, y, z: STOP.z + OUT_Z * metres };
}

const PLATFORM_END_M = COASTER.station.gapM + COASTER.station.lengthM;
const STAIRS_FOOT_M = PLATFORM_END_M + COASTER.station.stairs.lengthM;
const DECK_Y = STOP.y + COASTER.station.liftM;

/** The station in the world: `yawDeg` turns its +x side (the stairs) away from the track. */
export const COASTER_STATION = {
  yawDeg: radToDeg(Math.atan2(-OUT_Z, OUT_X)),
  deckY: DECK_Y,
  stop: STOP,
  middle: outward(COASTER.station.gapM + COASTER.station.lengthM * HALF, 0),
  stairsFoot: outward(STAIRS_FOOT_M, 0),
  stairsTop: outward(PLATFORM_END_M, DECK_Y),
  beside: outward(COASTER.station.besideM, DECK_Y),
  boarding: outward(STAIRS_FOOT_M + COASTER.station.standOffM, 0),
  /** The footprint of the platform and its stairs: its middle and its reach out from the track. */
  footprint: {
    center: outward((COASTER.station.gapM + STAIRS_FOOT_M) * HALF, 0),
    lengthM: STAIRS_FOOT_M - COASTER.station.gapM,
    widthM: COASTER.station.widthM,
  },
} as const;

/** Where the two posts of the station's sign stand (x). */
export const COASTER_SIGN_POSTS_X = [-1, 1].map(
  (side) =>
    COASTER.signBoard.center.x +
    side * (COASTER.signBoard.width * HALF - COASTER.signBoard.postInsetM),
);

/** A car of boxes (its middle at rail height, the nose to +z), when the car's model did not load. */
export const COASTER_CAR_BOXES: readonly BoxPart[] = [
  { size: vec(1.1, 0.35, 2), at: vec(0, 0.2, 0), color: PALETTE.scarlet },
  { size: vec(1.1, 0.5, 0.9), at: vec(0, 0.6, 0.5), color: PALETTE.scarlet },
  { size: vec(1, 0.8, 0.2), at: vec(0, 0.75, -0.45), color: PALETTE.leather },
  { size: vec(1.1, 0.45, 0.4), at: vec(0, 0.55, -0.75), color: PALETTE.scarlet },
];
