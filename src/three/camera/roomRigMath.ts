import { ROOM_CAMERA } from "@/config/interiorRooms";
import { degToRad, type Vec3 } from "@/lib/geometry";

import { projectToScreen, type RoomSize } from "../builders/roomLayout";
import { cameraOffset, clamp, type RigPose } from "./rigMath";

/**
 * Pure maths of the room camera (no three.js, so it is unit-tested). The camera looks into the room
 * through its open front, from above; `RoomCameraRig.tsx` applies the pose each frame.
 */

/** The camera always stands straight in front of the room. */
const AZIMUTH_DEG = 0;

/** The eight corners of the room's box: what has to fit on the screen. */
export function roomCorners(shell: RoomSize): Vec3[] {
  const corners: Vec3[] = [];
  for (const x of [-shell.width / 2, shell.width / 2]) {
    for (const y of [0, shell.height]) {
      for (const z of [-shell.depth / 2, shell.depth / 2]) corners.push({ x, y, z });
    }
  }
  return corners;
}

export interface RoomFit {
  elevationDeg: number;
  lookAt: Vec3;
  marginShare: number;
  distance: { min: number; max: number; steps: number };
}

function fits(
  distance: number,
  aspect: number,
  fovDeg: number,
  points: readonly Vec3[],
  fit: RoomFit,
): boolean {
  const offset = cameraOffset(distance, fit.elevationDeg, AZIMUTH_DEG);
  const camera = {
    position: {
      x: fit.lookAt.x + offset.x,
      y: fit.lookAt.y + offset.y,
      z: fit.lookAt.z + offset.z,
    },
    target: fit.lookAt,
    fovDeg,
  };
  const low = fit.marginShare;
  const high = 1 - fit.marginShare;
  return points.every((point) => {
    const screen = projectToScreen(camera, aspect, point);
    return (
      screen !== null && screen.x >= low && screen.x <= high && screen.y >= low && screen.y <= high
    );
  });
}

/**
 * The nearest distance from which every point is on the screen with the margin to spare, found by
 * bisection between the configured limits (farther always shows more). A narrow phone screen gives
 * a larger distance than a wide one.
 */
export function fitRoomDistance(
  aspect: number,
  fovDeg: number,
  points: readonly Vec3[],
  fit: RoomFit = ROOM_CAMERA,
): number {
  let near = fit.distance.min;
  let far = fit.distance.max;
  if (!fits(far, aspect, fovDeg, points, fit)) return far;
  if (fits(near, aspect, fovDeg, points, fit)) return near;
  for (let step = 0; step < fit.distance.steps; step += 1) {
    const middle = (near + far) / 2;
    if (fits(middle, aspect, fovDeg, points, fit)) far = middle;
    else near = middle;
  }
  return far;
}

/** How far the zoom is in: 0 = the whole room, 1 = as close as it goes. */
export function zoomInShare(goal: number, min: number, max: number): number {
  return max > min ? clamp((max - goal) / (max - min), 0, 1) : 0;
}

export interface RoomRigConfig {
  elevationDeg: number;
  lookAt: Vec3;
  followHeightM: number;
  minZoomShare: number;
}

/**
 * Writes the camera pose into `out` (nothing is allocated). With the whole room in view
 * (`zoomIn` 0) the camera rests on the room's own look-at point; zooming in brings it closer and
 * moves the look-at point onto the character, so close up the camera follows the walk.
 */
export function writeRoomRigPose(
  player: { x: number; z: number },
  zoomIn: number,
  fitDistance: number,
  out: RigPose,
  config: RoomRigConfig = ROOM_CAMERA,
): RigPose {
  const share = clamp(zoomIn, 0, 1);
  const { lookAt } = config;
  out.lookAt.x = lookAt.x + (player.x - lookAt.x) * share;
  out.lookAt.y = lookAt.y + (config.followHeightM - lookAt.y) * share;
  out.lookAt.z = lookAt.z + (player.z - lookAt.z) * share;
  const distance = fitDistance * (1 + (config.minZoomShare - 1) * share);
  const offset = cameraOffset(distance, config.elevationDeg, AZIMUTH_DEG);
  out.position.x = out.lookAt.x + offset.x;
  out.position.y = out.lookAt.y + offset.y;
  out.position.z = out.lookAt.z + offset.z;
  return out;
}

export interface ScreenFocus {
  /** The picture takes at most these shares of the frame's width and height. */
  widthShare: number;
  heightShare: number;
  /** The camera looks at the picture from this far above its level. */
  elevationDeg: number;
}

/**
 * Writes into `out` the pose from which a picture on a wall can be read: straight in front of it,
 * a little above (so the character standing before it does not cover it), as near as it takes for
 * the picture to fill its share of the frame. `centre` is the middle of the picture, `normal` the
 * unit vector from the wall into the room.
 */
export function writeScreenFocusPose(
  centre: Vec3,
  normal: { x: number; z: number },
  size: { width: number; height: number },
  aspect: number,
  fovDeg: number,
  focus: ScreenFocus,
  out: RigPose,
): RigPose {
  const halfTan = Math.tan(degToRad(fovDeg) / 2);
  const forWidth = size.width / (focus.widthShare * 2 * halfTan * aspect);
  const forHeight = size.height / (focus.heightShare * 2 * halfTan);
  const distance = Math.max(forWidth, forHeight);
  const elevation = degToRad(focus.elevationDeg);
  const level = Math.cos(elevation) * distance;
  out.lookAt.x = centre.x;
  out.lookAt.y = centre.y;
  out.lookAt.z = centre.z;
  out.position.x = centre.x + normal.x * level;
  out.position.y = centre.y + Math.sin(elevation) * distance;
  out.position.z = centre.z + normal.z * level;
  return out;
}

/** Moves `pose` towards `goal` by `share` (0 leaves it, 1 puts it there), in place. */
export function mixPose(pose: RigPose, goal: RigPose, share: number): RigPose {
  const t = clamp(share, 0, 1);
  pose.position.x += (goal.position.x - pose.position.x) * t;
  pose.position.y += (goal.position.y - pose.position.y) * t;
  pose.position.z += (goal.position.z - pose.position.z) * t;
  pose.lookAt.x += (goal.lookAt.x - pose.lookAt.x) * t;
  pose.lookAt.y += (goal.lookAt.y - pose.lookAt.y) * t;
  pose.lookAt.z += (goal.lookAt.z - pose.lookAt.z) * t;
  return pose;
}

/** The part of the canvas that is not covered by the page's menu, in CSS pixels. */
export interface ViewInsets {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ViewFrame {
  /** Size of the part that shows the room. */
  width: number;
  height: number;
  /** Where the whole canvas starts, relative to that part (zero or negative). */
  offsetX: number;
  offsetY: number;
}

/**
 * The frame the room is fitted to: the canvas less the insets (never smaller than a share of the
 * canvas, so absurd insets cannot collapse it). The camera renders this frame's view and the canvas
 * around it shows what lies beside (three's view offset with a negative origin).
 */
export function viewFrame(
  width: number,
  height: number,
  insets: ViewInsets,
  minShare: number,
  out: ViewFrame = { width: 0, height: 0, offsetX: 0, offsetY: 0 },
): ViewFrame {
  const frameWidth = Math.max(width - insets.left - insets.right, width * minShare);
  const frameHeight = Math.max(height - insets.top - insets.bottom, height * minShare);
  out.width = frameWidth;
  out.height = frameHeight;
  out.offsetX = -Math.min(insets.left, width - frameWidth);
  out.offsetY = -Math.min(insets.top, height - frameHeight);
  return out;
}
