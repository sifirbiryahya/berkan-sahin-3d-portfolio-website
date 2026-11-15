import { FULL_TURN, degToRad } from "@/lib/geometry";

/**
 * The motion of the fun fair's rides (stage 12F, docs/adr/0020, "Ek: binilen aletler"): pure maths
 * on plain states, no three.js, no allocation. Two kinds:
 *
 * - a rotary ride (the ferris wheel and the carousel) turns at an idle speed while nobody rides, at
 *   its ride speed while somebody does, and is stopped at an exact angle (`stopAt`) so a slot (a
 *   cabin, a horse) stands at the entrance for getting on or off. It only ever turns forward.
 * - a pendulum (the swinging ship) builds its swing up while somebody rides and lets it die down
 *   exponentially when it is stopped; empty, it rests.
 */

/** What a rotary ride does: turn slowly, turn as a ride, or go on to a given angle and stop there. */
export type RotaryMode = "idle" | "run" | "stopAt";

export interface RotaryState {
  /** The ride's turn (radians, never wrapped: the sines and cosines do not care). */
  angle: number;
  /** Radians per second, never negative. */
  speed: number;
  mode: RotaryMode;
  /** For `stopAt`: the angle it stops at (not behind `angle`). */
  goal: number;
}

export interface RotaryParams {
  slots: number;
  idleRadS: number;
  runRadS: number;
  stopCruiseRadS: number;
  accelRadS2: number;
  decelRadS2: number;
  /** The angle a slot has when it stands at the entrance. */
  boardingAngleRad: number;
  /** Closer than this to its goal (radians) a stop counts as made. */
  toleranceRad: number;
}

/** The motion numbers as they stand in the config (periods in seconds per turn). */
export interface RotaryMotionConfig {
  idlePeriodS: number;
  runPeriodS: number;
  stopCruiseRadS: number;
  accelRadS2: number;
  decelRadS2: number;
}

/** A stop closer than this many radians counts as made (far below what the eye can tell). */
const STOP_TOLERANCE_RAD = 1e-9;

export function rotaryParams(
  motion: RotaryMotionConfig,
  slots: number,
  toleranceRad = STOP_TOLERANCE_RAD,
  boardingAngleRad = 0,
): RotaryParams {
  return {
    slots,
    idleRadS: FULL_TURN / motion.idlePeriodS,
    runRadS: FULL_TURN / motion.runPeriodS,
    stopCruiseRadS: motion.stopCruiseRadS,
    accelRadS2: motion.accelRadS2,
    decelRadS2: motion.decelRadS2,
    boardingAngleRad,
    toleranceRad,
  };
}

export function createRotary(angle = 0): RotaryState {
  return { angle, speed: 0, mode: "idle", goal: angle };
}

/** `value` modulo `size`, never negative. */
function modulo(value: number, size: number): number {
  return ((value % size) + size) % size;
}

/** The angle of slot `index` on the ride (the slots are spread evenly). */
export function slotAngle(index: number, slots: number): number {
  return (index * FULL_TURN) / slots;
}

/**
 * How far the ride must still turn forward (radians, 0 up to a full turn) for the slot to stand at
 * the entrance. A slot within the tolerance of it counts as there.
 */
export function distanceToEntrance(angle: number, slot: number, params: RotaryParams): number {
  const at = angle + slotAngle(slot, params.slots);
  const distance = modulo(params.boardingAngleRad - at, FULL_TURN);
  return distance > FULL_TURN - params.toleranceRad ? 0 : distance;
}

/** The distance a ride moving at `speed` needs to brake to a stop. */
export function brakingDistance(speed: number, decelRadS2: number): number {
  return (speed * speed) / (2 * decelRadS2);
}

export interface SlotAhead {
  slot: number;
  /** How far the ride turns before the slot is at the entrance. */
  distance: number;
}

/**
 * The slot that reaches the entrance first, turning forward, no sooner than `minAhead` radians
 * from now (the way the ride needs to brake). `out` is written and returned.
 */
export function nextSlotAtEntrance(
  angle: number,
  params: RotaryParams,
  minAhead: number,
  out: SlotAhead,
): SlotAhead {
  out.slot = 0;
  out.distance = Infinity;
  for (let slot = 0; slot < params.slots; slot += 1) {
    let distance = distanceToEntrance(angle, slot, params);
    if (distance < minAhead) distance += FULL_TURN;
    if (distance < out.distance) {
      out.slot = slot;
      out.distance = distance;
    }
  }
  return out;
}

/** The slot standing at the entrance right now, or -1 (the ride is between two slots). */
export function slotAtEntrance(angle: number, params: RotaryParams): number {
  for (let slot = 0; slot < params.slots; slot += 1) {
    if (distanceToEntrance(angle, slot, params) <= params.toleranceRad) return slot;
  }
  return -1;
}

const scratchAhead: SlotAhead = { slot: 0, distance: 0 };

/**
 * Go on to the next slot at the entrance and stop with it there (the ride is called: the visitor is
 * on the way). The goal is never nearer than the ride needs to brake.
 */
export function stopAtNextSlot(state: RotaryState, params: RotaryParams): void {
  const braking = brakingDistance(state.speed, params.decelRadS2);
  const { distance } = nextSlotAtEntrance(state.angle, params, braking, scratchAhead);
  state.mode = "stopAt";
  state.goal = state.angle + distance;
}

