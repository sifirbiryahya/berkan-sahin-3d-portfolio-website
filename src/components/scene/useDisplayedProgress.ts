import { useEffect, useRef, useState } from "react";

import { LOADING_DISPLAY, MAX_FRAME_DT_S } from "@/config/scene";
import { stepDisplayedProgress } from "@/lib/loadingDisplay";

/**
 * The percentage the loading screen shows: it eases towards the real percentage frame by frame
 * instead of jumping with every report. Under reduced motion it is the real percentage itself. The
 * animation frame loop only runs while the displayed value is behind the real one.
 */
export function useDisplayedProgress(target: number, reduceMotion: boolean): number {
  const [displayed, setDisplayed] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    // A target that is not a number would never be reached: leave the dial where it is.
    if (reduceMotion || !Number.isFinite(target)) return undefined;
    let frame = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      const dt =
        last === null ? 0 : Math.min(MAX_FRAME_DT_S, (now - last) / LOADING_DISPLAY.msPerSecond);
      last = now;
      const next = stepDisplayedProgress(current.current, target, dt);
      current.current = next;
      setDisplayed(next);
      if (next !== target) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, reduceMotion]);

  return reduceMotion ? target : displayed;
}
