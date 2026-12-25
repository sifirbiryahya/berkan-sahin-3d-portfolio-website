import { Box3, type Object3D } from "three";

import type { GroundBox } from "@/config/districts";
import { SQUARE_DETAIL } from "@/config/squareDetail";
import { PLAZA } from "@/config/world";

import { SQUARE_DETAIL_FLAG, SQUARE_FAR_FLAG } from "@/three/builders/contract";

import { AT_ONCE, type VisibilitySink } from "./detailFade";
import { detailVisible } from "./detailVisibility";

/** How far a layer of the square's props is drawn (`SQUARE_DETAIL.view` or `SQUARE_DETAIL.far`). */
export interface SquareDetailView {
  beyondM: number;
  hysteresisM: number;
}

/** The flagged props of a world: found by `updateSquareDetail`, one ground box each. */
export interface SquareDetailState {
  /** The `userData` key that marks this layer's props (`SQUARE_DETAIL_FLAG` or `SQUARE_FAR_FLAG`). */
  flag: string;
  objects: Object3D[];
  boxes: GroundBox[];
  /** The world's child count at the last scan: a stage that adds a child makes a new scan. */
  scannedChildren: number;
}

/**
 * `view` scaled by `fitScale`: the small props' limits by the tier's `detailReach`, the large props'
 * (`SQUARE_DETAIL.far`) for a screen whose camera orbits `fitScale` times as far out as the
 * reference one (`CAMERA.fit`: a narrow phone screen needs 2 to 5 times the distance to fit the
 * houses), written into `out`. The props look equally small from that camera at that scaled
 * distance, and the shadow rule (camera within `CAMERA.distance.max` of the square) scales the
 * same way. No allocation.
 */
export function squareDetailLimits(
  fitScale: number,
  out: { beyondM: number; hysteresisM: number },
  view: SquareDetailView = SQUARE_DETAIL.far,
): SquareDetailView {
  out.beyondM = view.beyondM * fitScale;
  out.hysteresisM = view.hysteresisM * fitScale;
  return out;
}

/** From a wide view (`CAMERA.wideView`) no small prop is drawn: a limit none is within. */
export const NO_SQUARE_DETAIL: SquareDetailView = { beyondM: -1, hysteresisM: 0 };

export function createSquareDetail(flag: string = SQUARE_DETAIL_FLAG): SquareDetailState {
  return { flag, objects: [], boxes: [], scannedChildren: -1 };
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
    if (child.userData[state.flag] !== true || state.objects.includes(child)) continue;
    state.objects.push(child);
    state.boxes.push(groundBoxOf(child));
  }
}

/**
 * Shows or hides a layer of the square's props (the world's children flagged with the state's
 * flag: `SQUARE_DETAIL_FLAG` for the small props, `SQUARE_FAR_FLAG` for the large ones) for a viewer at (x, z) (the character): hidden beyond `view.beyondM` from their box, shown
 * again once `view.hysteresisM` closer. No allocation once the props are found. Returns whether a prop
 * was shown again by this call (the static shadow map may have been drawn without it); a `sink` that
 * fades shows it later and says so itself (`DetailFader.step`).
 */
export function updateSquareDetail(
  state: SquareDetailState,
  world: Object3D,
  x: number,
  z: number,
  view: SquareDetailView = SQUARE_DETAIL.view,
  sink: VisibilitySink = AT_ONCE,
): boolean {
  if (state.scannedChildren !== world.children.length) scan(state, world);
  let shown = false;
  for (let i = 0; i < state.objects.length; i += 1) {
    const object = state.objects[i];
    const box = state.boxes[i];
    if (!object || !box) continue;
    const wasVisible = object.visible;
    sink.want(
      object,
      detailVisible(box, x, z, sink.wanted(object), view.beyondM, view.hysteresisM),
    );
    if (object.visible && !wasVisible) shown = true;
  }
  return shown;
}

/** A new state for the large props (`SQUARE_FAR_FLAG`; drawn within `SQUARE_DETAIL.far`). */
export function createSquareFar(): SquareDetailState {
  return createSquareDetail(SQUARE_FAR_FLAG);
}

/** The plaza disc's ground box: what the square's animals and pigeons are measured to. */
const PLAZA_BOX: GroundBox = {
  minX: PLAZA.center.x - PLAZA.radius,
  maxX: PLAZA.center.x + PLAZA.radius,
  minZ: PLAZA.center.z - PLAZA.radius,
  maxZ: PLAZA.center.z + PLAZA.radius,
};

/**
 * Whether the square's living things (cats, dogs, pigeons) are drawn and stepped, seen from the
 * reference camera at (x, z) (`referenceEye`): hidden beyond `SQUARE_DETAIL.life` from the plaza,
 * shown again once the hysteresis closer. No allocation.
 */
export function squareLifeVisible(
  x: number,
  z: number,
  wasVisible: boolean,
  view: SquareDetailView = SQUARE_DETAIL.life,
): boolean {
  return detailVisible(PLAZA_BOX, x, z, wasVisible, view.beyondM, view.hysteresisM);
}
