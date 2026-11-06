import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

import { PROBE_RENDER_EVERY_FRAMES, READY_AFTER_FRAMES } from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { getProbe } from "./probe";

/**
 * Announces "ready" once, after the scene content has mounted and a couple of frames rendered.
 * Place it last inside <Suspense>: drei's useProgress alone cannot say "done" (it stays at 0 when
 * nothing loads). It also asks for one shadow-map update, because the shadows are static.
 */
export function ReadySignal() {
  const setStatus = useSceneStore((state) => state.setStatus);
  const frames = useRef(0);
  const announced = useRef(false);

  useFrame(({ gl }) => {
    const probe = getProbe();
    probe.frames += 1;
    // Also every frame until "ready", so a slow device still reports its counters.
    if (!announced.current || probe.frames % PROBE_RENDER_EVERY_FRAMES === 0) {
      const { render, memory } = gl.info;
      probe.render = {
        calls: render.calls,
        triangles: render.triangles,
        geometries: memory.geometries,
        textures: memory.textures,
      };
    }
    if (announced.current) return;
    frames.current += 1;
    if (frames.current >= READY_AFTER_FRAMES) {
      announced.current = true;
      gl.shadowMap.needsUpdate = true;
      setStatus("ready");
    }
  });

  return null;
}
