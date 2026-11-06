import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";

import {
  FRAME_PRIORITY,
  PROBE_RENDER_EVERY_FRAMES,
  READY_AFTER_FRAMES,
  SHADER_COMPILE_TIMEOUT_MS,
} from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { loadTracker } from "./loadTracker";
import { getProbe } from "./probe";

/**
 * Without this extension `compileAsync` would only wait a fixed time (and three logs a warning),
 * so the precompile is skipped there and the first frame compiles as it always did.
 */
const PARALLEL_COMPILE_EXTENSION = "KHR_parallel_shader_compile";

/**
 * Announces "ready" once, after the scene content has mounted, its shaders are precompiled and a
 * couple of frames rendered. Place it last inside <Suspense>: drei's useProgress alone cannot say
 * "done" (it stays at 0 when nothing loads). It also asks for one shadow-map update, because the
 * shadows are static.
 *
 * Until the precompile has finished, this component holds the render (a positive `useFrame`
 * priority takes rendering over and this one draws nothing), so the first draw does not wait for
 * the shader programs on the main thread; the compile runs in parallel where the browser can.
 * The precompile (`compileAsync`) uses parallel shader compilation where the browser has it, so
 * the first frames do not stall on one program after another. If it fails or takes too long,
 * "ready" is announced anyway.
 */
export function ReadySignal() {
  const setStatus = useSceneStore((state) => state.setStatus);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const frames = useRef(0);
  const announced = useRef(false);
  // Rare, coarse change (once): the frame callback below reads it, and its priority depends on it.
  const [compiled, setCompiled] = useState(false);
  const compileStart = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    // StrictMode runs this effect twice: the clock starts once, with the first run.
    compileStart.current ??= performance.now();
    const started = compileStart.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, SHADER_COMPILE_TIMEOUT_MS);
    });
    // A failed precompile only costs the stall it was meant to avoid: never block "ready" on it.
    const compile = gl.extensions.has(PARALLEL_COMPILE_EXTENSION)
      ? new Promise<unknown>((resolve) => resolve(gl.compileAsync(scene, camera))).catch(
          () => undefined,
        )
      : Promise.resolve();
    void Promise.race([compile, timeout]).then(() => {
      clearTimeout(timer);
      if (cancelled) return;
      getProbe().timing.compileMs = Math.round(performance.now() - started);
      loadTracker.report("compile", 1);
      setCompiled(true);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [gl, scene, camera]);

  useFrame(
    ({ gl: renderer }) => {
      const probe = getProbe();
      probe.frames += 1;
      // Also every frame until "ready", so a slow device still reports its counters.
      if (!announced.current || probe.frames % PROBE_RENDER_EVERY_FRAMES === 0) {
        const { render, memory } = renderer.info;
        probe.render = {
          calls: render.calls,
          triangles: render.triangles,
          geometries: memory.geometries,
          textures: memory.textures,
        };
      }
      if (announced.current || !compiled) return;
      frames.current += 1;
      if (frames.current >= READY_AFTER_FRAMES) {
        announced.current = true;
        renderer.shadowMap.needsUpdate = true;
        setStatus("ready");
      }
    },
    compiled ? 0 : FRAME_PRIORITY.holdRender,
  );

  return null;
}
