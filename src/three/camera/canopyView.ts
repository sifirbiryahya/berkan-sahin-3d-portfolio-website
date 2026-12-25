import { CAMERA } from "@/config/camera";
import { degToRad, radToDeg, type Vec3 } from "@/lib/geometry";

import type { PlayerSim } from "../character/playerSim";
import { clamp } from "./rigMath";

/**
 * The camera rising over a roof of the fun fair (`CAMERA.canopy`: the carousel's since stage 19C, the
 * fun house's and the circus tent's since 20D, then the roller coaster's bow) when the line from it to the walking character would
 * pass through it. The camera is due south of the character
 * (azimuth 0), so only a roof south of the character can be in the way.
 */

/** The activities with a view of their own, which this leaves alone. */
const OWN_VIEW: readonly PlayerSim["activity"]["kind"][] = ["driving", "riding", "playing"];

/** Does the camera follow the character's walk (not a ride, a vehicle or the balloon game)? */
export function followsWalk(activity: PlayerSim["activity"]["kind"]): boolean {
  return !OWN_VIEW.includes(activity);
}

/**
 * How many degrees higher the camera has to be than `elevationDeg` to see the character standing at
 * `character` over the roof, from `orbitM` away. 0 where the roof is not in the way.
 */
export function canopyRaiseDeg(
  activity: PlayerSim["activity"]["kind"],
  character: { x: number; z: number },
  elevationDeg: number,
  orbitM: number,
): number {
  if (!followsWalk(activity)) return 0;
  return Math.max(
    ...CAMERA.canopy.roofs.map((roof) => raiseOverDeg(roof, character, elevationDeg, orbitM)),
  );
}

type Roof = (typeof CAMERA.canopy.roofs)[number];

/** The same for one of the roofs. */
function raiseOverDeg(
  { radiusM, clearM, ...center }: Roof,
  character: { x: number; z: number },
  elevationDeg: number,
  orbitM: number,
): number {
  const { headM, fadeM, maxElevationDeg } = CAMERA.canopy;
  const aside = Math.abs(character.x - center.x);
  const sideShare = clamp((radiusM + fadeM - aside) / fadeM, 0, 1);
  if (sideShare === 0) return 0;
  // How far south of the character the roof begins; none once they are under it or past it.
  const halfChordM = Math.sqrt(Math.max(0, radiusM ** 2 - aside ** 2));
  const gapM = center.z - halfChordM - character.z;
  if (gapM <= 0) return 0;
  const reachM = orbitM * Math.cos(degToRad(elevationDeg));
  const reachShare = clamp((reachM - gapM) / fadeM, 0, 1);
  const neededDeg = radToDeg(Math.atan2(clearM - headM, gapM));
  const raise = Math.min(neededDeg, maxElevationDeg) - elevationDeg;
  return Math.max(0, raise) * sideShare * reachShare;
}

/**
 * Tilts the view of a camera that has risen by `raiseDeg` down by as much, so that `focus` stays
 * where it is on the screen: moves `lookAt` (the point looked at without that) to match. `orbitM`
 * and `elevationDeg` are the camera's orbit round `focus` before it rose. The point stays as far in
 * front of the camera on the ground as it was, so the view cannot turn round, whatever the zoom.
 */
export function tiltRaisedLook(
  focus: Vec3,
  lookAt: Vec3,
  orbitM: number,
  elevationDeg: number,
  raiseDeg: number,
): void {
  if (raiseDeg === 0) return;
  const before = degToRad(elevationDeg);
  const raised = degToRad(elevationDeg + raiseDeg);
  const reachM = orbitM * Math.cos(before) - (lookAt.z - focus.z);
  const pitch = Math.atan2(orbitM * Math.sin(before) - (lookAt.y - focus.y), reachM);
  lookAt.y = focus.y + orbitM * Math.sin(raised) - reachM * Math.tan(pitch + degToRad(raiseDeg));
  lookAt.z = focus.z + orbitM * Math.cos(raised) - reachM;
}
