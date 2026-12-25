import type { Group, Object3D } from "three";

import { DISTRICT_LIST, type DistrictId, type GroundBox } from "@/config/districts";

import { DISTRICT_DETAIL_FLAG } from "@/three/builders/contract";

import { AT_ONCE, type VisibilitySink } from "./detailFade";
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
 * (`CAMERA.fit`: 2 to 5 times on a narrow phone), written into `out`: the district's own limits
 * grow with it, as it looks equally small from that camera at that scaled distance. Without it a zoomed-out
 * phone camera (up to `CAMERA.distance.max` times the scale, 186 m) hid the whole garden while the
 * player stood in it. A 16:9 screen has the scale 1 and keeps `view`. The fine detail's limit does
 * not grow: it is measured from the reference camera instead (`referenceEye`). No allocation.
 */
export function districtViewFor(
  fitScale: number,
  out: Omit<DistrictView, "detailBeyondM">,
  view: Omit<DistrictView, "detailBeyondM">,
): Omit<DistrictView, "detailBeyondM"> {
  out.hideBeyondM = view.hideBeyondM * fitScale;
  out.hysteresisM = view.hysteresisM * fitScale;
  return out;
}

/** The fine-detail meshes of each district group, found once (a group never changes once built). */
const detailCache = new WeakMap<Group, DetailMesh[]>();

interface DetailMesh {
  object: Object3D;
  /** Its own limit (metres), or null for the districts' common one. */
  beyondM: number | null;
}

/** A limit nothing is within: from a wide view no detail is drawn. */
const NEVER_M = -1;

function detailOf(group: Group): DetailMesh[] {
  let detail = detailCache.get(group);
  if (!detail) {
    const found: DetailMesh[] = [];
    group.traverse((object) => {
      const flag: unknown = object.userData[DISTRICT_DETAIL_FLAG];
      if (flag === true) found.push({ object, beyondM: null });
      else if (typeof flag === "number") found.push({ object, beyondM: flag });
    });
    detail = found;
    detailCache.set(group, detail);
  }
  return detail;
}

/** Where the districts' fine detail is measured from, and how far it is drawn. */
export interface DistrictDetailView {
  eye: Readonly<{ x: number; z: number; wide?: boolean }>;
  beyondM: number;
  hysteresisM: number;
  /** The share of every limit that counts on this quality tier (`QUALITY[tier].detailReach`). */
  reach: number;
}

/**
 * Shows or hides every built district for a camera at (x, z), and its fine detail (flagged with
 * `DISTRICT_DETAIL_FLAG`) from nearer, measured from `detail.eye` (the reference camera). Returns true when a
 * district, or a detail that casts a shadow, came back into view: the static shadow map may have been
 * drawn without it and must be drawn again. The detail goes through `sink`, which may fade it (and
 * then says itself when it came back). No allocation once the detail is found.
 */
export function updateDistrictVisibility(
  groups: ReadonlyMap<DistrictId, Group>,
  x: number,
  z: number,
  view: Omit<DistrictView, "detailBeyondM">,
  detail: DistrictDetailView,
  sink: VisibilitySink = AT_ONCE,
): boolean {
  let shown = false;
  for (const district of DISTRICT_LIST) {
    const group = groups.get(district.id);
    if (!group) continue;
    const visible = districtVisible(district.bounds, x, z, group.visible, view);
    if (visible && !group.visible) shown = true;
    group.visible = visible;
    for (const { object, beyondM } of detailOf(group)) {
      const wasVisible = object.visible;
      const wanted = detailVisible(
        district.bounds,
        detail.eye.x,
        detail.eye.z,
        sink.wanted(object),
        detail.eye.wide ? NEVER_M : (beyondM ?? detail.beyondM) * detail.reach,
        detail.hysteresisM * detail.reach,
      );
      sink.want(object, wanted);
      if (object.visible && !wasVisible && object.castShadow) shown = true;
    }
  }
  return shown;
}
