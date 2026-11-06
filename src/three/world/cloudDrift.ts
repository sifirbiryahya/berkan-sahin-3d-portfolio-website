import { CLOUDS } from "@/config/sky";
import { degToRad, FULL_TURN } from "@/lib/geometry";

/**
 * Turn of the cloud ring about the plaza at `timeS` seconds: a slow sine, so the clouds swing back
 * and forth around where they started and never drift out of the sun's side for good. 0 at time 0.
 */
export function cloudDriftAngle(timeS: number): number {
  const { amplitudeDeg, periodS } = CLOUDS.drift;
  return Math.sin((timeS / periodS) * FULL_TURN) * degToRad(amplitudeDeg);
}
