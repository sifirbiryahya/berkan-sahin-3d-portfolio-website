import { CAMERA } from "@/config/camera";
import type { DistrictId } from "@/config/districts";

import type { PlayerSim } from "../character/playerSim";
import { fitScaleForAspect } from "./framing";
import { clamp, damp } from "./rigMath";

/**
 * The closer camera of stage 12F (`CAMERA.closeUp`): on a narrow screen the camera orbits at the
 * screen's fit scale (up to 8 times the zoom), which makes a boat only 30 to 40 px wide. While the
 * character drives, rides, is on the pier or works out at a gym station (stage 17B, closer still)
 * the scale is capped, blended in and out so the camera glides. The visibility limits of the
 * districts and of the square's large props grow with the scale in use, so they read the capped one
 * too (`fitScaleInUse`): a closer camera hides far things sooner.
 */

/** The activities that ask for the closer camera: driving a vehicle and riding a fun-fair ride (stage 12F). */
const CLOSE_UP_ACTIVITIES: readonly PlayerSim["activity"]["kind"][] = ["driving", "riding"];
/** The districts in which the camera is closer whatever the character does. */
const CLOSE_UP_DISTRICTS: readonly DistrictId[] = ["pier"];

/**
 * Is the station's view in use? While the character works out, and then while it walks from that
 * station straight to another one (`held`: it was in use the frame before), so the camera stays close
 * instead of going out and in again on the way. A walk to a station from anywhere else, and a walk
 * from a station to anywhere else, has the ordinary view.
 */
export function stationView(activity: PlayerSim["activity"], held: boolean): boolean {
  if (activity.kind === "exercising") return true;
  return held && activity.kind === "heading" && activity.target.kind === "station";
}

/**
 * The cap the character's situation asks for, or null for none. `districtId` is where it stands,
 * `atStation` what `stationView` says. A station counts from the moment it is taken until the
 * character has got off (the way off is part of the exercise); a ride only once it is boarded (not
 * while it waits on the platform).
 */
export function closeUpCap(
  activity: PlayerSim["activity"],
  districtId: DistrictId | null,
  atStation = stationView(activity, false),
): number | null {
  if (atStation) return CAMERA.closeUp.stationMaxFitScale;
  const waiting = activity.kind === "riding" && activity.phase === "waiting";
  if (!waiting && CLOSE_UP_ACTIVITIES.includes(activity.kind)) return CAMERA.closeUp.maxFitScale;
  return districtId !== null && CLOSE_UP_DISTRICTS.includes(districtId)
    ? CAMERA.closeUp.maxFitScale
    : null;
}

/** How far the closer camera is blended in (0..1), the cap it is blended towards and how much nearer it looks. */
export interface CloseUp {
  blend: number;
  cap: number;
  lookNearerM: number;
}

export function createCloseUp(): CloseUp {
  return { blend: 0, cap: CAMERA.closeUp.maxFitScale, lookNearerM: 0 };
}

/** How far a screen of this fit scale counts as narrow: 0 on a laptop, 1 on a phone. */
function narrowness(fitScale: number): number {
  const { from, to } = CAMERA.closeUp.narrow;
  return clamp((fitScale - from) / (to - from), 0, 1);
}

/**
 * The fit scale with the cap blended in: `blend` 0 is `fitScale` untouched, 1 is the scale capped at
 * `cap` (never above `fitScale`) on a narrow screen; a wide one is left alone (`narrowness`).
 */
export function closeUpScale(
  fitScale: number,
  { blend, cap }: Omit<CloseUp, "lookNearerM">,
): number {
  const capped = Math.min(fitScale, cap);
  return fitScale + (capped - fitScale) * blend * narrowness(fitScale);
}

/** How far towards the camera the point it looks at moves (metres; 0 on a wide screen). */
export function closeUpLookNearerM(fitScale: number, { lookNearerM }: CloseUp): number {
  return lookNearerM * narrowness(fitScale);
}

/** Eases how much nearer the camera looks: the station's share while `atStation`, else none. */
export function stepLookNearer(
  state: CloseUp,
  atStation: boolean,
  dt: number,
  snap: boolean,
): void {
  const { smoothing, stationLookNearerM } = CAMERA.closeUp;
  const goal = atStation ? stationLookNearerM : 0;
  state.lookNearerM = snap ? goal : damp(state.lookNearerM, goal, smoothing, dt);
}

/**
 * Moves `state` one frame on (`snap`: at once). `cap` is what is asked for now: the blend goes
 * towards 1 and the cap in force eases to it, so going from one cap to another does not jump. With
 * null the blend goes back to 0 and the cap in force stays until it is out of the picture.
 */
export function stepCloseUp(state: CloseUp, cap: number | null, dt: number, snap: boolean): void {
  const { smoothing, settledBlend } = CAMERA.closeUp;
  if (cap !== null) {
    state.cap = snap || state.blend < settledBlend ? cap : damp(state.cap, cap, smoothing, dt);
  }
  const goal = cap === null ? 0 : 1;
  state.blend = snap ? goal : damp(state.blend, goal, smoothing, dt);
}

/** The closer camera in use this frame: written by the camera rig, read by the visibility frame callbacks. */
const inUse: Omit<CloseUp, "lookNearerM"> = createCloseUp();

export function setCloseUp({ blend, cap }: Omit<CloseUp, "lookNearerM">): void {
  inUse.blend = blend;
  inUse.cap = cap;
}

/** `fitScaleForAspect` with the closer camera's cap: what the camera really orbits at right now. */
export function fitScaleInUse(aspect: number): number {
  return closeUpScale(fitScaleForAspect(aspect), inUse);
}
