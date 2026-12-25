import { Object3D } from "three";

import type { Vec3 } from "@/lib/geometry";

/**
 * The builder contract (what a glTF replacement must also satisfy): a builder is a pure function
 * `(options, materials) => Group`. The group's origin is the ground centre, +z is the front, y is
 * up, units are metres and the scale is 1. Meshes carry one material (never an array); houses use
 * the mesh names below and the anchor names for places other code needs.
 */
export const MESH_NAMES = ["walls", "timber", "roof", "stone", "glass", "door"] as const;

export const ANCHORS = {
  door: "anchor:door",
  doorFront: "anchor:doorFront",
  label: "anchor:label",
  flag: "anchor:flag",
  chimney: "anchor:chimney",
} as const;

export const HOUSE_ANCHORS = Object.values(ANCHORS);

/** A named empty object marking a place on a model. */
export function createAnchor(name: string, position: Vec3): Object3D {
  const anchor = new Object3D();
  anchor.name = name;
  anchor.position.set(position.x, position.y, position.z);
  return anchor;
}

/** Name of the group of one house: "house:<id>". */
export function houseGroupName(id: string): string {
  return `house:${id}`;
}

/** Name of the far version of all the houses together (the low tier, stage 19A). */
export const FAR_HOUSES_NAME = "houses-far";

/** Name of the square's wild flowers. */
export const WILDFLOWERS_NAME = "wildflowers";

/**
 * `userData` key of the square's wild flowers on the low tier: they are hidden when the viewer is
 * far from the plaza (`FAR_FLOWERS`). Their ring surrounds too much ground for `SQUARE_DETAIL_FLAG`,
 * which measures to a group's box.
 */
export const FAR_FLOWERS_FLAG = "farFlowers";

/** Name of the group of one district (docs/adr/0019): "district:<id>". */
export function districtGroupName(id: string): string {
  return `district:${id}`;
}

/** Name of the group that holds every district built after the square (docs/adr/0019). */
export const DISTRICTS_GROUP_NAME = "districts";

/**
 * `userData` key of a district's fine detail (the garden's petals and leaves): a mesh flagged with it
 * (`true`) is hidden from further away than its district (`DISTRICT_SHELL.view.detailBeyondM`); a
 * number is a limit of its own in metres (the gym's bars and levers, the balloons). Most of it casts
 * no shadow, so hiding it never asks for the static shadow map to be drawn again (docs/adr/0019,
 * 12D); one that does (the gym's low machines) asks for that when it comes back (stage 20A).
 */
export const DISTRICT_DETAIL_FLAG = "districtDetail";

/**
 * `userData` key of a small prop group of the square (lanterns, planters, clutter, flower bushes):
 * a group flagged with it, and added directly to the world, is hidden when the camera is far from
 * the square (`SQUARE_DETAIL.view`). Unlike the district detail it casts shadows, so the
 * static shadow map is drawn again when one comes back into view (docs/adr/0019, 12E).
 */
export const SQUARE_DETAIL_FLAG = "squareDetail";

/**
 * `userData` key of a large prop of the square (the fountain, the treehouse, the bushes, the quay
 * fences): a group or mesh flagged with it, and added directly to the world, is hidden when the
 * camera is further than `SQUARE_DETAIL.far` from it. Like `SQUARE_DETAIL_FLAG` it casts shadows
 * and the limits keep it visible whenever the static shadow map is drawn.
 */
export const SQUARE_FAR_FLAG = "squareFar";
