import type { VehicleParams } from "@/config/pier/boat";

import { collideVehicle, type VehicleState, type VehicleWorld } from "./collide";

export type { VehicleState, VehicleWorld } from "./collide";

/**
 * A vehicle's simulation (stage 12E, docs/adr/0020): pure maths on a plain state, no three.js, no
 * allocation. The boat uses it now; the bumper cars of stage 12G bring their own `VehicleParams`.
 *
 * It moves like a boat, not like a walker: it only goes the way it points (no sliding sideways), it
 * speeds up while the throttle is held and slows down by the water's drag when it is not, and it
 * turns towards the heading it is asked for at a rate that grows with its speed, so it cannot spin
 * on the spot and has a smallest turning circle (`fullTurnSpeedMps / maxTurnRateRadS`).
 */

/** What the driver asks for in one frame. */
export interface VehicleInput {
  /** The way it should head (a vector on the ground; need not be a unit vector). (0, 0): keep the heading. */
  headingX: number;
  headingZ: number;
  /** 0..1: how much of the top speed it aims for. */
  throttle: number;
  boost: boolean;
}

export function createVehicleInput(): VehicleInput {
  return { headingX: 0, headingZ: 0, throttle: 0, boost: false };
}

export function createVehicleState(x = 0, z = 0, yaw = 0): VehicleState {
  return { x, z, yaw, speed: 0 };
}

const TURN = Math.PI * 2;
/** A heading vector shorter than this is no heading. */
const MIN_HEADING = 1e-6;

/** An angle brought into -PI..PI. */
export function wrapAngle(angle: number): number {
  const wrapped = (((angle % TURN) + TURN + Math.PI) % TURN) - Math.PI;
  return wrapped;
}

/** `value` moved towards `goal` by at most `step`. */
function approach(value: number, goal: number, step: number): number {
  if (value < goal) return Math.min(value + step, goal);
  return Math.max(value - step, goal);
}

/** The fastest it may go with this input. */
export function topSpeed(params: VehicleParams, boost: boolean): number {
  return params.maxSpeedMps * (boost ? params.boostFactor : 1);
}

/**
 * One step of the simulation: the speed approaches what the throttle asks for, the heading turns
 * towards the asked one, the vehicle moves and bounces off what it hits (`world`). A step longer
 * than `params.maxStepS` is taken as that long; a zero, negative or non-finite one does nothing, so
 * the state can never become NaN.
 */
export function stepVehicle(
  state: VehicleState,
  input: VehicleInput,
  dt: number,
  params: VehicleParams,
  world: VehicleWorld,
): void {
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  const step = Math.min(dt, params.maxStepS);

  const throttle = Math.min(Math.max(Number.isFinite(input.throttle) ? input.throttle : 0, 0), 1);
  const goalSpeed = throttle * topSpeed(params, input.boost);
  const rate = goalSpeed > state.speed ? params.accelerationMps2 : params.brakeMps2;
  state.speed = approach(state.speed, goalSpeed, rate * step);

  const length = Math.hypot(input.headingX, input.headingZ);
  if (length > MIN_HEADING && Number.isFinite(length)) {
    const goalYaw = Math.atan2(input.headingX, input.headingZ);
    // The turn rate grows with the speed up to `fullTurnSpeedMps`: none at rest, unless the
    // throttle is held (then at least as at `minTurnSpeedMps`: a boat against a wall can swing away).
    const turnSpeed = throttle > 0 ? Math.max(state.speed, params.minTurnSpeedMps) : state.speed;
    const turnRate = params.maxTurnRateRadS * Math.min(turnSpeed / params.fullTurnSpeedMps, 1);
    const turn = wrapAngle(goalYaw - state.yaw);
    const limit = turnRate * step;
    state.yaw = wrapAngle(state.yaw + Math.min(Math.max(turn, -limit), limit));
  }

  state.x += Math.sin(state.yaw) * state.speed * step;
  state.z += Math.cos(state.yaw) * state.speed * step;
  collideVehicle(state, params.radiusM, world, params.restitution, params.maxBumpTurnRad);
}
