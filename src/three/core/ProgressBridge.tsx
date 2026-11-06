import { useProgress } from "@react-three/drei";
import { useEffect } from "react";

import { PROGRESS_MAX_PERCENT } from "@/config/scene";

import { loadTracker } from "./loadTracker";

/**
 * Feeds drei's texture loading progress into the combined loading percentage (the build and the
 * shader precompile report the rest, see `loadTracker`).
 */
export function ProgressBridge() {
  const progress = useProgress((state) => state.progress);

  useEffect(() => {
    loadTracker.report("textures", progress / PROGRESS_MAX_PERCENT);
  }, [progress]);

  return null;
}
