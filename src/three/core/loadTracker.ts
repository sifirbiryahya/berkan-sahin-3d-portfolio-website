import { useSceneStore } from "@/store/scene";

import { createLoadTracker } from "../world/loadProgress";

/**
 * The one loading percentage of the scene: textures, staged build and shader precompile report
 * into it and it writes the monotonic result to the scene store for the DOM overlay.
 */
export const loadTracker = createLoadTracker((percent) => {
  useSceneStore.getState().setProgress(percent);
});
