import type { GroundPoint } from "../navigation/shapes";

/**
 * Where the camera of a 16:9 screen would stand, on the ground plane. A narrow screen's camera
 * orbits at `fitScale` times the zoom (4.66 on a 390 x 844 phone: about 110 m behind the
 * character), so its own position says little about what the visitor is near. The small props of
 * the square, its animals and the districts' fine detail are shown or hidden from this point
 * instead, so a phone hides exactly what a desktop hides (stage 16F): measured from the real camera
 * with limits grown by the scale, a phone drew every flower of the square from the far districts.
 */
const eye: GroundPoint = { x: 0, z: 0 };

/** Written by the camera rig: the followed point, the camera's place and the fit scale it orbits at. */
export function setReferenceEye(focus: GroundPoint, camera: GroundPoint, fitScale: number): void {
  eye.x = focus.x + (camera.x - focus.x) / fitScale;
  eye.z = focus.z + (camera.z - focus.z) / fitScale;
}

/** The reference camera's place of this frame (one object, rewritten by the rig). */
export function referenceEye(): Readonly<GroundPoint> {
  return eye;
}
