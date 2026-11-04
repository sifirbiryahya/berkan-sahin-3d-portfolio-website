import { useProgress } from "@react-three/drei";
import { useEffect } from "react";

import { useSceneStore } from "@/store/scene";

/** Copies drei's loading progress (whole percent) into the scene store for the DOM overlay. */
export function ProgressBridge() {
  const progress = useProgress((state) => state.progress);
  const setProgress = useSceneStore((state) => state.setProgress);

  useEffect(() => {
    setProgress(Math.round(progress));
  }, [progress, setProgress]);

  return null;
}
