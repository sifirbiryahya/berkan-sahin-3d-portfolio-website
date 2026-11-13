import { CHARACTER } from "@/config/character";

/**
 * Runs `task` when the browser is idle (soon after, where `requestIdleCallback` is missing). With
 * `timeoutMs` it runs at the latest after that long even if the browser never idles (a frame loop
 * that always runs). Returns the cancel function.
 */
export function whenIdle(task: () => void, timeoutMs?: number): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(
      task,
      timeoutMs === undefined ? undefined : { timeout: timeoutMs },
    );
    return () => window.cancelIdleCallback(handle);
  }
  const timer = setTimeout(task, CHARACTER.input.idleFallbackMs);
  return () => clearTimeout(timer);
}
