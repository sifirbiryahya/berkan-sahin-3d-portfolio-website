import { MODEL_STALL } from "@/config/models";

/** Notices that a group of downloads has stopped moving. */
export interface StallWatch {
  /** Resolves once nothing has arrived for `MODEL_STALL.checks` checks in a row. */
  stalled: Promise<void>;
  /** Something arrived (a file, or a piece of one): the count starts again. */
  touch: () => void;
  /** The downloads are over: stop checking (`stalled` then never resolves). */
  stop: () => void;
}

/**
 * A request can hang without ever failing (a phone that changes networks). The watch counts quiet
 * checks instead of running one long timer: a phone that was asleep wakes up to one late check, not
 * to an expired limit. A model's download reports every piece, a picture only its arrival: one picture
 * that takes longer than the whole limit still counts as stuck.
 */
export function watchForStall(): StallWatch {
  let quietChecks = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => clearInterval(timer);
  const stalled = new Promise<void>((resolve) => {
    timer = setInterval(() => {
      quietChecks += 1;
      if (quietChecks < MODEL_STALL.checks) return;
      stop();
      resolve();
    }, MODEL_STALL.checkEveryMs);
  });
  return {
    stalled,
    touch: () => {
      quietChecks = 0;
    },
    stop,
  };
}
