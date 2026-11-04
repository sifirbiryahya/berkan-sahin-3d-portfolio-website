import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

import { CONTEXT_RESTORE_TIMEOUT_MS } from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { getProbe } from "./probe";

/**
 * Reacts to WebGL context loss. three.js already re-initialises its state on restore; this only
 * tells the rest of the app (the store pauses the frameloop) and gives up after a timeout, which
 * switches the page to the 2D fallback.
 */
export function ContextLossGuard() {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    const canvas = gl.domElement;
    let giveUp: ReturnType<typeof setTimeout> | undefined;

    const onLost = (event: Event) => {
      event.preventDefault();
      getProbe().contextLosses += 1;
      useSceneStore.getState().setContextLost(true);
      giveUp = setTimeout(
        () => useSceneStore.getState().setStatus("failed"),
        CONTEXT_RESTORE_TIMEOUT_MS,
      );
    };
    const onRestored = () => {
      clearTimeout(giveUp);
      useSceneStore.getState().setContextLost(false);
      gl.shadowMap.needsUpdate = true;
    };

    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      clearTimeout(giveUp);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [gl]);

  return null;
}
