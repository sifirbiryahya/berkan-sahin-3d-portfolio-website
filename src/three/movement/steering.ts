import { FULL_TURN, degToRad } from "@/lib/geometry";

/** How the character turns (see `CHARACTER.motion.turn` in config/character.ts). */
export interface TurnConfig {
  smoothingPerS: number;
  maxRateDegPerS: number;
  slowdownAngleDeg: number;
  minSpeedFactor: number;
}

export interface MotionConfig {
  maxSpeedMps: number;
  /** Long walks are run (the player; animals have their own gaits instead). */
  run?: { speedMps: number; minPathM: number; endWalkM: number };
  accelerationMps2: number;
  decelerationMps2: number;
  arriveEpsilonM: number;
  minApproachSpeedMps: number;
  turn: TurnConfig;
}

/** An angle in radians brought into (-PI, PI]. */
export function wrapAngle(angle: number): number {
  const wrapped = angle % FULL_TURN;
  if (wrapped > Math.PI) return wrapped - FULL_TURN;
  if (wrapped <= -Math.PI) return wrapped + FULL_TURN;
  return wrapped;
}

/** The shortest signed turn from one heading to another, in (-PI, PI]. */
export function angleDifference(from: number, to: number): number {
  return wrapAngle(to - from);
}

/**
 * One step of turning towards a heading: exponential smoothing (frame-rate independent), but never
 * faster than the maximum turn rate. Returns the new heading, wrapped.
 */
export function turnToward(current: number, target: number, turn: TurnConfig, dt: number): number {
  const difference = angleDifference(current, target);
  const smoothed = difference * (1 - Math.exp(-turn.smoothingPerS * dt));
  const limit = degToRad(turn.maxRateDegPerS) * dt;
  return wrapAngle(current + Math.max(-limit, Math.min(limit, smoothed)));
}

/**
 * How much of the top speed the character may use while it is not facing where it walks: 1 when it
 * faces the way, falling linearly to `minSpeedFactor` at `slowdownAngleDeg` and beyond. A body that
 * has to turn first slows down instead of sliding sideways.
 */
export function headingSpeedFactor(errorRad: number, turn: TurnConfig): number {
  const t = Math.min(Math.abs(errorRad) / degToRad(turn.slowdownAngleDeg), 1);
  return 1 - (1 - turn.minSpeedFactor) * t;
}

/**
 * The fastest speed from which the character can still stop within `remaining` metres:
 * v = sqrt(2 * a * d). Never below `minApproachSpeedMps`, so the last metre takes finite time.
 */
export function brakingSpeedLimit(remaining: number, motion: MotionConfig): number {
  const stoppable = Math.sqrt(2 * motion.decelerationMps2 * Math.max(remaining, 0));
  return Math.max(stoppable, motion.minApproachSpeedMps);
}

/** Moves a speed towards a goal speed with the acceleration or deceleration limit of the step. */
export function approachSpeed(
  current: number,
  goal: number,
  accelerationMps2: number,
  decelerationMps2: number,
  dt: number,
): number {
  if (current < goal) return Math.min(goal, current + accelerationMps2 * dt);
  return Math.max(goal, current - decelerationMps2 * dt);
}
