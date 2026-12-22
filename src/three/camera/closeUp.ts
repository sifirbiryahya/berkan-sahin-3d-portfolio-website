import { CAMERA } from "@/config/camera";
import type { DistrictId } from "@/config/districts";

import type { PlayerSim } from "../character/playerSim";
import { fitScaleForAspect } from "./framing";
import { damp } from "./rigMath";

/**
 * The closer camera of stage 12F (`CAMERA.closeUp`): on a narrow screen the camera orbits at the
 * screen's fit scale (up to 8 times the zoom), which makes a boat only 30 to 40 px wide. While the
 * character drives, rides or is on the pier the scale is capped, blended in and out so the camera
 * glides. The visibility limits of the districts and of the square's large props grow with the scale in use, so
 * they read the capped one too (`fitScaleInUse`): a closer camera hides far things sooner.
 */

/** The activities that ask for the closer camera: driving the boat and riding a fun-fair ride (stage 12F). */
const CLOSE_UP_ACTIVITIES: readonly PlayerSim["activity"]["kind"][] = ["driving", "riding"];
/** The districts in which the camera is closer whatever the character does. */
const CLOSE_UP_DISTRICTS: readonly DistrictId[] = ["pier"];

/** Does the character's situation ask for the closer camera? `districtId` is where it stands, or null. */
export function wantsCloseUp(
  activityKind: PlayerSim["activity"]["kind"],
  districtId: DistrictId | null,
): boolean {
  if (CLOSE_UP_ACTIVITIES.includes(activityKind)) return true;
  return districtId !== null && CLOSE_UP_DISTRICTS.includes(districtId);
}

/**
 * The fit scale with the cap blended in: `blend` 0 is `fitScale` untouched, 1 is the scale capped at
 * `CAMERA.closeUp.maxFitScale` (never above `fitScale`: a wide screen has nothing to cap).
 */
export function closeUpScale(fitScale: number, blend: number): number {
  const capped = Math.min(fitScale, CAMERA.closeUp.maxFitScale);
  return fitScale + (capped - fitScale) * blend;
}

/** The next blend: towards 1 while the closer camera is wanted, else towards 0 (`snap`: at once). */
export function stepCloseUpBlend(
  blend: number,
  wanted: boolean,
  dt: number,
  snap: boolean,
): number {
  const goal = wanted ? 1 : 0;
  return snap ? goal : damp(blend, goal, CAMERA.closeUp.smoothing, dt);
}

/** The blend in use this frame: written by the camera rig, read by the visibility frame callbacks. */
const inUse = { blend: 0 };

export function setCloseUpBlend(blend: number): void {
  inUse.blend = blend;
}

/** `fitScaleForAspect` with the closer camera's cap: what the camera really orbits at right now. */
export function fitScaleInUse(aspect: number): number {
  return closeUpScale(fitScaleForAspect(aspect), inUse.blend);
}
