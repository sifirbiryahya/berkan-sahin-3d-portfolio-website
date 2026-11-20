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

function keyOf(ids: readonly string[]): string {
  return [...ids].sort().join("|");
}

/**
 * The loaded models for a list of ids: one load per distinct list, shared by every caller (the
 * square is rebuilt for another quality tier and must not download its models again). Never
 * rejects: models that fail are missing from the set.
 */
export function loadModelSet(
  ids: readonly string[],
  onProgress?: (fraction: number) => void,
): Promise<ModelSet> {
  const key = keyOf(ids);
  const existing = loads.get(key);
  if (existing) return existing;
  const promise: TrackedPromise<ModelSet> = loadModels(ids, onProgress).then((set) => {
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

/** Releases one hold; the last release frees the geometries and forgets the load. */
export function releaseModelSet(set: ModelSet): void {
  const remaining = (holders.get(set) ?? 1) - 1;
  if (remaining > 0) {
    holders.set(set, remaining);
    return;
  }
  holders.delete(set);
  set.dispose();
  for (const [key, promise] of loads) {
    if (promise.value === set) loads.delete(key);
  }
}

/** Number of loads currently cached (tests and diagnostics). */
export function cachedModelLoads(): number {
  return loads.size;
}
