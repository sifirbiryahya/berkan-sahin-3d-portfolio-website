import { CHARACTER } from "@/config/character";

/**
 * Runs `task` when the browser is idle (soon after, where `requestIdleCallback` is missing).
 * Returns the cancel function.
 */
export function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(task);
    return () => window.cancelIdleCallback(handle);
  }
  const timer = setTimeout(task, CHARACTER.input.idleFallbackMs);
  return () => clearTimeout(timer);
}
