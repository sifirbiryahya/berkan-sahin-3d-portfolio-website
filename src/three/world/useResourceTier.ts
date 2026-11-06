import { useDeferredValue, useState } from "react";

import type { QualityTier } from "@/config/quality";

/**
 * The tier the built resources (world, textures, clouds) are made for. While the tier is free (the
 * frame rate moves it) the resources stay as they were first built: stepping up and down must never
 * rebuild the world or make the sky pop. Once the visitor locks a tier, they follow it.
 */
export function followLockedTier(
  built: QualityTier,
  live: QualityTier,
  locked: boolean,
): QualityTier {
  return locked ? live : built;
}

/**
 * `followLockedTier` as a hook, with the change deferred: the new value is rendered in the
 * background and, because the world build suspends, React keeps showing the previous world until
 * the new one is ready, then swaps. No fallback, no overlay, no frame without a world.
 */
export function useResourceTier(live: QualityTier, locked: boolean): QualityTier {
  const [built, setBuilt] = useState(live);
  const next = followLockedTier(built, live, locked);
  // Remember it, so unlocking later keeps these resources (adjusting state while rendering).
  if (next !== built) setBuilt(next);
  return useDeferredValue(next);
}
