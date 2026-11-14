import { distanceToBox, type GroundBox } from "@/config/districts";

/**
 * Is something drawn, seen from a camera at (x, z)? It is hidden beyond `limitM` from its ground
 * `box` and shown again only once the camera is `hysteresisM` closer than that, so a camera hovering
 * at the limit does not make it flicker. The one rule behind the districts, their fine detail and
 * the square's small props. Pure; no allocation.
 */
export function detailVisible(
  box: GroundBox,
  x: number,
  z: number,
  wasVisible: boolean,
  limitM: number,
  hysteresisM: number,
): boolean {
  const distance = distanceToBox(box, x, z);
  return wasVisible ? distance <= limitM : distance <= limitM - hysteresisM;
}