/**
 * Go on until slot `slot` is at the entrance and stop there (the rider gets off): forward only, at
 * most a turn and a bit. Never nearer than the ride needs to brake.
 */
export function stopAtSlot(state: RotaryState, params: RotaryParams, slot: number): void {
  const braking = brakingDistance(state.speed, params.decelRadS2);
  let distance = distanceToEntrance(state.angle, slot, params);
  if (distance < braking) distance += FULL_TURN;
  state.mode = "stopAt";
  state.goal = state.angle + distance;
}

/** Has a `stopAt` arrived (the ride stands still at its goal)? */
export function isStopped(state: RotaryState): boolean {
  return state.mode === "stopAt" && state.speed === 0 && state.angle === state.goal;
}

/** Put the ride at its goal at once and stand still (reduced motion: nothing is animated). */
export function snapToGoal(state: RotaryState): void {
  state.angle = Math.max(state.angle, state.goal);
  state.goal = state.angle;
  state.speed = 0;
}

/** `value` moved towards `goal` by at most `rise` up or `fall` down. */
function ramp(value: number, goal: number, rise: number, fall: number): number {
  if (value < goal) return Math.min(value + rise, goal);
  return Math.max(value - fall, goal);
}

/**
 * One step of a rotary ride. `idle` and `run` ease the speed to theirs; `stopAt` follows the braking
 * curve `v = min(cruise, sqrt(2 * decel * remaining))`, so it stops exactly at the goal, never
 * runs past it and never turns back.
 */
export function stepRotary(state: RotaryState, params: RotaryParams, dt: number): void {
  if (state.mode === "stopAt") {
    const remaining = state.goal - state.angle;
    if (remaining <= params.toleranceRad) {
      state.angle = Math.max(state.angle, state.goal);
      state.speed = 0;
      return;
    }
    const target = Math.min(params.stopCruiseRadS, Math.sqrt(2 * params.decelRadS2 * remaining));
    state.speed = ramp(state.speed, target, params.accelRadS2 * dt, params.decelRadS2 * dt);
    const step = state.speed * dt;
    if (step >= remaining - params.toleranceRad) {
      state.angle = state.goal;
      state.speed = 0;
    } else {
      state.angle += step;
    }
    return;
  }
  const target = state.mode === "run" ? params.runRadS : params.idleRadS;
  state.speed = ramp(state.speed, target, params.accelRadS2 * dt, params.decelRadS2 * dt);
  state.angle += state.speed * dt;
}

/** The pendulum of the swinging ship: the time it has swung and how wide it swings. */
export interface PendulumState {
  /** Seconds into the swing (kept inside one period); 0 at rest. */
  clock: number;
  /** The swing's amplitude (radians); 0 at rest. */
  amplitude: number;
}

export interface PendulumParams {
  periodS: number;
  maxAmplitudeRad: number;
  buildRateRadS: number;
  decayPerS: number;
  restBelowRad: number;
}

export interface PendulumMotionConfig {
  maxAmplitudeDeg: number;
  buildUpS: number;
  decayPerS: number;
  restBelowDeg: number;
}

/** The period of a pendulum of length `armM` (seconds): 2 pi sqrt(L / g). */
export function pendulumPeriodS(armM: number, gravityMps2: number): number {
  return FULL_TURN * Math.sqrt(armM / gravityMps2);
}

export function pendulumParams(
  armM: number,
  gravityMps2: number,
  motion: PendulumMotionConfig,
): PendulumParams {
  const maxAmplitudeRad = degToRad(motion.maxAmplitudeDeg);
  return {
    periodS: pendulumPeriodS(armM, gravityMps2),
    maxAmplitudeRad,
    buildRateRadS: maxAmplitudeRad / motion.buildUpS,
    decayPerS: motion.decayPerS,
    restBelowRad: degToRad(motion.restBelowDeg),
  };
}

export function createPendulum(): PendulumState {
  return { clock: 0, amplitude: 0 };
}

/** The swing angle now (radians; positive towards +x): the amplitude times a sine of the clock. */
export function pendulumAngle(state: PendulumState, params: PendulumParams): number {
  return state.amplitude * Math.sin((FULL_TURN * state.clock) / params.periodS);
}

/** At rest: no swing at all. */
export function isAtRest(state: PendulumState): boolean {
  return state.amplitude === 0;
}

/**
 * One step of the pendulum: `build` while somebody rides (the amplitude grows linearly to its
 * maximum), otherwise it dies down exponentially and is at rest once it is below `restBelowRad`.
 */
export function stepPendulum(
  state: PendulumState,
  params: PendulumParams,
  build: boolean,
  dt: number,
): void {
  if (build) {
    state.amplitude = Math.min(params.maxAmplitudeRad, state.amplitude + params.buildRateRadS * dt);
  } else if (state.amplitude > 0) {
    state.amplitude *= Math.exp(-params.decayPerS * dt);
    if (state.amplitude < params.restBelowRad) state.amplitude = 0;
  }
  if (state.amplitude === 0) {
    state.clock = 0;
    return;
  }
  state.clock = (state.clock + dt) % params.periodS;
}
