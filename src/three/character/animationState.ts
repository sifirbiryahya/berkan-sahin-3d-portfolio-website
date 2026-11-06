/** The two states the character's pose is mixed from (see `pose.ts`). */
export type CharacterAnimation = "idle" | "walk";

export interface WalkThresholds {
  walkEnterMps: number;
  walkExitMps: number;
}

/**
 * Idle or walk for a ground speed, with hysteresis: walking starts above `walkEnterMps` and ends
 * below `walkExitMps` (a lower number), so a speed hovering around one threshold does not flicker
 * between the poses.
 */
export function nextAnimation(
  current: CharacterAnimation,
  speedMps: number,
  thresholds: WalkThresholds,
): CharacterAnimation {
  if (current === "idle") return speedMps > thresholds.walkEnterMps ? "walk" : "idle";
  return speedMps < thresholds.walkExitMps ? "idle" : "walk";
}
