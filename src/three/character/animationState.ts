/** The two states a character model animates in (GLTF clips "Idle" and "Walk"). */
export type CharacterAnimation = "idle" | "walk";

export interface WalkThresholds {
  walkEnterMps: number;
  walkExitMps: number;
}

/**
 * Idle or walk for a ground speed, with hysteresis: walking starts above `walkEnterMps` and ends
 * below `walkExitMps` (a lower number), so a speed hovering around one threshold does not flicker
 * between the clips.
 */
export function nextAnimation(
  current: CharacterAnimation,
  speedMps: number,
  thresholds: WalkThresholds,
): CharacterAnimation {
  if (current === "idle") return speedMps > thresholds.walkEnterMps ? "walk" : "idle";
  return speedMps < thresholds.walkExitMps ? "idle" : "walk";
}

/** Playback speed of the walk clip: 1 at the reference speed, in proportion to the ground speed. */
export function walkTimeScale(speedMps: number, referenceSpeedMps: number): number {
  return referenceSpeedMps > 0 ? Math.max(speedMps, 0) / referenceSpeedMps : 1;
}
