import type { CharacterAnimation } from "./animationState";

/**
 * The mix between the idle and the walk pose as one number: 0 = idle, 1 = walk. It moves linearly
 * towards the state that is wanted, so the speed of the change does not depend on the frame rate.
 */
export interface CrossfadeState {
  walkWeight: number;
}

export function createCrossfadeState(): CrossfadeState {
  return { walkWeight: 0 };
}

/**
 * One step of the crossfade towards `target`: the weight moves by `deltaS / durationS` (a whole
 * change takes `durationS`); with a zero duration (reduced motion) it jumps. Returns the new walk
 * weight, 0..1.
 */
export function stepCrossfade(
  state: CrossfadeState,
  target: CharacterAnimation,
  deltaS: number,
  durationS: number,
): number {
  const goal = target === "walk" ? 1 : 0;
  if (durationS <= 0) {
    state.walkWeight = goal;
    return goal;
  }
  const step = Math.max(deltaS, 0) / durationS;
  state.walkWeight =
    goal > state.walkWeight
      ? Math.min(goal, state.walkWeight + step)
      : Math.max(goal, state.walkWeight - step);
  return state.walkWeight;
}
