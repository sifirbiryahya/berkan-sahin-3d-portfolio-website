/** Small pure helpers shared by the procedural builders. */

const SMOOTH_BASE = 3;

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** 0 below `from`, 1 above `to`, a smooth S-curve in between (`from` must differ from `to`). */
export function smoothstep(from: number, to: number, value: number): number {
  const t = clamp01((value - from) / (to - from));
  return t * t * (SMOOTH_BASE - 2 * t);
}
