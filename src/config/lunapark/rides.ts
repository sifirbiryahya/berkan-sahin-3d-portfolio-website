import { CAROUSEL } from "./carousel";
import type { RideId } from "./names";
import { SHIP } from "./ship";
import { WHEEL } from "./wheel";

/**
 * What the three rides share (stage 12F, docs/adr/0020, "Ek: binilen aletler"): where the character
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
  /** What the ride is: a turning wheel (the wheel and the carousel) or a pendulum (the ship). */
  kind: "rotary" | "pendulum";
  /** Places on the ride: cabins, horses or benches. */
  slots: number;
  /** Where the character stands to board and where it stands after getting off, facing the ride (degrees, 0 = +z). */
  boarding: { x: number; z: number; yawDeg: number };
  posture: RidePosture;
  /** Click volumes: the boarding platform and the body of the ride (upright cylinders). */
  click: readonly RideClickVolume[];
}

export const RIDES: Record<RideId, RideSpec> = {
  wheel: {
    id: "wheel",
    kind: "rotary",
    slots: WHEEL.cabinCount,
    boarding: {
      x: WHEEL.center.x,
      z: WHEEL.center.z + WHEEL.platform.offsetZ + WHEEL.platform.depth / 2 + 1,
      yawDeg: 180,
    },
    posture: "sit",
    click: [
      { x: WHEEL.center.x, z: WHEEL.center.z, radiusM: 4, heightM: 8 },
      {
        x: WHEEL.center.x,
        z: WHEEL.center.z + WHEEL.platform.offsetZ,
        radiusM: 2.4,
        heightM: 2.5,
      },
    ],
  },
  carousel: {
    id: "carousel",
    kind: "rotary",
    slots: CAROUSEL.horseCount,
    boarding: {
      x: CAROUSEL.center.x,
      z: CAROUSEL.center.z + CAROUSEL.solidRadiusM + 0.9,
      yawDeg: 180,
    },
    posture: "astride",
    click: [{ x: CAROUSEL.center.x, z: CAROUSEL.center.z, radiusM: 6.5, heightM: 6 }],
  },
  ship: {
    id: "ship",
    kind: "pendulum",
    slots: SHIP.benches.count,
    boarding: {
      x: SHIP.center.x,
      z: SHIP.center.z + SHIP.platform.offsetZ + SHIP.platform.depth / 2 + 1,
      yawDeg: 180,
    },
    posture: "sitHold",
    click: [
      { x: SHIP.center.x, z: SHIP.center.z, radiusM: 6, heightM: 8 },
      {
        x: SHIP.center.x,
        z: SHIP.center.z + SHIP.platform.offsetZ,
        radiusM: 1.8,
        heightM: 2.5,
      },
    ],
  },
};

/** Getting on and off, the same for the three rides. */
export const RIDE_SIM = {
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
