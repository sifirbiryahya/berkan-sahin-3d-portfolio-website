import type { Group } from "three";

import { DISTRICTS, type DistrictId, type GroundBox } from "@/config/districts";

/** Distance on the ground from a point to a box (0 inside it). */
export function groundDistanceToBox(box: GroundBox, x: number, z: number): number {
  const dx = Math.max(box.minX - x, 0, x - box.maxX);
  const dz = Math.max(box.minZ - z, 0, z - box.maxZ);
  return Math.hypot(dx, dz);
}

/**
 * Is a district drawn, seen from a camera at (x, z)? It is hidden beyond `hideBeyondM` and shown
 * again only once the camera is `hysteresisM` closer than that, so a camera hovering at the limit
 * does not make it flicker (docs/adr/0019). three's frustum culling comes on top of this.
 */
export function districtVisible(
  box: GroundBox,
  x: number,
  z: number,
  wasVisible: boolean,
  view: { hideBeyondM: number; hysteresisM: number },
): boolean {
  const distance = groundDistanceToBox(box, x, z);
  return wasVisible
    ? distance <= view.hideBeyondM
    : distance <= view.hideBeyondM - view.hysteresisM;
}

/** Shows or hides every built district for a camera at (x, z). */
export function updateDistrictVisibility(
  groups: ReadonlyMap<DistrictId, Group>,
  x: number,
  z: number,
  view: { hideBeyondM: number; hysteresisM: number },
): void {
  for (const [id, group] of groups) {
    group.visible = districtVisible(DISTRICTS[id].bounds, x, z, group.visible, view);
  }
}
