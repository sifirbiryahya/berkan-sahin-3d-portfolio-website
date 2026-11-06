import { CAMERA } from "@/config/camera";
import type { WalkBounds } from "@/config/navigation";
import { degToRad, type Vec3 } from "@/lib/geometry";

/**
 * Pure maths of the follow camera (no three.js, so it is unit-tested). `CameraRig.tsx` feeds it the
 * target, the zoom and the screen aspect each frame and applies the result to the camera.
 */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** `WheelEvent.deltaMode` values. */
const DOM_DELTA_LINE = 1;
const DOM_DELTA_PAGE = 2;

/** A wheel delta in pixels, whatever unit the browser reports it in (pixels, lines or pages). */
export function wheelPixels(delta: number, deltaMode: number): number {
  if (deltaMode === DOM_DELTA_LINE) return delta * CAMERA.wheelLinePixels;
  if (deltaMode === DOM_DELTA_PAGE) return delta * CAMERA.wheelPagePixels;
  return delta;
}

/** Zoom in/out: the new distance after a wheel movement, kept inside the allowed range. */
export function zoomDistance(current: number, wheelNotches: number): number {
  const { min, max } = CAMERA.distance;
  return clamp(current + wheelNotches * CAMERA.wheelZoomStep, min, max);
}

/** 0 on a landscape screen, growing to 1 on a phone held upright (`CAMERA.portrait.fullAspect`). */
export function portraitBlend(aspect: number): number {
  const { fullAspect } = CAMERA.portrait;
  return clamp((CAMERA.referenceAspect - aspect) / (CAMERA.referenceAspect - fullAspect), 0, 1);
}

/**
 * Elevation angle for a distance: `atMinDistance` when zoomed in, `atMaxDistance` when out, plus
 * the portrait boost on a narrow screen (`aspect` defaults to the reference: no boost).
 */
export function elevationForDistance(distance: number, aspect = CAMERA.referenceAspect): number {
  const { min, max } = CAMERA.distance;
  const { atMinDistance, atMaxDistance } = CAMERA.elevationDeg;
  const t = clamp((distance - min) / (max - min), 0, 1);
  return (
    atMinDistance +
    (atMaxDistance - atMinDistance) * t +
    CAMERA.portrait.elevationBoostDeg * portraitBlend(aspect)
  );
}

/** How far ahead of the target the camera looks (metres, negative = north): shorter on a narrow screen. */
export function lookAheadZ(aspect: number): number {
  const share = 1 + (CAMERA.portrait.lookAheadShare - 1) * portraitBlend(aspect);
  return CAMERA.lookAtOffset.z * share;
}

/**
 * A portrait screen shows less of the world sideways (the field of view is vertical), so the
 * camera backs off: distance * clamp(referenceAspect / aspect, 1, portraitScaleMax).
 */
export function distanceForAspect(distance: number, aspect: number): number {
  const scale = clamp(CAMERA.referenceAspect / aspect, 1, CAMERA.portraitScaleMax);
  return distance * scale;
}

/** Camera position relative to the target for an orbit distance, elevation and azimuth. */
export function cameraOffset(distance: number, elevationDeg: number, azimuthDeg: number): Vec3 {
  const elevation = degToRad(elevationDeg);
  const azimuth = degToRad(azimuthDeg);
  const horizontal = Math.cos(elevation) * distance;
  // Azimuth 0 puts the camera on +z (south), looking towards -z.
  return {
    x: Math.sin(azimuth) * horizontal,
    y: Math.sin(elevation) * distance,
    z: Math.cos(azimuth) * horizontal,
  };
}

