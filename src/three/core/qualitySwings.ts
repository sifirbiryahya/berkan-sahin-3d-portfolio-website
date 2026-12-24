import type { AutomaticStep } from "@/config/quality";
import { PERFORMANCE_MAX_SWINGS } from "@/config/scene";

/** How often the measured frame rate has turned from good to bad or back. */
export interface SwingCount {
  last: AutomaticStep | null;
  swings: number;
}

export function createSwingCount(): SwingCount {
  return { last: null, swings: 0 };
}

/**
 * Counts one report of the performance monitor; true once the device has swung too often to be
 * stepped up again (it stays true: the count only grows). The same report again (a computer that is simply fast) is not a swing.
 */
export function countSwing(count: SwingCount, step: AutomaticStep): boolean {
  if (count.last !== null && count.last !== step) count.swings += 1;
  count.last = step;
  return count.swings > PERFORMANCE_MAX_SWINGS;
}
