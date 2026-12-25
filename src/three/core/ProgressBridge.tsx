import { useProgress } from "@react-three/drei";
import { useEffect } from "react";

import { PROGRESS_MAX_PERCENT } from "@/config/scene";

import { loadTracker } from "./loadTracker";

function report(progress: number): void {
  loadTracker.report("textures", progress / PROGRESS_MAX_PERCENT);
}

/**
 * Feeds drei's texture loading progress into the combined loading percentage (the build and the
 * shader precompile report the rest, see `loadTracker`). It subscribes to drei's store instead of
 * reading it with the hook: a load can start while another component renders (a room asks for its
 * models with `use`), and a state change of this component then is a React error.
 */
export function ProgressBridge() {
  useEffect(() => {
    report(useProgress.getState().progress);
    return useProgress.subscribe((state) => report(state.progress));
  }, []);

  return null;
}