/** Frame-rate independent smoothing: moves `current` towards `target` at `rate` per second. */
export function damp(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

/**
 * The camera looks a little east of the target so the harbour shows on the right (docs/design/01).
 * A portrait screen is narrow, so the shift shrinks with the aspect ratio and the west side (CV
 * house) is not pushed out of frame.
 */
export function lookAtShiftX(aspect: number): number {
  return CAMERA.lookAtOffset.x * clamp(aspect / CAMERA.referenceAspect, 0, 1);
}

/**
 * Keeps the point the camera follows inside the walkable bounds, pulled in by `inset` on every
 * side, so the view never swings out over the sea or the far lawn. Bounds smaller than twice the
 * inset collapse to their centre. Writes into `out` (no allocation) and returns it.
 */
export function clampFollowTarget(
  target: { x: number; z: number },
  bounds: WalkBounds,
  inset: number,
  out: { x: number; z: number },
): { x: number; z: number } {
  out.x = clampAxis(target.x, bounds.minX + inset, bounds.maxX - inset);
  out.z = clampAxis(target.z, bounds.minZ + inset, bounds.maxZ - inset);
  return out;
}

function clampAxis(value: number, min: number, max: number): number {
  return min > max ? (min + max) / 2 : clamp(value, min, max);
}

export interface RigPose {
  position: Vec3;
  lookAt: Vec3;
}

/** The camera pose for a target point, a (smoothed) zoom distance and the screen aspect. */
export function rigPose(target: Vec3, zoom: number, aspect: number): RigPose {
  const distance = distanceForAspect(zoom, aspect);
  const offset = cameraOffset(distance, elevationForDistance(zoom, aspect), CAMERA.azimuthDeg);
  return {
    position: { x: target.x + offset.x, y: target.y + offset.y, z: target.z + offset.z },
    lookAt: {
      x: target.x + lookAtShiftX(aspect),
      y: target.y + CAMERA.lookAtOffset.y,
      z: target.z + lookAheadZ(aspect),
    },
  };
}

/**
 * Same result as `rigPose`, written into `out` without creating objects: the camera rig calls it
 * every frame.
 */
export function writeRigPose(target: Vec3, zoom: number, aspect: number, out: RigPose): RigPose {
  const distance = distanceForAspect(zoom, aspect);
  const elevation = degToRad(elevationForDistance(zoom, aspect));
  const azimuth = degToRad(CAMERA.azimuthDeg);
  const horizontal = Math.cos(elevation) * distance;
  out.position.x = target.x + Math.sin(azimuth) * horizontal;
  out.position.y = target.y + Math.sin(elevation) * distance;
  out.position.z = target.z + Math.cos(azimuth) * horizontal;
  out.lookAt.x = target.x + lookAtShiftX(aspect);
  out.lookAt.y = target.y + CAMERA.lookAtOffset.y;
  out.lookAt.z = target.z + lookAheadZ(aspect);
  return out;
}

/**
 * Where the dolly ends and the curve it follows (docs/adr/0010): `position` / `lookAt` at the door,
 * `control` the bend that makes the last stretch run straight out of the door.
 */
export interface DollyGoal {
  position: Vec3;
  control: Vec3;
  lookAt: Vec3;
}

/**
 * The dolly goal for a door: the camera ends `standoffM` in front of the door, at eye height,
 * looking at its middle. `doorPoint` is on the wall at the door, `yawDeg` the way the door faces.
 */
export function dollyGoal(
  doorPoint: Vec3,
  yawDeg: number,
  config: {
    standoffM: number;
    eyeHeightM: number;
    lookHeightM: number;
    approachM: number;
    controlHeightM: number;
  },
): DollyGoal {
  const yaw = degToRad(yawDeg);
  const nx = Math.sin(yaw);
  const nz = Math.cos(yaw);
  const base = doorPoint.y;
  return {
    position: {
      x: doorPoint.x + nx * config.standoffM,
      y: base + config.eyeHeightM,
      z: doorPoint.z + nz * config.standoffM,
    },
    control: {
      x: doorPoint.x + nx * (config.standoffM + config.approachM),
      y: base + config.controlHeightM,
      z: doorPoint.z + nz * (config.standoffM + config.approachM),
    },
    lookAt: { x: doorPoint.x, y: base + config.lookHeightM, z: doorPoint.z },
  };
}

/**
 * Moves a pose along the dolly, in place (the camera rig calls it every frame): `amount` 0 leaves
 * the follow camera as it is, 1 puts it at the goal. The position follows a quadratic curve from
 * where it was through the goal's control point, the look-at point moves in a straight line.
 */
export function applyDolly(pose: RigPose, amount: number, goal: DollyGoal): void {
  const t = clamp(amount, 0, 1);
  if (t === 0) return;
  const a = (1 - t) * (1 - t);
  const b = 2 * (1 - t) * t;
  const c = t * t;
  const { position, lookAt } = pose;
  position.x = a * position.x + b * goal.control.x + c * goal.position.x;
  position.y = a * position.y + b * goal.control.y + c * goal.position.y;
  position.z = a * position.z + b * goal.control.z + c * goal.position.z;
  lookAt.x += (goal.lookAt.x - lookAt.x) * t;
  lookAt.y += (goal.lookAt.y - lookAt.y) * t;
  lookAt.z += (goal.lookAt.z - lookAt.z) * t;
}
