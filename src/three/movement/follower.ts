import { CHARACTER } from "@/config/character";

import type { GroundPoint } from "../navigation/shapes";
import {
  angleDifference,
  approachSpeed,
  brakingSpeedLimit,
  headingSpeedFactor,
  turnToward,
  type MotionConfig,
} from "./steering";

/**
 * The walking state of one character. Plain mutable data: the frame loop owns it, steps it in place
 * and reads it back, so nothing is allocated per frame and no React state is involved.
 */
export interface FollowerState {
  x: number;
  z: number;
  /** Facing in radians, 0 = +z, positive towards +x (the same convention as `pointAhead`). */
  yaw: number;
  /** Ground speed in metres per second. */
  speed: number;
  moving: boolean;
  /** The legs of the current walk; `next` is the one being walked to. */
  waypoints: readonly GroundPoint[];
  next: number;
  /** The walk was long enough to be run (`MotionConfig.run`). */
  running: boolean;
}

export function createFollower(x: number, z: number, yaw = 0): FollowerState {
  return { x, z, yaw, speed: 0, moving: false, waypoints: [], next: 0, running: false };
}

function distanceTo(state: FollowerState, point: GroundPoint): number {
  return Math.hypot(point.x - state.x, point.z - state.z);
}

/**
 * Starts (or replaces) a walk along `waypoints`. The character keeps its position, speed and
 * facing, so a new walk begun mid-stride continues smoothly. Waypoints that coincide with the
 * current position are skipped; with nothing left to walk the character just stops.
 */
export function startPath(
  state: FollowerState,
  waypoints: readonly GroundPoint[],
  motion: MotionConfig = CHARACTER.motion,
): void {
  state.waypoints = waypoints;
  state.next = 0;
  while (state.next < waypoints.length) {
    const point = waypoints[state.next];
    if (point === undefined || distanceTo(state, point) > motion.arriveEpsilonM) break;
    state.next += 1;
  }
  state.moving = state.next < waypoints.length;
  if (!state.moving) state.speed = 0;
  state.running = motion.run !== undefined && remainingDistance(state) >= motion.run.minPathM;
}

/** The top speed for what is left of the walk: running on a long walk, but not for its last metres. */
export function topSpeed(state: FollowerState, remaining: number, motion: MotionConfig): number {
  const { run } = motion;
  return run && state.running && remaining > run.endWalkM ? run.speedMps : motion.maxSpeedMps;
}

/** Metres left along the walk, from the current position over every remaining leg. */
export function remainingDistance(state: FollowerState): number {
  let total = 0;
  let fromX = state.x;
  let fromZ = state.z;
  for (let index = state.next; index < state.waypoints.length; index += 1) {
    const point = state.waypoints[index];
    if (point === undefined) break;
    total += Math.hypot(point.x - fromX, point.z - fromZ);
    fromX = point.x;
    fromZ = point.z;
  }
  return total;
}

function arrive(state: FollowerState): void {
  const last = state.waypoints[state.waypoints.length - 1];
  if (last !== undefined) {
    state.x = last.x;
    state.z = last.z;
  }
  state.next = state.waypoints.length;
  state.speed = 0;
  state.moving = false;
}

/** Moves along the legs by `distance` metres (the position always stays on the polyline). */
function advance(state: FollowerState, distance: number): void {
  let left = distance;
  while (left > 0 && state.next < state.waypoints.length) {
    const point = state.waypoints[state.next];
    if (point === undefined) break;
    const leg = distanceTo(state, point);
    if (leg <= left) {
      state.x = point.x;
      state.z = point.z;
      left -= leg;
      state.next += 1;
    } else {
      state.x += ((point.x - state.x) / leg) * left;
      state.z += ((point.z - state.z) / leg) * left;
      left = 0;
    }
  }
}

/**
 * Advances the walk by `dt` seconds (call it with a capped dt). The speed follows the smaller of
 * the top speed (reduced while the body is not yet facing the way), and the speed from which it can
 * still stop at the end; it accelerates and brakes at fixed rates. The position moves along the
 * polyline by arc length, so it can neither cut a corner nor slide off the path; only the facing
 * lags, turning smoothly. At the end the character stops exactly on the last point.
 */
export function stepFollower(
  state: FollowerState,
  dt: number,
  motion: MotionConfig = CHARACTER.motion,
): void {
  if (!state.moving) {
    state.speed = 0;
    return;
  }
  if (dt <= 0) return;

  const remaining = remainingDistance(state);
  const point = state.waypoints[state.next];
  if (point === undefined || remaining <= motion.arriveEpsilonM) {
    arrive(state);
    return;
  }

  const headingError = angleDifference(state.yaw, Math.atan2(point.x - state.x, point.z - state.z));
  const goalSpeed = Math.min(
    topSpeed(state, remaining, motion) * headingSpeedFactor(headingError, motion.turn),
    brakingSpeedLimit(remaining, motion),
  );
  state.speed = approachSpeed(
    state.speed,
    goalSpeed,
    motion.accelerationMps2,
    motion.decelerationMps2,
    dt,
  );

  advance(state, Math.min(state.speed * dt, remaining));

  const ahead = state.waypoints[state.next];
  if (ahead === undefined || remainingDistance(state) <= motion.arriveEpsilonM) {
    arrive(state);
    return;
  }
  const heading = Math.atan2(ahead.x - state.x, ahead.z - state.z);
  state.yaw = turnToward(state.yaw, heading, motion.turn, dt);
}
