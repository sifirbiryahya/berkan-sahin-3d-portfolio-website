import { useDeferredValue, useEffect, useRef, useState } from "react";

import { DISTRICT_MODEL_IDS, WORLD_MODEL_IDS } from "@/config/models";
import { QUALITY, type QualityTier } from "@/config/quality";

import { listTextureFiles } from "../materials/textures";
import { holdModelSet, releaseModelSet } from "../models/modelCache";
import { startTierDownload } from "./tierDownload";
import { loadDistrictModels, loadWorldModels } from "./worldModels";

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

/** The texture files of a tier, fetched into the browser's cache; rejects when one cannot be had. */
function fetchTextureFiles(tier: QualityTier): Promise<unknown> {
  return Promise.all(
    listTextureFiles(QUALITY[tier].normalMaps).map(async ({ url }) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${response.status} for ${url}`);
      await response.arrayBuffer();
    }),
  );
}

/**
 * `followLockedTier` as a hook. A change is not handed on at once: the new tier's files (models,
 * the districts' too, and textures) are downloaded first, while the old world stays on the screen
 * (`startTierDownload`, stage 20D); if something cannot be had (offline), it stays. Then the value
 * is deferred: the new one is rendered in the background and, because the world build suspends,
 * React keeps showing the previous world until the new one is ready, then swaps. No fallback, no
 * overlay, no frame without a world. Another change meanwhile wins. Nothing is downloaded ahead for
 * the tier the scene started on (stage 17A: its districts come after the square is on the screen).
 */
export function useResourceTier(live: QualityTier, locked: boolean): QualityTier {
  const [built, setBuilt] = useState(live);
  const wanted = followLockedTier(built, live, locked);
  const first = useRef(wanted);
  const changed = useRef(false);

  // Kept while this tier is wanted: the models stay held until the new world holds them itself.
  useEffect(() => {
    if (wanted !== first.current) changed.current = true;
    if (!changed.current) return undefined;
    return startTierDownload({
      models: () => [
        { ids: WORLD_MODEL_IDS, set: loadWorldModels(wanted) },
        { ids: DISTRICT_MODEL_IDS, set: loadDistrictModels(wanted) },
      ],
      files: () => fetchTextureFiles(wanted),
      hold: holdModelSet,
      release: releaseModelSet,
      onReady: () => setBuilt(wanted),
      onFailed: (error) => {
        console.warn(`[quality] The files of "${wanted}" could not be loaded.`, error);
      },
    });
  }, [wanted]);

  return useDeferredValue(built);
}
