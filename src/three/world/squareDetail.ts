import { Box3, type Object3D } from "three";

import type { GroundBox } from "@/config/districts";
import { SQUARE_DETAIL } from "@/config/squareDetail";

import { SQUARE_DETAIL_FLAG } from "@/three/builders/contract";

import { detailVisible } from "./detailVisibility";

/** How far the square's small props are drawn (`SQUARE_DETAIL.view`). */
export interface SquareDetailView {
  beyondM: number;
  hysteresisM: number;
}

/** The flagged props of a world: found by `updateSquareDetail`, one ground box each. */
export interface SquareDetailState {
  objects: Object3D[];
  boxes: GroundBox[];
  /** The world's child count at the last scan: a stage that adds a child makes a new scan. */
  scannedChildren: number;
}

/**
 * `SQUARE_DETAIL.view` for a screen whose camera orbits `fitScale` times as far out as the
 * reference one (`CAMERA.fit`: a narrow phone screen needs 2 to 5 times the distance to fit the
 * houses), written into `out`. The props look equally small from that camera at that scaled
 * distance, and the shadow rule (camera within `CAMERA.distance.max` of the square) scales the
 * same way. No allocation.
 */
export function squareDetailLimits(
  fitScale: number,
  out: { beyondM: number; hysteresisM: number },
  view: SquareDetailView = SQUARE_DETAIL.view,
): SquareDetailView {
  out.beyondM = view.beyondM * fitScale;
  out.hysteresisM = view.hysteresisM * fitScale;
  return out;
}

export function createSquareDetail(): SquareDetailState {
  return { objects: [], boxes: [], scannedChildren: -1 };
}

const scratchBox = new Box3();

/** The ground footprint of an object in the world (its bounding box, measured once). */
export function groundBoxOf(object: Object3D): GroundBox {
  scratchBox.setFromObject(object);
  return {
    minX: scratchBox.min.x,
    maxX: scratchBox.max.x,
    minZ: scratchBox.min.z,
    maxZ: scratchBox.max.z,
  };
}

/**
 * Finds the flagged groups among the world's children (the world is built in stages, so this runs
 * again whenever its child count changes) and measures each one once. Only direct children count.
 */
function scan(state: SquareDetailState, world: Object3D): void {
  world.updateWorldMatrix(true, true);
  state.scannedChildren = world.children.length;
  for (const child of world.children) {
    if (child.userData[SQUARE_DETAIL_FLAG] !== true || state.objects.includes(child)) continue;
    state.objects.push(child);
    state.boxes.push(groundBoxOf(child));
  }
}

/**
 * Shows or hides the square's small props (the world's children flagged with
 * `SQUARE_DETAIL_FLAG`) for a viewer at (x, z) (the character): hidden beyond `view.beyondM` from their box, shown
 * again once `view.hysteresisM` closer. No allocation once the props are found.
 */
export function updateSquareDetail(
  state: SquareDetailState,
  world: Object3D,
  x: number,
  z: number,
  view: SquareDetailView = SQUARE_DETAIL.view,
): void {
  if (state.scannedChildren !== world.children.length) scan(state, world);
  for (let i = 0; i < state.objects.length; i += 1) {
    const object = state.objects[i];
    const box = state.boxes[i];
    if (!object || !box) continue;
    object.visible = detailVisible(box, x, z, object.visible, view.beyondM, view.hysteresisM);
  }
}
