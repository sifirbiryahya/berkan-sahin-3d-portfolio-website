import type { Group, Object3D } from "three";

import { DISTRICT_LIST, distanceToBox, type DistrictId, type GroundBox } from "@/config/districts";

import { DISTRICT_DETAIL_FLAG } from "@/three/builders/contract";

/** How far districts and their fine detail are drawn (`DISTRICT_SHELL.view`). */
export interface DistrictView {
  hideBeyondM: number;
  hysteresisM: number;
  detailBeyondM: number;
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
  const distance = distanceToBox(box, x, z);
  return wasVisible
    ? distance <= view.hideBeyondM
    : distance <= view.hideBeyondM - view.hysteresisM;
}

/** The limits the detail is tested against, rewritten each call (no allocation per frame). */
const detailView = { hideBeyondM: 0, hysteresisM: 0 };

/** The fine-detail meshes of each district group, found once (a group never changes once built). */
const detailCache = new WeakMap<Group, Object3D[]>();

function detailOf(group: Group): Object3D[] {
  let detail = detailCache.get(group);
  if (!detail) {
    const found: Object3D[] = [];
    group.traverse((object) => {
      if (object.userData[DISTRICT_DETAIL_FLAG] === true) found.push(object);
    });
    detail = found;
    detailCache.set(group, detail);
  }
  return detail;
}

/**
 * Shows or hides every built district for a camera at (x, z), and its fine detail (flagged with
 * `DISTRICT_DETAIL_FLAG`) from nearer (`detailBeyondM`, the same hysteresis). Returns true when a
 * district came back into view: the static shadow map was drawn without it and must be drawn again
 * (the detail casts no shadow, so it never asks for that). No allocation once the detail is found.
 */
export function updateDistrictVisibility(
  groups: ReadonlyMap<DistrictId, Group>,
  x: number,
  z: number,
  view: DistrictView,
): boolean {
  let shown = false;
  for (const district of DISTRICT_LIST) {
    const group = groups.get(district.id);
    if (!group) continue;
    const visible = districtVisible(district.bounds, x, z, group.visible, view);
    if (visible && !group.visible) shown = true;
    group.visible = visible;
    detailView.hideBeyondM = view.detailBeyondM;
    detailView.hysteresisM = view.hysteresisM;
    for (const detail of detailOf(group)) {
      detail.visible = districtVisible(district.bounds, x, z, detail.visible, detailView);
    }
  }
  return shown;
}
