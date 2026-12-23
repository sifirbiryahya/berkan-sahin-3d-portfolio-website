import type { InstancedMesh, Matrix4, Object3D } from "three";

import { CAROUSEL } from "@/config/lunapark/carousel";
import { COASTER, COASTER_LINE } from "@/config/lunapark/coaster";
import { RIDE_IDS, type RideId } from "@/config/lunapark/names";
import { RIDES, RIDE_SIM, type RideSpec } from "@/config/lunapark/rides";
import { SHIP } from "@/config/lunapark/ship";
import { WHEEL } from "@/config/lunapark/wheel";

import {
  createPendulum,
  createRotary,
  isAtRest,
  isStopped,
  pendulumAngle,
  pendulumParams,
  rotaryParams,
  slotAtEntrance,
  snapToGoal,
  stepPendulum,
  stepRotary,
  stopAtNextSlot,
  stopAtSlot,
  type PendulumParams,
  type PendulumState,
  type RotaryParams,
  type RotaryState,
} from "./rideMotion";
import { benchSeatMatrix, cabinSeatMatrix, carSeatMatrix, horseSeatMatrix } from "./rideSeats";
import {
  createTrack,
  parkTrack,
  stepTrack,
  trackAtRest,
  type TrackParams,
  type TrackState,
} from "./trackMotion";

/**
 * What a ride is asked to do (stage 12F, docs/adr/0020, "Ek: binilen aletler"), decided every frame
 * from what the character does: `idle` nobody rides (the wheel and the carousel turn slowly, the
 * ship rests), `call` somebody is on the way or boarding (the ride stops with a slot at the
 * entrance), `run` somebody rides, `stopRider` the rider asked to get off (the ride brings the
 * rider's slot to the entrance and stops).
 */
export type RideMode = "idle" | "call" | "run" | "stopRider";

/**
 * The moving state of one ride: its motion, and the pieces of the built scene it moves (found by
 * the driver once the fun fair is built; null before). One plain mutable object, owned by the
 * square's life (`SquareLife.rides`); the frame loop of `RideDriver` steps it, the activity of the
 * character (`squareLife.ts`) reads it. Nothing here renders.
 */
export interface RideRuntime {
  id: RideId;
  spec: RideSpec;
  mode: RideMode;
  /** The wheel's and the carousel's turn (unused by the ship). */
  rotary: RotaryState;
  rotaryParams: RotaryParams | null;
  /** The ship's swing (unused by the others). */
  pendulum: PendulumState;
  pendulumParams: PendulumParams | null;
  /** The roller coaster's train (unused by the others). */
  track: TrackState;
  trackParams: TrackParams | null;
  /** The pivot the ride's mesh hangs on (the driver turns it), or null while the fun fair is not built. */
  pivot: Object3D | null;
  /**
   * The cabins, the horses or the train's cars (none on the ship, and nothing before the build). The slots go to the
   * meshes in turn: slot `s` of `n` meshes is instance `floor(s / n)` of mesh `s % n`.
   */
  instances: readonly InstancedMesh[];
}

export type RideRuntimes = Record<RideId, RideRuntime>;

function createRuntime(id: RideId): RideRuntime {
  const spec = RIDES[id];
  return {
    id,
    spec,
    mode: "idle",
    rotary: createRotary(),
    rotaryParams:
      id === "wheel"
        ? rotaryParams(WHEEL.motion, spec.slots, RIDE_SIM.alignToleranceRad)
        : id === "carousel"
          ? rotaryParams(CAROUSEL.motion, spec.slots, RIDE_SIM.alignToleranceRad)
          : null,
    pendulum: createPendulum(),
    pendulumParams: id === "ship" ? pendulumParams(SHIP.armM, SHIP.gravityMps2, SHIP.motion) : null,
    track: createTrack(),
    trackParams: id === "coaster" ? coasterParams() : null,
    pivot: null,
    instances: [],
  };
}

function coasterParams(): TrackParams {
  return {
    ...COASTER.motion,
    lengthM: COASTER_LINE.lengthM,
    heights: COASTER_LINE.points.map((point) => point.y),
    trainM: (COASTER.train.cars - 1) * COASTER.train.spacingM,
  };
}

export function createRideRuntimes(): RideRuntimes {
  return {
    wheel: createRuntime("wheel"),
    carousel: createRuntime("carousel"),
    ship: createRuntime("ship"),
    coaster: createRuntime("coaster"),
  };
}

