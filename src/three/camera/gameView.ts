import { BALLOON_CAMERA, stallPoint } from "@/config/lunapark/balloonStall";
import { CAMERA } from "@/config/camera";
import { degToRad, type Vec3 } from "@/lib/geometry";

import type { RigPose } from "./rigMath";

/**
 * The camera of the balloon game (stage 18): in front of the stall, as far as the whole board needs on
 * this screen (`aspect`: width over height). On a tall screen it looks lower, so the board stands in
 * the upper half, over the game's panel and buttons. Written into `out`.
 */
export function gamePose(aspect: number, out: RigPose): RigPose {
  const { eye, minDistanceM, halfWidthM, lookAt, tallBelowAspect } = BALLOON_CAMERA;
  const halfHeight = Math.tan(degToRad(CAMERA.fovDeg) / 2);
  const distance = Math.max(minDistanceM, halfWidthM / (halfHeight * aspect));
  stallPoint(eye.x, eye.y, lookAt.z + distance, out.position);
  stallPoint(lookAt.x, aspect < tallBelowAspect ? lookAt.tallY : lookAt.y, lookAt.z, out.lookAt);
  return out;
}

function mixInto(from: Vec3, to: Vec3, share: number): void {
  from.x += (to.x - from.x) * share;
  from.y += (to.y - from.y) * share;
  from.z += (to.z - from.z) * share;
}

/** Moves `pose` a share (0..1) of the way to `goal`. */
export function mixPose(pose: RigPose, goal: RigPose, share: number): void {
  mixInto(pose.position, goal.position, share);
  mixInto(pose.lookAt, goal.lookAt, share);
}
