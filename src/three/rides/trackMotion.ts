/**
 * How the roller coaster's train moves along its closed track (stage 18), in pure maths. The only
 * coordinate is `s`, the metres along the line from where the front car stands at the station; the
 * train rolls by its own weight (energy is kept but for the wheels and the air), a chain pulls it up
 * the climbs, and it brakes in the station. Nothing here allocates per step.
 */

export interface TrackMotion {
  gravityMps2: number;
  rolling: number;
  dragPerM: number;
  liftMps: number;
  liftMps2: number;
  stationM: number;
  brakeMps2: number;
  passMps: number;
  creepMps: number;
  /** Longer frames are cut into steps of this length, so the motion does not depend on the frame rate. */
  stepS: number;
}

export interface TrackParams extends TrackMotion {
  /** The track's length once round. */
  lengthM: number;
  /** Heights of evenly spaced points of the line, once round. */
  heights: readonly number[];
  /** How far behind the front car the train's last car is. */
  trainM: number;
}

export interface TrackState {
  /** Metres from the station's stop, in [0, lengthM). */
  s: number;
  speed: number;
  /** It is braking to a stop in the station (decided once it is sure to stop in the distance left). */
  halting: boolean;
}

export function createTrack(): TrackState {
  return { s: 0, speed: 0, halting: false };
}

export function trackAtRest(state: TrackState): boolean {
  return state.s === 0 && state.speed === 0;
}

/** Puts the train at the station at once (reduced motion). */
export function parkTrack(state: TrackState): void {
  state.s = 0;
  state.speed = 0;
  state.halting = false;
}

/** The height of the line at `s` (any number: the track is closed). */
export function trackHeight(params: TrackParams, s: number): number {
  const { heights, lengthM } = params;
  const count = heights.length;
  const at = (((s / lengthM) % 1) + 1) * count;
  const index = Math.floor(at);
  const from = heights[index % count] ?? 0;
  const to = heights[(index + 1) % count] ?? 0;
  return from + (to - from) * (at - index);
}

/** The speed from which the train still stops, or slows to `endMps`, within `leftM`. */
function envelopeMps(leftM: number, endMps: number, brakeMps2: number): number {
  return Math.sqrt(endMps * endMps + 2 * brakeMps2 * Math.max(leftM, 0));
}

function step(state: TrackState, params: TrackParams, keepRunning: boolean, dt: number): void {
  const { gravityMps2, lengthM, trainM, stationM, brakeMps2 } = params;
  if (!keepRunning && trackAtRest(state)) return;
  // The weight pulls the whole train: the slope is the drop from its front to its tail.
  const drop =
    (trackHeight(params, state.s - trainM) - trackHeight(params, state.s)) / Math.max(trainM, 1);
  const { speed } = state;
  let next = speed + (gravityMps2 * (drop - params.rolling) - params.dragPerM * speed * speed) * dt;
  // The chain: never slower than its own pull, eased up to it.
  if (next < params.liftMps) {
    next = Math.max(next, Math.min(speed + params.liftMps2 * dt, params.liftMps));
  }
  const left = lengthM - state.s;
  if (left <= stationM) {
    if (keepRunning) state.halting = false;
    else state.halting ||= speed <= envelopeMps(left, 0, brakeMps2);
    const cap = envelopeMps(left, state.halting ? 0 : params.passMps, brakeMps2);
    next = Math.min(next, cap);
    if (state.halting) next = Math.max(next, params.creepMps);
  } else {
    state.halting = false;
  }
  state.speed = next;
  state.s += next * dt;
  if (state.s < lengthM) return;
  if (state.halting) parkTrack(state);
  else state.s -= lengthM;
}

/**
 * One frame of the train: it goes round and round while `keepRunning`; otherwise it goes on to the
 * station and stops there (at once at rest when it already stands there).
 */
export function stepTrack(
  state: TrackState,
  params: TrackParams,
  keepRunning: boolean,
  dt: number,
): void {
  let left = dt;
  while (left > 0) {
    step(state, params, keepRunning, Math.min(left, params.stepS));
    left -= params.stepS;
  }
}