/** Every ride runtime, in a fixed order (a plain list: the frame loop walks it without allocating). */
export const RIDE_ORDER: readonly RideId[] = RIDE_IDS;

/** The ride begins a new mode: set its motion up for it. Under reduced motion a stop is made at once. */
function enterMode(runtime: RideRuntime, mode: RideMode, slot: number, reduced: boolean): void {
  const { rotaryParams: params, rotary } = runtime;
  if (!params) return;
  if (mode === "idle" || mode === "run") {
    rotary.mode = mode;
    return;
  }
  if (mode === "call") stopAtNextSlot(rotary, params);
  else stopAtSlot(rotary, params, slot);
  if (reduced) snapToGoal(rotary);
}

/**
 * One frame of a ride. `slot` is the rider's slot (read by `stopRider`). Under reduced motion
 * nothing is animated: a ride stands still, except that a stop that is asked for (a slot at the
 * entrance, for getting on or off) happens at once.
 */
export function stepRide(
  runtime: RideRuntime,
  mode: RideMode,
  slot: number,
  dt: number,
  reduced: boolean,
): void {
  if (mode !== runtime.mode) {
    runtime.mode = mode;
    enterMode(runtime, mode, slot, reduced);
  }
  if (runtime.pendulumParams) {
    if (reduced) {
      runtime.pendulum.amplitude = 0;
      runtime.pendulum.clock = 0;
      return;
    }
    stepPendulum(runtime.pendulum, runtime.pendulumParams, mode === "run", dt);
    return;
  }
  if (runtime.trackParams) {
    if (reduced) parkTrack(runtime.track);
    else stepTrack(runtime.track, runtime.trackParams, mode === "run", dt);
    return;
  }
  if (!runtime.rotaryParams) return;
  if (reduced) {
    // Reduced motion turned on half way through a stop: it is made at once, or the rider would wait for ever.
    if (runtime.rotary.mode === "stopAt") snapToGoal(runtime.rotary);
    return;
  }
  stepRotary(runtime.rotary, runtime.rotaryParams, dt);
}

/** Is a slot standing at the entrance, the ride at rest, so that the visitor can get on? */
export function rideReadyToBoard(runtime: RideRuntime): boolean {
  if (runtime.pendulumParams) return isAtRest(runtime.pendulum);
  if (runtime.trackParams) return trackAtRest(runtime.track);
  return runtime.rotaryParams !== null && isStopped(runtime.rotary);
}

/**
 * The slot a visitor boards: the one at the entrance (the ship's bench beside the platform, the
 * train's front car), or -1.
 */
export function rideEntranceSlot(runtime: RideRuntime): number {
  if (runtime.pendulumParams) return SHIP.boardingBench;
  if (runtime.trackParams) return 0;
  return runtime.rotaryParams ? slotAtEntrance(runtime.rotary.angle, runtime.rotaryParams) : -1;
}

/** Has the ride brought the rider's slot back to the entrance and stopped (so the rider can get off)? */
export function rideStoppedForRider(runtime: RideRuntime, slot: number): boolean {
  if (runtime.pendulumParams) return isAtRest(runtime.pendulum);
  if (runtime.trackParams) return trackAtRest(runtime.track);
  const { rotaryParams: params, rotary } = runtime;
  return params !== null && isStopped(rotary) && slotAtEntrance(rotary.angle, params) === slot;
}

/**
 * The ride's turn (radians) for the wheel and the carousel, its swing angle for the ship, and the
 * metres the train has gone from the station for the roller coaster.
 */
export function rideAngle(runtime: RideRuntime): number {
  if (runtime.trackParams) return runtime.track.s;
  return runtime.pendulumParams
    ? pendulumAngle(runtime.pendulum, runtime.pendulumParams)
    : runtime.rotary.angle;
}

/** The seat of `slot` in the world, from the ride's state (written into `out`). */
export function rideSeatMatrix(runtime: RideRuntime, slot: number, out: Matrix4): Matrix4 {
  const angle = rideAngle(runtime);
  if (runtime.id === "wheel") return cabinSeatMatrix(angle, slot, out);
  if (runtime.id === "carousel") return horseSeatMatrix(angle, slot, out);
  if (runtime.id === "coaster") return carSeatMatrix(angle, slot, out);
  return benchSeatMatrix(angle, slot, out);
}
