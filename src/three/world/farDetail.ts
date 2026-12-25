import { Mesh, type Object3D } from "three";

import type { GroundBox } from "@/config/districts";
import { FAR_FLOWERS, FAR_HOUSES } from "@/config/farDetail";
import { HOUSES } from "@/config/routes";
import { PLAZA } from "@/config/world";

import {
  FAR_FLOWERS_FLAG,
  FAR_HOUSES_NAME,
  WILDFLOWERS_NAME,
  houseGroupName,
} from "../builders/contract";

import { AT_ONCE, type VisibilitySink } from "./detailFade";
import { detailVisible } from "./detailVisibility";
import { groundBoxOf } from "./squareDetail";

/** The plaza's middle as a box of no size: what the flowers are measured to. */
const PLAZA_MIDDLE: GroundBox = {
  minX: PLAZA.center.x,
  maxX: PLAZA.center.x,
  minZ: PLAZA.center.z,
  maxZ: PLAZA.center.z,
};

/** What the low tier swaps or hides from far off, found once in a world that has it. */
export interface FarDetailState {
  near: Object3D[];
  far: Object3D[];
  boxes: GroundBox[];
  flowers: Object3D | null;
  /** The world's child count at the last scan: a stage that adds a child makes a new scan. */
  scannedChildren: number;
}

export function createFarDetail(): FarDetailState {
  return { near: [], far: [], boxes: [], flowers: null, scannedChildren: -1 };
}

function meshesOf(root: Object3D): Object3D[] {
  const found: Object3D[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) found.push(object);
  });
  return found;
}

/** Only a world with the far houses (the low tier's) gets anything to swap. */
function scan(state: FarDetailState, world: Object3D): void {
  state.scannedChildren = world.children.length;
  const flowers = world.getObjectByName(WILDFLOWERS_NAME);
  state.flowers = flowers?.userData[FAR_FLOWERS_FLAG] === true ? flowers : null;
  const far = world.getObjectByName(FAR_HOUSES_NAME);
  if (!far || state.far.length > 0) return;
  world.updateWorldMatrix(true, true);
  for (const { id } of HOUSES) {
    const house = world.getObjectByName(houseGroupName(id));
    if (!house) continue;
    state.near.push(...meshesOf(house));
    state.boxes.push(groundBoxOf(house));
  }
  state.far = meshesOf(far);
}

/** Who looks: the camera's place, the reference camera (`referenceEye`) and the fit scale in use. */
export interface FarViewer {
  camera: Readonly<{ x: number; z: number }>;
  eye: Readonly<{ x: number; z: number; wide: boolean }>;
  fitScale: number;
}

function updateHouses(state: FarDetailState, { camera, fitScale }: FarViewer): void {
  const wasNear = state.near[0]?.visible;
  if (wasNear === undefined) return;
  const scale = Math.max(1, fitScale);
  const near = state.boxes.some((box) =>
    detailVisible(
      box,
      camera.x,
      camera.z,
      wasNear,
      FAR_HOUSES.beyondM * scale,
      FAR_HOUSES.hysteresisM * scale,
    ),
  );
  if (near === wasNear) return;
  for (const mesh of state.near) mesh.visible = near;
  for (const mesh of state.far) mesh.visible = !near;
}

function updateFlowers(
  { flowers }: FarDetailState,
  { eye }: FarViewer,
  sink: VisibilitySink,
): void {
  if (!flowers) return;
  const { beyondM, hysteresisM } = FAR_FLOWERS;
  const wasWanted = sink.wanted(flowers);
  sink.want(
    flowers,
    !eye.wide && detailVisible(PLAZA_MIDDLE, eye.x, eye.z, wasWanted, beyondM, hysteresisM),
  );
}

/**
 * Swaps the houses for their one far version and hides the wild flowers when the viewer is far off
 * (stage 19A). Nothing happens in a world built without them. No allocation once they are found.
 */
export function updateFarDetail(
  state: FarDetailState,
  world: Object3D,
  viewer: FarViewer,
  sink: VisibilitySink = AT_ONCE,
): void {
  if (state.scannedChildren !== world.children.length) scan(state, world);
  updateHouses(state, viewer);
  updateFlowers(state, viewer, sink);
}
