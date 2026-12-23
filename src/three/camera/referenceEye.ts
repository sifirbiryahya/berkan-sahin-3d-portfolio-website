import { CAMERA } from "@/config/camera";

import type { GroundPoint } from "../navigation/shapes";

export interface ReferenceEye extends GroundPoint {
  /** The camera itself is so far out that nothing small is drawn (`CAMERA.wideView`). */
  wide: boolean;
}

/**
 * Where the camera of a 16:9 screen would stand, on the ground plane. A narrow screen's camera
 * orbits at `fitScale` times the zoom (4.66 on a 390 x 844 phone: about 110 m behind the
 * character), so its own position says little about what the visitor is near. The small props of
 * the square, its animals and the districts' fine detail are shown or hidden from this point
 * instead, so a phone hides exactly what a desktop hides (stage 16F): measured from the real camera
 * with limits grown by the scale, a phone drew every flower of the square from the far districts.
 */
const eye: ReferenceEye = { x: 0, z: 0, wide: false };

/** Written by the camera rig: the followed point, the camera's place and the fit scale it orbits at. */
export function setReferenceEye(focus: GroundPoint, camera: GroundPoint, fitScale: number): void {
  eye.x = focus.x + (camera.x - focus.x) / fitScale;
  eye.z = focus.z + (camera.z - focus.z) / fitScale;
  const { fromM, hysteresisM } = CAMERA.wideView;
  const orbitM = Math.hypot(camera.x - focus.x, camera.z - focus.z);
  eye.wide = orbitM > (eye.wide ? fromM - hysteresisM : fromM);
}

/** The reference camera's place of this frame (one object, rewritten by the rig). */
export function referenceEye(): Readonly<ReferenceEye> {
  return eye;
}
