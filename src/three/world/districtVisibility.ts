import type { Group, Object3D } from "three";

import { DISTRICT_LIST, type DistrictId, type GroundBox } from "@/config/districts";

import { DISTRICT_DETAIL_FLAG } from "@/three/builders/contract";

import { detailVisible } from "./detailVisibility";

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
  return detailVisible(box, x, z, wasVisible, view.hideBeyondM, view.hysteresisM);
}

/**
 * `view` for a screen whose camera orbits `fitScale` times as far out as the reference one
 * (`CAMERA.fit`: 2 to 5 times on a narrow phone), written into `out`: every limit grows with it, as
 * a district looks equally small from that camera at that scaled distance. Without it a zoomed-out
 * phone camera (up to `CAMERA.distance.max` times the scale, 186 m) hid the whole garden while the
 * player stood in it. A 16:9 screen has the scale 1 and keeps `view`. No allocation.
 */
export function districtViewFor(
  fitScale: number,
  out: DistrictView,
  view: DistrictView,
): DistrictView {
  out.hideBeyondM = view.hideBeyondM * fitScale;
  out.hysteresisM = view.hysteresisM * fitScale;
  out.detailBeyondM = view.detailBeyondM * fitScale;
  return out;
}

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
    for (const detail of detailOf(group)) {
      detail.visible = detailVisible(
        district.bounds,
        x,
        z,
        detail.visible,
        view.detailBeyondM,
        view.hysteresisM,
      );
    }
  }
  return shown;
}
