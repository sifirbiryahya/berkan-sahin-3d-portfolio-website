import type { ModelSet } from "../models/modelSet";

/**
 * Gets the districts' models once the square is on the screen (stage 17A): the download starts in
 * the next task (starting dozens of requests in this one would hold up the loading screen's end by
 * that much), the pause that keeps the build out of the first interactions runs beside it, and when both
 * are over the build starts at the next idle moment. Framework free: the loader, the model holds and
 * the timers are passed in, so it is tested without a browser.
 */

/** Runs `task` after `delayMs`; returns the cancel function. */
export type ScheduleFn = (task: () => void, delayMs: number) => () => void;

export interface DistrictLoadOptions {
  load: () => Promise<ModelSet>;
  hold: (set: ModelSet) => void;
  release: (set: ModelSet) => void;
  delayMs: number;
  whenIdle: (task: () => void) => () => void;
  onReady: (set: ModelSet) => void;
  /** The models could not be loaded: nothing will be built. */
  onFailed?: () => void;
  schedule?: ScheduleFn;
}

const scheduleTimeout: ScheduleFn = (task, delayMs) => {
  const timer = setTimeout(task, delayMs);
  return () => clearTimeout(timer);
};

/**
 * Starts one run and returns its cancel function, to be called after whatever was built from the set
 * has been disposed. Every run takes its own hold the moment the set arrives (also a cancelled one),
 * and gives it back two tasks after it is cancelled: a run that replaced it (React re-running the
 * effect) shares the same cached load and takes its hold first, so the set is never freed under it,
 * and a load nobody wants any more does not stay in memory.
 */
export function startDistrictLoad({
  load,
  hold,
  release,
  delayMs,
  whenIdle,
  onReady,
  onFailed,
  schedule = scheduleTimeout,
}: DistrictLoadOptions): () => void {
  let cancelled = false;
  let held: ModelSet | null = null;
  let waited = false;
  let cancelIdle: () => void = () => undefined;
  // Two tasks later: a run that replaces this one asks for the models in the next task.
  const releaseLater = (set: ModelSet) => {
    schedule(() => schedule(() => release(set), 0), 0);
  };
  const buildWhenBoth = () => {
    const set = held;
    if (cancelled || !waited || set === null) return;
    cancelIdle = whenIdle(() => onReady(set));
  };

  const cancelDelay = schedule(() => {
    waited = true;
    buildWhenBoth();
  }, delayMs);
  const cancelStart = schedule(() => {
    load()
      .then((set) => {
        hold(set);
        if (cancelled) {
          releaseLater(set);
          return;
        }
        held = set;
        buildWhenBoth();
      })
      .catch((error: unknown) => {
        // The square stays as it is; say why in the console.
        console.error("[districts] The district models could not be loaded.", error);
        if (!cancelled) onFailed?.();
      });
  }, 0);

  return () => {
    if (cancelled) return;
    cancelled = true;
    cancelStart();
    cancelDelay();
    cancelIdle();
    if (held !== null) releaseLater(held);
    held = null;
  };
}
