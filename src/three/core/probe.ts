/**
 * Read-only counters the page exposes as `window.__scene`, so end-to-end tests can prove that the
 * canvas keeps its identity across navigation, that frames stop on interior pages and that a lost
 * context is handled. No personal or sensitive data is in here.
 */
export interface SceneProbe {
  /** Frames rendered since the scene mounted. */
  frames: number;
  /** Current render mode of the canvas. */
  frameloop: "always" | "never";
  /** Number of `webglcontextlost` events seen. */
  contextLosses: number;
}

declare global {
  interface Window {
    __scene?: SceneProbe;
  }
}

export function getProbe(): SceneProbe {
  window.__scene ??= { frames: 0, frameloop: "never", contextLosses: 0 };
  return window.__scene;
}
