import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode, type EffectComposer as ComposerImpl } from "postprocessing";
import { useEffect, useState } from "react";

import { LIGHTING } from "@/config/lighting";
import { POSTFX } from "@/config/postfx";
import { FRAME_PRIORITY, SHADER_COMPILE_TIMEOUT_MS } from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { canRenderHalfFloat } from "../core/halfFloat";
import { PARALLEL_COMPILE_EXTENSION, precompileAsync, setComposerTarget } from "../core/precompile";
import { getProbe } from "../core/probe";
import { setGlassBloomGain, type MaterialSet } from "../materials/createMaterialSet";

const TONE_MAPPING_MODE = {
  neutral: ToneMappingMode.NEUTRAL,
  aces: ToneMappingMode.ACES_FILMIC,
} as const;

/**
 * Things that must hold exactly as long as the composer renders, and be undone when it goes:
 * - the renderer's counters are no longer reset by every pass (the composer renders several times
 *   per frame): they reset once per frame, so the probe still reports the whole frame;
 * - the glowing glass is brighter than the bloom threshold, so only it (and the sun) blooms.
 */
function ComposerSession({ materials }: { materials: MaterialSet }) {
  const getState = useThree((state) => state.get);

  useEffect(() => {
    const { info } = getState().gl;
    info.autoReset = false;
    info.reset();
    getProbe().postfx = true;
    return () => {
      info.autoReset = true;
      info.reset();
      getProbe().postfx = false;
    };
  }, [getState]);

  useEffect(() => {
    // The time of day writes the glass colour every frame and multiplies this gain in.
    setGlassBloomGain(materials, POSTFX.glassGain);
    return () => setGlassBloomGain(materials, 1);
  }, [materials]);

  useFrame(({ gl }) => gl.info.reset(), FRAME_PRIORITY.postFxReset);

  return null;
}

/**
 * Builds the programs the composer will draw the scene with (linear output, no tone mapping: see
 * `setComposerTarget`) in parallel, as soon as the composer exists, and says when they are ready.
 * The composer only takes over then, so its first frame does not compile them on the main thread.
 * Until then R3F keeps drawing to the canvas. The target stays registered while the composer
 * lives, so the districts that are built later compile for it as well. Gives up waiting after
 * `SHADER_COMPILE_TIMEOUT_MS` (the composer then takes over and compiles what is left itself).
 */
function useComposerPrecompile(composer: ComposerImpl | null): boolean {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const [compiled, setCompiled] = useState(false);

  useEffect(() => {
    if (!composer) return undefined;
    let cancelled = false;
    setComposerTarget(composer.inputBuffer);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, SHADER_COMPILE_TIMEOUT_MS);
    });
    const compile = gl.extensions.has(PARALLEL_COMPILE_EXTENSION)
      ? precompileAsync(gl, scene, camera, scene)
      : Promise.resolve();
    void Promise.race([compile, timeout]).then(() => {
      clearTimeout(timer);
      if (!cancelled) setCompiled(true);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      setComposerTarget(null);
      setCompiled(false);
    };
  }, [composer, gl, scene, camera]);

  return compiled;
}

export interface PostFXProps {
  materials: MaterialSet;
}

/**
 * Bloom, vignette and tone mapping for the `high` tier. Loaded lazily (its own chunk, requested
 * only when the tier has it); the parent unmounts it when the tier drops or the visitor opts out,
 * which disposes the composer, its passes and its render targets and hands rendering back to R3F.
 *
 * Render takeover: <EffectComposer> renders at a positive `useFrame` priority, which switches R3F's
 * own render off. Three things keep that safe:
 * - it mounts only after "ready", so it never competes with ReadySignal's precompile hold;
 * - it is `enabled` (positive priority) only once the composer exists and the programs it draws
 *   with are compiled (`useComposerPrecompile`), so R3F keeps rendering until then and no frame is
 *   skipped or stalled on a shader;
 * - label projection runs at a negative priority, before the composer draws.
 * The renderer's own tone mapping is switched off by the composer (it cannot apply to render
 * targets), so a ToneMapping effect closes the chain with the same operator and exposure.
 */
export default function PostFX({ materials }: PostFXProps) {
  const ready = useSceneStore((state) => state.status === "ready");
  const gl = useThree((state) => state.gl);
  // The composer hands itself over once it is built (before that the ref value is not an object).
  const [composer, setComposer] = useState<ComposerImpl | null>(null);
  const compiled = useComposerPrecompile(composer);

  if (!ready || !canRenderHalfFloat(gl)) return null;

  const { bloom, vignette } = POSTFX;
  return (
    <>
      <EffectComposer
        ref={setComposer}
        enabled={Boolean(composer) && compiled}
        renderPriority={FRAME_PRIORITY.postFx}
        multisampling={POSTFX.multisampling}
      >
        <Bloom
          mipmapBlur
          intensity={bloom.intensity}
          luminanceThreshold={bloom.luminanceThreshold}
          luminanceSmoothing={bloom.luminanceSmoothing}
          radius={bloom.radius}
          levels={bloom.levels}
        />
        <Vignette offset={vignette.offset} darkness={vignette.darkness} />
        <ToneMapping mode={TONE_MAPPING_MODE[LIGHTING.toneMapping]} />
      </EffectComposer>
      {composer ? <ComposerSession materials={materials} /> : null}
    </>
  );
}
