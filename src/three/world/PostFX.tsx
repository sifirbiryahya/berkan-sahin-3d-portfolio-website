import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode, type EffectComposer as ComposerImpl } from "postprocessing";
import { useEffect, useState } from "react";
import type { WebGLRenderer } from "three";

import { LIGHTING } from "@/config/lighting";
import { POSTFX } from "@/config/postfx";
import { FRAME_PRIORITY } from "@/config/scene";
import { useSceneStore } from "@/store/scene";

import { getProbe } from "../core/probe";
import { setGlassBloomGain, type MaterialSet } from "../materials/createMaterialSet";

const TONE_MAPPING_MODE = {
  neutral: ToneMappingMode.NEUTRAL,
  aces: ToneMappingMode.ACES_FILMIC,
} as const;

/** The composer's buffers are half-float: without a renderable half-float format it cannot work. */
const HALF_FLOAT_EXTENSIONS = ["EXT_color_buffer_float", "EXT_color_buffer_half_float"] as const;

function canRenderHalfFloat(gl: WebGLRenderer): boolean {
  return HALF_FLOAT_EXTENSIONS.some((name) => gl.extensions.has(name));
}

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

export interface PostFXProps {
  materials: MaterialSet;
}

/**
 * Ambient occlusion, bloom, vignette and tone mapping for the `high` tier. Loaded lazily (its own chunk, requested
 * only when the tier has it); the parent unmounts it when the tier drops or the visitor opts out,
 * which disposes the composer, its passes and its render targets and hands rendering back to R3F.
 *
 * Render takeover: <EffectComposer> renders at a positive `useFrame` priority, which switches R3F's
 * own render off. Three things keep that safe:
 * - it mounts only after "ready", so it never competes with ReadySignal's precompile hold;
 * - it is `enabled` (positive priority) only once the composer exists, so R3F keeps rendering until
 *   then and no frame is skipped;
 * - label projection runs at a negative priority, before the composer draws.
 * The renderer's own tone mapping is switched off by the composer (it cannot apply to render
 * targets), so a ToneMapping effect closes the chain with the same operator and exposure.
 */
export default function PostFX({ materials }: PostFXProps) {
  const ready = useSceneStore((state) => state.status === "ready");
  const gl = useThree((state) => state.gl);
  // The composer hands itself over once it is built (before that the ref value is not an object).
  const [composer, setComposer] = useState<ComposerImpl | null>(null);

  if (!ready || !canRenderHalfFloat(gl)) return null;

  const { bloom, vignette, ao } = POSTFX;
  return (
    <>
      <EffectComposer
        ref={setComposer}
        enabled={Boolean(composer)}
        renderPriority={FRAME_PRIORITY.postFx}
        multisampling={POSTFX.multisampling}
      >
        <N8AO
          aoRadius={ao.radius}
          distanceFalloff={ao.distanceFalloff}
          intensity={ao.intensity}
          quality={ao.quality}
          halfRes={ao.halfRes}
          depthAwareUpsampling
        />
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
