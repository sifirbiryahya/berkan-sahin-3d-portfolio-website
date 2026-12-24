import { Matrix4, type BufferGeometry } from "three";

import { FAIR_PLACES, type FairPlace } from "@/config/lunapark/places";
import {
  FAIR_SIGNS,
  FAIR_SIGN_BOARD_COLOR,
  FAIR_SIGN_LIFT_M,
  type FairSignFace,
} from "@/config/lunapark/signs";
import { GROUND_Y } from "@/config/world";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { ModelSet } from "@/three/models/modelSet";

import type { LunaparkBatches } from "./batches";
import { fairModelReady } from "./fairModels";
import { tierSign, turnedBox } from "./parts";

const HALF = 1 / 2;
const ORIGIN = { x: 0, y: 0, z: 0 } as const;

/** One face of a sign: built facing +z round its own middle, then stood on the model. */
function addFace(
  batches: LunaparkBatches,
  foliageScale: number,
  place: Matrix4,
  { at, yawDeg, board, sign }: FairSignFace,
): void {
  const matrix = new Matrix4().multiplyMatrices(place, instanceMatrix(at, yawDeg));
  const stand = (part: BufferGeometry) => part.applyMatrix4(matrix);
  if (board) {
    const { width, height, thickness } = board;
    batches.flat.add(
      stand(
        turnedBox(
          { x: width, y: height, z: thickness },
          { x: 0, y: 0, z: -thickness * HALF },
          ORIGIN,
          FAIR_SIGN_BOARD_COLOR,
        ),
      ),
    );
  }
  const face = { x: 0, y: 0, z: FAIR_SIGN_LIFT_M };
  for (const part of tierSign(sign, face, foliageScale)) batches.bulbs.add(stand(part));
}

/** The place of a sign (`FAIR_SIGNS` names only places of `FAIR_PLACES`). */
function placeOf(id: string): FairPlace {
  const place = FAIR_PLACES.find((item) => item.id === id);
  if (!place) throw new Error(`A sign names no place "${id}"`);
  return place;
}

/**
 * The Turkish signs on the placed models (`FAIR_SIGNS`): boards into the standing paint, bulbs into
 * the standing bulbs, so they cost no draw call. None for a model that did not load.
 */
export function addFairSigns(
  batches: LunaparkBatches,
  foliageScale: number,
  models?: ModelSet,
): void {
  for (const { place: id, faces } of FAIR_SIGNS) {
    const place = placeOf(id);
    if (!fairModelReady(models, place.model)) continue;
    const at = instanceMatrix({ x: place.x, y: GROUND_Y, z: place.z }, place.yawDeg);
    for (const face of faces) addFace(batches, foliageScale, at, face);
  }
}
