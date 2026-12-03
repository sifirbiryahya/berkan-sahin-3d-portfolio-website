import { hasLowVariant } from "@/config/models";
import { DEFAULT_QUALITY, type QualityTier } from "@/config/quality";

import { loadModels } from "./loadModels";
import type { ModelSet } from "./modelSet";

/**
 * React's `use()` reads `status` and `value` from a promise it has not seen yet. Setting them
 * ourselves means a finished load is returned at once instead of suspending one more time.
 */
type TrackedPromise<T> = Promise<T> & { status?: "fulfilled"; value?: T };

const loads = new Map<string, TrackedPromise<ModelSet>>();
/** How many world builds hold each loaded set; the last release frees it. */
const holders = new Map<ModelSet, number>();

/**
 * The cache key of a load: the ids, and the quality tier when a model among them has a `low`
 * variant (an atlas model's file and pictures, or a simplified vertex-colour model's file, depend on
 * the tier; the square's vertex-colour models do not).
 */
function keyOf(ids: readonly string[], tier: QualityTier): string {
  const tiered = ids.some(hasLowVariant);
  return `${tiered ? `${tier}:` : ""}${[...ids].sort().join("|")}`;
}

/**
 * The loaded models for a list of ids: one load per distinct list, shared by every caller (the
 * square is rebuilt for another quality tier and must not download its models again; only models
 * with a `low` variant, whose files depend on the `tier`, load once per tier). Never rejects: models that fail
 * are missing from the set.
 */
export function loadModelSet(
  ids: readonly string[],
  onProgress?: (fraction: number) => void,
  tier: QualityTier = DEFAULT_QUALITY,
): Promise<ModelSet> {
  const key = keyOf(ids, tier);
  const existing = loads.get(key);
  if (existing) return existing;
  const promise: TrackedPromise<ModelSet> = loadModels(ids, onProgress, tier).then((set) => {
    promise.status = "fulfilled";
    promise.value = set;
    return set;
  });
  loads.set(key, promise);
  return promise;
}

/** A world build keeps using a loaded set: it is freed when every holder has released it. */
export function holdModelSet(set: ModelSet): void {
  holders.set(set, (holders.get(set) ?? 0) + 1);
}

/** Forgets the cached load of a set (the next load of its ids downloads again). */
function forget(set: ModelSet): void {
  for (const [key, promise] of loads) {
    if (promise.value === set) loads.delete(key);
  }
}

/**
 * Releases one hold; the last release frees the geometries and forgets the load. A release without
 * a hold (a double release, or a release after the set was already freed) does nothing, so it can
 * never take away the hold of another owner.
 */
export function releaseModelSet(set: ModelSet): void {
  const held = holders.get(set);
  if (held === undefined) return;
  if (held > 1) {
    holders.set(set, held - 1);
    return;
  }
  holders.delete(set);
  set.dispose();
  forget(set);
}

/** Number of loads currently cached (tests and diagnostics). */
export function cachedModelLoads(): number {
  return loads.size;
}

/**
 * Frees a loaded set that nobody holds (a load nobody wanted after all): a set with a holder is
 * left alone, the holder frees it. Nothing in the scene calls this on a set another request may
 * still be about to use (that is what `holdModelSet` is for); it is the cleanup for a load that
 * was never held.
 */
export function discardModelSetIfUnheld(set: ModelSet): void {
  if (holders.has(set)) return;
  set.dispose();
  forget(set);
}
