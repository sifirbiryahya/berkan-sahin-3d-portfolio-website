import type { Vec3 } from "@/lib/geometry";

import { CAROUSEL } from "./carousel";
import { COASTER, COASTER_STATION } from "./coaster";
import type { RideId } from "./names";
import { SHIP, SHIP_PLATFORM } from "./ship";
import { WHEEL } from "./wheel";

/**
 * What the rides share (stage 12F, docs/adr/0020, "Ek: binilen aletler"): where the character
 * stands to board, the click volumes, how it sits, and the numbers of getting on and off. Plain data.
 */

/** How the rider is held: on a bench with the hands in the lap, with the hands on a bar, or astride a horse. */
export type RidePosture = "sit" | "sitHold" | "astride";

export interface RideClickVolume {
  x: number;
  z: number;
  radiusM: number;
  heightM: number;
}

export interface RideSpec {
  id: RideId;
  /** What the ride is: a turning wheel (the wheel and the carousel), a pendulum (the ship) or a train on a track. */
  kind: "rotary" | "pendulum" | "track";
  /** Places on the ride: cabins, horses or benches. */
  slots: number;
  /** Where the character stands to board and where it stands after getting off, facing the ride (degrees, 0 = +z). */
  boarding: { x: number; z: number; yawDeg: number };
  /**
   * The way from the boarding point up to beside the seat, when there are stairs between them: the
   * character walks it before it sits down and back after it stands up (world, metres; the points
   * after the boarding point, the heights those of the feet).
   */
  walkway?: readonly Vec3[];
  posture: RidePosture;
  /** It is nothing without its motion: it cannot be boarded under reduced motion (the visitor is told so). */
  needsMotion?: true;
  /** How long "İn" waits for this ride to stop, when it is not `RIDE_SIM.stopTimeoutS`. */
  stopTimeoutS?: number;
  /** Click volumes: the boarding platform and the body of the ride (upright cylinders). */
  click: readonly RideClickVolume[];
}

export const RIDES: Record<RideId, RideSpec> = {
  wheel: {
    id: "wheel",
    kind: "rotary",
    slots: WHEEL.cabinCount,
    boarding: { x: WHEEL.center.x, z: WHEEL.center.z + WHEEL.boardingDz, yawDeg: 180 },
    posture: "sit",
    click: [
      { x: WHEEL.center.x, z: WHEEL.center.z, radiusM: 4.4, heightM: 9 },
      { x: WHEEL.center.x, z: WHEEL.center.z + WHEEL.boardingDz, radiusM: 2.4, heightM: 2.5 },
    ],
  },
  carousel: {
    id: "carousel",
    kind: "rotary",
    slots: CAROUSEL.horseCount,
    boarding: {
      x: CAROUSEL.center.x,
      z: CAROUSEL.center.z + CAROUSEL.solidRadiusM + CAROUSEL.boardingOffM,
      yawDeg: 180,
    },
    posture: "astride",
    click: [{ x: CAROUSEL.center.x, z: CAROUSEL.center.z, radiusM: 5.6, heightM: 7 }],
  },
  ship: {
    id: "ship",
    kind: "pendulum",
    slots: SHIP.benches.xs.length,
    // At the foot of the stairs east of the platform; up them, along the platform, to beside the bench.
    boarding: {
      x: SHIP_PLATFORM.stairsFootX + SHIP.platform.standOffM,
      z: SHIP_PLATFORM.z,
      yawDeg: -90,
    },
    walkway: [
      { x: SHIP_PLATFORM.stairsFootX, y: 0, z: SHIP_PLATFORM.z },
      { x: SHIP_PLATFORM.maxX, y: SHIP.platform.height, z: SHIP_PLATFORM.z },
      {
        x: SHIP.center.x + (SHIP.benches.xs[SHIP.boardingBench] ?? 0),
        y: SHIP.platform.height,
        z: SHIP_PLATFORM.z,
      },
    ],
    posture: "sitHold",
    click: [
      { x: SHIP.center.x, z: SHIP.center.z, radiusM: 5.6, heightM: 8.5 },
      { x: SHIP_PLATFORM.stairsFootX - 1, z: SHIP_PLATFORM.z, radiusM: 1.8, heightM: 3 },
    ],
  },
  coaster: {
    id: "coaster",
    kind: "track",
    slots: COASTER.train.cars,
    // At the foot of the station's stairs; up them and across the platform to beside the front car.
    boarding: {
      x: COASTER_STATION.boarding.x,
      z: COASTER_STATION.boarding.z,
      // The platform's own yaw turns its +x side outwards; the visitor looks the other way, in.
      yawDeg: COASTER_STATION.yawDeg - 90,
    },
    walkway: [COASTER_STATION.stairsFoot, COASTER_STATION.stairsTop, COASTER_STATION.beside],
    posture: "sitHold",
    needsMotion: true,
    stopTimeoutS: COASTER.stopTimeoutS,
    click: COASTER.click,
  },
};

/** Getting on and off, the same for every ride. */
export const RIDE_SIM = {
  /** On a ride's stairs and platform the character walks at this speed. */
  walkMps: 1.9,
  /**
   * "İn" brings the ride to a stop first; it gives up after this long and the character gets off at
   * once (the wheel's worst case is about 16 s).
   */
  stopTimeoutS: 20,
  /**
   * On its way to a ride the visitor calls it (it stops with a slot at the entrance) from this far
   * (metres from the boarding point): a few seconds of walking, so it waits for the visitor as
   * briefly as it can.
   */
  callWithinM: 14,
  /** A rotary ride counts as stopped at the entrance when its slot is this close to it (radians). */
  alignToleranceRad: 1e-3,
} as const;
