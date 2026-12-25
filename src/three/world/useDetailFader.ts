import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";

import { PARALLEL_COMPILE_EXTENSION, precompileAsync } from "../core/precompile";
import { createDetailFader, type DetailFader } from "./detailFade";

/** A fader (`createDetailFader`) for this canvas; it is freed with the component. */
export function useDetailFader(): DetailFader {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const fader = useMemo(
    () =>
      createDetailFader((object) =>
        gl.extensions.has(PARALLEL_COMPILE_EXTENSION)
          ? precompileAsync(gl, object, camera, scene)
          : null,
      ),
    [gl, scene, camera],
  );
  useEffect(() => () => fader.dispose(), [fader]);
  return fader;
}
