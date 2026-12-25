import { WEBGL_PROBE } from "@/config/ui";

/** Minimal slice of `Document` this module needs (so tests can pass a fake). */
export interface CanvasFactory {
  createElement: (tag: "canvas") => HTMLCanvasElement;
}

/**
 * Can this browser create a WebGL2 context? Uses a throwaway canvas and releases its context
 * right away. It needs no three.js, so the scene bundle is only requested when this passes.
 *
 * `failIfMajorPerformanceCaveat` is deliberately not set: software rendering (headless CI,
 * old GPUs) still counts as supported; the PerformanceMonitor lowers quality if it is slow.
 */
export function canCreateWebGL2(factory: CanvasFactory = document): boolean {
  try {
    const canvas = factory.createElement("canvas");
    const context = canvas.getContext("webgl2");
    if (!context) return false;
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

let cachedSupport: boolean | null = null;

/**
 * `canCreateWebGL2` once per page: creating a context is not free, and a click handler should not
 * pay for it twice. (A browser does not gain WebGL2 while a page is open.)
 */
export function webgl2Supported(): boolean {
  cachedSupport ??= canCreateWebGL2();
  return cachedSupport;
}

/** Whether the answer is already in: asking then costs nothing. */
export function webgl2Known(): boolean {
  return cachedSupport !== null;
}

/**
 * Asks at the browser's next idle moment instead of now, and calls `done` then. A page that needs
 * the answer sooner simply asks (`webgl2Supported`). Returns the cancel function.
 */
export function probeWebgl2WhenIdle(done: () => void): () => void {
  const probe = () => {
    webgl2Supported();
    done();
  };
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(probe, { timeout: WEBGL_PROBE.timeoutMs });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = setTimeout(probe, WEBGL_PROBE.fallbackMs);
  return () => clearTimeout(timer);
}

/** For tests. */
export function resetWebgl2Cache(): void {
  cachedSupport = null;
}
