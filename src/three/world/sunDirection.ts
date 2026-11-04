import { Vector3 } from "three";

import { LIGHTING } from "@/config/lighting";
import { degToRad } from "@/lib/geometry";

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
