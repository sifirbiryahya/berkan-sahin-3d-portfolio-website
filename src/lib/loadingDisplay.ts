import { LOADING_DISPLAY, LOADING_STAGES, PROGRESS_MAX_PERCENT } from "@/config/scene";

/** Label of the loading stage the real percentage is in (the last stage past the end). */
export function loadingStageLabel(percent: number): string {
  const stage = LOADING_STAGES.find((candidate) => percent < candidate.untilPercent);
  return (stage ?? LOADING_STAGES[2]).label;
}

/**
 * One animation step of the displayed percentage towards the real one. It eases (fast when far,
 * slow when near) but never slower than the configured minimum speed, lands exactly on the target
 * and follows a lower target at once (a new load starts again from zero).
 */
export function stepDisplayedProgress(
  displayed: number,
  target: number,
  dtSeconds: number,
): number {
  if (!Number.isFinite(displayed) || !Number.isFinite(target)) return 0;
  if (target <= displayed) return target;
  const { easeRate, minSpeedPerSecond, snapDistance, finishSeconds } = LOADING_DISPLAY;
  // A finished load must not leave the dial behind: it catches up fast.
  const floorSpeed =
    target >= PROGRESS_MAX_PERCENT ? PROGRESS_MAX_PERCENT / finishSeconds : minSpeedPerSecond;
  const eased = (target - displayed) * (1 - Math.exp(-easeRate * Math.max(0, dtSeconds)));
  const advance = Math.max(eased, floorSpeed * Math.max(0, dtSeconds));
  const next = Math.min(target, displayed + advance);
  return target - next < snapDistance ? target : next;
}

/**
 * Rotation of the compass needle in degrees (clockwise positive): off north at 0 %, pointing north
 * at 100 %.
 */
export function needleAngleDeg(displayedPercent: number): number {
  const done = Math.min(1, Math.max(0, displayedPercent / PROGRESS_MAX_PERCENT));
  return -LOADING_DISPLAY.needleStartOffsetDeg * (1 - done);
}
