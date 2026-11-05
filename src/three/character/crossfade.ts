import type { AnimationAction } from "three";

import type { CharacterAnimation } from "./animationState";

/** Finds the playing clip for an animation; null or undefined when the model has no such clip. */
export type ActionLookup = (animation: CharacterAnimation) => AnimationAction | null | undefined;

export interface CrossfadeState {
  /** The animation that is playing now (null before the first one). */
  current: CharacterAnimation | null;
}

export function createCrossfadeState(): CrossfadeState {
  return { current: null };
}

/**
 * Switches to `target`, fading the clip that plays out and the new one in over `durationS` (the
 * pattern drei documents for `useAnimations`). Does nothing when `target` already plays. With no
 * clip for it (the capsule placeholder has none) only the state changes, so nothing is retried.
 * Returns true when a fade was started.
 */
export function crossfadeTo(
  state: CrossfadeState,
  lookup: ActionLookup,
  target: CharacterAnimation,
  durationS: number,
): boolean {
  if (state.current === target) return false;
  const previous = state.current === null ? null : lookup(state.current);
  const next = lookup(target);
  state.current = target;
  if (!next) {
    previous?.fadeOut(durationS);
    return false;
  }
  next.reset().fadeIn(durationS).play();
  previous?.fadeOut(durationS);
  return true;
}
