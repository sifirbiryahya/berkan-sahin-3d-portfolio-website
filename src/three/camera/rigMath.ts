import { CAMERA } from "@/config/camera";
import { degToRad, type Vec3 } from "@/lib/geometry";

/**
 * Pure maths of the follow camera (no three.js, so it is unit-tested). `CameraRig.tsx` feeds it the
 * target, the zoom and the screen aspect each frame and applies the result to the camera.
 */

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Zoom in/out: the new distance after a wheel movement, kept inside the allowed range. */
export function zoomDistance(current: number, wheelNotches: number): number {
  const { min, max } = CAMERA.distance;
  return clamp(current + wheelNotches * CAMERA.wheelZoomStep, min, max);
}

/** Elevation angle for a distance: `atMinDistance` when zoomed in, `atMaxDistance` when out. */
export function elevationForDistance(distance: number): number {
  const { min, max } = CAMERA.distance;
  const { atMinDistance, atMaxDistance } = CAMERA.elevationDeg;
  const t = clamp((distance - min) / (max - min), 0, 1);
  return atMinDistance + (atMaxDistance - atMinDistance) * t;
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

export interface RigPose {
  position: Vec3;
  lookAt: Vec3;
}

/** The camera pose for a target point, a (smoothed) zoom distance and the screen aspect. */
export function rigPose(target: Vec3, zoom: number, aspect: number): RigPose {
  const distance = distanceForAspect(zoom, aspect);
  const offset = cameraOffset(distance, elevationForDistance(zoom), CAMERA.azimuthDeg);
  return {
    position: { x: target.x + offset.x, y: target.y + offset.y, z: target.z + offset.z },
    lookAt: {
      x: target.x + CAMERA.lookAtOffset.x,
      y: target.y + CAMERA.lookAtOffset.y,
      z: target.z + CAMERA.lookAtOffset.z,
    },
  };
}
