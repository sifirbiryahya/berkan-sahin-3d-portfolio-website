import { Vector3 } from "three";

import { LIGHTING } from "@/config/lighting";
import { degToRad } from "@/lib/geometry";

const HALF_TURN_DEG = 180;

/** Unit vector from the scene towards the sun (azimuth 0 = south/+z, 90 = east/+x). */
export function sunDirection(target = new Vector3()): Vector3 {
  const azimuth = degToRad(LIGHTING.sun.azimuthDeg);
  const elevation = degToRad(LIGHTING.sun.elevationDeg);
  return target.set(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(azimuth) * Math.cos(elevation),
  );
}

/**
 * Unit vector from the scene towards the sun that is drawn in the sky (and glints on the sea). It is
 * not the light's direction (`sunDirection`): see `LIGHTING.sky`.
 */
export function skySunDirection(target = new Vector3()): Vector3 {
  const azimuth = degToRad(LIGHTING.sky.sun.azimuthDeg);
  const elevation = degToRad(LIGHTING.sky.sun.elevationDeg);
  return target.set(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(azimuth) * Math.cos(elevation),
  );
}

/** The drawn sun's compass angle on the ground (0 = east, 90 = north, like the mountain arc), in degrees. */
export function skySunArcAngleDeg(): number {
  const direction = skySunDirection();
  return (Math.atan2(-direction.z, direction.x) * HALF_TURN_DEG) / Math.PI;
}
