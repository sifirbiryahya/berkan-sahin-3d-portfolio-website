import { LOAD_PROGRESS_SHARES, PROGRESS_MAX_PERCENT } from "@/config/scene";

/** The parts of loading that make up the one percentage the overlay shows. */
export type LoadPart = keyof typeof LOAD_PROGRESS_SHARES;

/** Finished share of each part, 0..1. */
export type LoadParts = Record<LoadPart, number>;

const PARTS = Object.keys(LOAD_PROGRESS_SHARES) as LoadPart[];

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Whole percent 0..100 from the finished share of each part, weighted by the configured shares. */
export function combineProgress(
  parts: LoadParts,
  shares: Record<LoadPart, number> = LOAD_PROGRESS_SHARES,
): number {
  let total = 0;
  let shareSum = 0;
  for (const part of PARTS) {
    total += clamp01(parts[part]) * shares[part];
    shareSum += shares[part];
  }
  return shareSum > 0 ? Math.round((total / shareSum) * PROGRESS_MAX_PERCENT) : 0;
}

export interface LoadTracker {
  /** Sets the finished share of a part (0..1, it never goes back) and publishes the new percent. */
  report: (part: LoadPart, fraction: number) => void;
  /** The percent published last. */
  current: () => number;
}

/**
 * Keeps the finished share of every loading part and publishes ONE monotonic percentage: a part
 * never goes back (a smaller report is ignored) and the published percent only grows, so the bar
 * cannot jump backwards when a later part starts at zero.
 */
export function createLoadTracker(publish: (percent: number) => void): LoadTracker {
  const parts = Object.fromEntries(PARTS.map((part) => [part, 0])) as LoadParts;
  let published = 0;
  return {
    report: (part, fraction) => {
      parts[part] = Math.max(parts[part], clamp01(fraction));
      const percent = Math.max(published, combineProgress(parts));
      if (percent === published) return;
      published = percent;
      publish(percent);
    },
    current: () => published,
  };
}
