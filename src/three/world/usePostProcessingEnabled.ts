import { POSTFX } from "@/config/postfx";
import { REDUCED_MOTION_QUERY } from "@/config/scene";
import type { QualityTier } from "@/config/quality";
import { shouldRunPostProcessing } from "@/lib/postfx";
import { useSceneStore } from "@/store/scene";

import { useMediaQuery } from "../core/useMediaQuery";

/**
 * Whether the bloom/vignette composer should be mounted for `tier`: the tier has it, and the
 * visitor did not switch it off (`?fx=off`, read once into the store), asked for less motion or
 * asked for less data. The media queries are followed live, so changing the system setting
 * unmounts (or mounts) the composer.
 */
export function usePostProcessingEnabled(tier: QualityTier): boolean {
  const fxOff = useSceneStore((state) => state.fxOff);
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const reducedData = useMediaQuery(POSTFX.reducedDataQuery);
  return shouldRunPostProcessing({ tier, fxOff, reducedMotion, reducedData });
}
