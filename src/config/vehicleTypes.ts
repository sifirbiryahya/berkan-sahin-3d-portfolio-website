/**
 * What the character can drive (stage 12E's motor boat, stage 18's bumper car; docs/adr/0020): the
 * numbers and places every vehicle brings, so the driving (`src/three/vehicles`,
 * `src/three/life/driving.ts`) is the same code for all of them. The table itself is `vehicles.ts`.
 * Metres, seconds, radians unless a name says degrees; yaw 0 = +z, towards +x positive.
 */

export const VEHICLE_IDS = ["boat", "bumper"] as const;
export type VehicleId = (typeof VEHICLE_IDS)[number];

/**
 * The simulation numbers of a vehicle: how it accelerates, brakes and turns, and how it bounces.
 * `fullTurnSpeedMps` over `maxTurnRateRadS` is the tightest turning circle (about 1.6 m); the turn
 * rate grows with speed up to it, so a boat at rest does not turn on the spot.
 */
export interface VehicleParams {
  maxSpeedMps: number;
  /** How much faster it goes with the boost held (Shift). */
  boostFactor: number;
  accelerationMps2: number;
  /** How fast it slows down with no throttle (water drag). */
  brakeMps2: number;
  maxTurnRateRadS: number;
  fullTurnSpeedMps: number;
  /** Share of the speed against a wall or rock that comes back (a soft bounce). */
  restitution: number;
  /** The circle the hull is treated as when it hits things. */
  radiusM: number;
  /**
   * With the throttle held it turns as if it went at least this fast, so a boat that a head-on bump
   * stopped against a wall (it keeps its heading) can swing away; with no throttle it does not turn.
   */
  minTurnSpeedMps: number;
  /** A bump turns the heading by at most this much (a head-on one does not turn it at all: the vehicle stops). */
  maxBumpTurnRad: number;
  /** A frame longer than this is simulated as this long (a tab that was asleep must not teleport the boat). */
  maxStepS: number;
}

export interface VehicleSpec {
  id: VehicleId;
  sim: VehicleParams;
  /** Where it waits for a driver and where the driver gets on and off. */
  dock: {
    x: number;
    z: number;
    yawDeg: number;
    /** The character stands here before it gets on and after it gets off. */
    boarding: { x: number; z: number };
    /** Facing this way when it gets off. */
    boardingYawDeg: number;
    /** This close to the dock "İn" gets off at once; farther, the vehicle first drives back. */
    dockRadiusM: number;
    /** Counts as docked (the probe's `docked`) when this close and standing still. */
    mooredM: number;
  };
  /** The way back to the dock ("İn" away from it). */
  back: {
    /** Gives up after this long. */
    timeoutS: number;
    /** Done when this close to the dock. */
    arriveM: number;
    boost: boolean;
    /** A point it passes on the way (it comes in from there). */
    via?: { x: number; z: number };
  };
  /** Where the driver's hips go in the vehicle's frame, and the way the driver faces (0 = its +z). */
  rider: { offset: { x: number; y: number; z: number }; yawDeg: number };
  /** The middle of what it drives on, when the camera stays near it (`CAMERA.vehicle`). */
  groundMiddle?: { x: number; z: number };
  /** The height of what it drives on. */
  surfaceY: number;
}
