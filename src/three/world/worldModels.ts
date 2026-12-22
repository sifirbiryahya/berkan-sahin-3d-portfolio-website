import type { QualityTier } from "@/config/quality";
import { DISTRICT_MODEL_IDS, WORLD_MODEL_IDS } from "@/config/models";

import { loadTracker } from "../core/loadTracker";
import { loadModelSet } from "../models/modelCache";
import type { ModelSet } from "../models/modelSet";

/** The models' share of the loading percentage (module level: one function for every mount). */
const reportModelProgress = (fraction: number) => loadTracker.report("models", fraction);

/**
 * The baked models of the square for the tier it is built for (a phone gets the light geometry and
 * the small atlases). The cache of `loadModelSet` is keyed by tier, so a rebuild for another tier
 * loads its own files and the same tier shares one load.
 */
export function loadWorldModels(buildTier: QualityTier): Promise<ModelSet> {
  return loadModelSet(WORLD_MODEL_IDS, reportModelProgress, buildTier);
}

/**
 * The baked models of the districts, loaded after the square is on the screen (stage 17A). It does
 * not report into the loading percentage: the loading screen is already gone.
 */
export function loadDistrictModels(buildTier: QualityTier): Promise<ModelSet> {
  return loadModelSet(DISTRICT_MODEL_IDS, undefined, buildTier);
}
