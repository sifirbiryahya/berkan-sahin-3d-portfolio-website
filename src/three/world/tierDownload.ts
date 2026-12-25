import type { ModelSet } from "../models/modelSet";
import type { ScheduleFn } from "./districtLoad";

/**
 * Gets everything the world of another quality tier is made of before the scene changes over to it
 * (stage 20D): the old world, districts included, stays on the screen while it downloads. Framework
 * free: what to load, the model holds and the timers are passed in, so it is tested without a
 * browser.
 */

export interface TierDownloadOptions {
  /** The model sets of the new world and its districts: held from their arrival until the cancel. */
  models: () => readonly Promise<ModelSet>[];
  /** The other files it is made of; rejects when one cannot be had. */
  files: () => Promise<unknown>;
  hold: (set: ModelSet) => void;
  release: (set: ModelSet) => void;
  /** Everything is in: the world can be built. */
  onReady: () => void;
  /** Something cannot be had (offline): the old world is to stay. Its models are let go. */
  onFailed?: (error: unknown) => void;
  schedule?: ScheduleFn;
}

const scheduleTimeout: ScheduleFn = (task, delayMs) => {
  const timer = setTimeout(task, delayMs);
  return () => clearTimeout(timer);
};

/**
 * Starts one download and returns its cancel function, to be called when another tier is asked for
 * or the scene goes. The holds are given back two tasks later, as in `startDistrictLoad`: whoever
 * shares a cached load takes its own hold first, so a set is never freed under it.
 */
export function startTierDownload({
  models,
  files,
  hold,
  release,
  onReady,
  onFailed,
  schedule = scheduleTimeout,
}: TierDownloadOptions): () => void {
  let cancelled = false;
  const held: ModelSet[] = [];
  const releaseLater = (set: ModelSet) => {
    schedule(() => schedule(() => release(set), 0), 0);
  };
  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    for (const set of held.splice(0)) releaseLater(set);
  };
  const loads = models().map((load) =>
    load.then((set) => {
      hold(set);
      // Too late: nobody waits for it any more.
      if (cancelled) releaseLater(set);
      else held.push(set);
    }),
  );
  Promise.all([files(), ...loads])
    .then(() => {
      if (!cancelled) onReady();
    })
    .catch((error: unknown) => {
      if (cancelled) return;
      cancel();
      onFailed?.(error);
    });
  return cancel;
}
