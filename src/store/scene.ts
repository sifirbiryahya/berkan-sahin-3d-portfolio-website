import { create } from "zustand";

import { DEFAULT_QUALITY, type QualityTier } from "@/config/quality";
import type { SimpleReason } from "@/config/settings";

/**
 * State shared between the 3D scene (src/three, writes) and the DOM around it (src/components,
 * reads): loading overlay, fallback and visibility. Only coarse, rarely changing values live here;
 * per-frame data never does (it stays in refs).
 *
 * The store is a module singleton, so it must only be changed from client effects and event
 * handlers, never while rendering on the server.
 */
export type SceneStatus = "unloaded" | "loading" | "ready" | "failed" | "unsupported";

export interface SceneState {
  status: SceneStatus;
  /** drei useProgress, whole percent 0..100. */
  progress: number;
  /** True once the visitor has been on "/": the scene is then kept mounted (hidden elsewhere). */
  hasEnteredSquare: boolean;
  /** WebGL context is currently lost (rendering is paused until it is restored). */
  contextLost: boolean;
  quality: QualityTier;
  /** A coarse-pointer (phone/tablet) device: its quality tier never steps up automatically. */
  touch: boolean;
  /**
   * The tier the URL asked for (`?quality=`), or null. While set, the quality does not step up on
   * its own (the visitor chose); it still steps down when the frame rate collapses.
   */
  qualityOverride: QualityTier | null;
  /** `?fx=off`: no post-processing whatever the tier. */
  fxOff: boolean;
  /**
   * Why the square runs without the 3D scene while the status is "unsupported" (stage 9): "unsupported"
   * is a real limitation (no WebGL2), "setting" and "device" are simple mode, chosen or started by
   * itself. Null while the scene runs or has not been decided yet.
   */
  simpleReason: SimpleReason | null;
  /**
   * Simple mode was switched on while the scene ran: the canvas stays mounted, paused and hidden
   * (like on an interior page) instead of being unmounted, because a renderer that is disposed
   * cannot be freed completely (three keeps its context alive through a shared texture) and every
   * round trip would leak a WebGL context. Switching simple mode off resumes the same canvas.
   */
  retained: boolean;
  /** A modal (the settings dialog) is open: the scene is not drawn meanwhile, and not reachable. */
  paused: boolean;
}

export interface SceneActions {
  /** First visit to "/": start loading the scene. */
  enterSquare: () => void;
  setStatus: (status: SceneStatus) => void;
  setProgress: (progress: number) => void;
  setContextLost: (lost: boolean) => void;
  setQuality: (quality: QualityTier) => void;
  setTouch: (touch: boolean) => void;
  /** Called once with what the URL asked for (the starting tier is set separately). */
  setOverrides: (overrides: { quality: QualityTier | null; fxOff: boolean }) => void;
  /** The square will not run the 3D scene (status "unsupported"); the reason picks the wording. */
  setSimple: (reason: SimpleReason) => void;
  /**
   * Simple mode was left for 3D. A kept canvas simply resumes ("ready" again); otherwise back to
   * "nothing decided yet" so the square starts the scene.
   */
  leaveSimple: () => void;
  setPaused: (paused: boolean) => void;
  reset: () => void;
}

const INITIAL_STATE: SceneState = {
  status: "unloaded",
  progress: 0,
  hasEnteredSquare: false,
  contextLost: false,
  quality: DEFAULT_QUALITY,
  touch: false,
  qualityOverride: null,
  fxOff: false,
  simpleReason: null,
  retained: false,
  paused: false,
};

export const useSceneStore = create<SceneState & SceneActions>()((set) => ({
  ...INITIAL_STATE,
  enterSquare: () => set({ hasEnteredSquare: true, status: "loading" }),
  setStatus: (status) => set({ status }),
  setProgress: (progress) => set({ progress }),
  setContextLost: (contextLost) => set({ contextLost }),
  setQuality: (quality) => set({ quality }),
  setTouch: (touch) => set({ touch }),
  setOverrides: ({ quality, fxOff }) => set({ qualityOverride: quality, fxOff }),
  setSimple: (simpleReason) =>
    set((state) => ({
      status: "unsupported",
      simpleReason,
      // Only a scene that is up is worth keeping; one still loading is dropped as before.
      retained: state.retained || state.status === "ready",
    })),
  leaveSimple: () =>
    set((state) =>
      state.retained
        ? { status: "ready", simpleReason: null, retained: false }
        : { status: "unloaded", progress: 0, hasEnteredSquare: false, simpleReason: null },
    ),
  setPaused: (paused) => set({ paused }),
  reset: () => set(INITIAL_STATE),
}));

/**
 * Can the scene render, or will it never? "dead": WebGL is missing, the scene failed or its context
 * is gone for good. "ready": rendering. "pending": still loading, or the context is lost for now.
 */
export function sceneLife(state: Pick<SceneState, "status" | "contextLost">): SceneLife {
  if (state.status === "failed" || state.status === "unsupported") return "dead";
  return state.status === "ready" && !state.contextLost ? "ready" : "pending";
}

export type SceneLife = "ready" | "pending" | "dead";
