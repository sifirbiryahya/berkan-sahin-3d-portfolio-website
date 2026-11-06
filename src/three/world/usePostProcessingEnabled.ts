import { POSTFX } from "@/config/postfx";
import type { QualityTier } from "@/config/quality";
import { shouldRunPostProcessing } from "@/lib/postfx";
import { useSceneStore } from "@/store/scene";

import { useMediaQuery } from "../core/useMediaQuery";
import { useReducedMotion } from "../core/useReducedMotion";

/**
 * Whether the bloom/vignette composer should be mounted for `tier`: the tier has it, and the
 * visitor did not switch it off (`?fx=off`, read once into the store), asked for less motion
 * (the operating system or the "Hareketi azalt" setting, through the one `useReducedMotion`) or
 * asked for less data. All of it is followed live, so changing any of them unmounts (or mounts)
 * the composer.
 */
export function usePostProcessingEnabled(tier: QualityTier): boolean {
  const fxOff = useSceneStore((state) => state.fxOff);
  const reducedMotion = useReducedMotion();
  const reducedData = useMediaQuery(POSTFX.reducedDataQuery);
  return shouldRunPostProcessing({ tier, fxOff, reducedMotion, reducedData });
}
