import { Matrix4, type BufferGeometry } from "three";

import { FAIR_PLACES, type FairPlace } from "@/config/lunapark/places";
import {
  FAIR_SIGNS,
  FAIR_SIGN_BOARD_COLOR,
  FAIR_SIGN_LIFT_M,
  FAIR_SIGN_POSTS,
  type FairSignFace,
} from "@/config/lunapark/signs";
import { GROUND_Y } from "@/config/world";

import { instanceMatrix } from "@/three/geometry/instantiate";
import type { ModelSet } from "@/three/models/modelSet";

import type { LunaparkBatches } from "./batches";
import { fairModelReady } from "./fairModels";
import { beam, lowScaled, scaledSign, signBars, tierSign, turnedBox } from "./parts";

const HALF = 1 / 2;
const ORIGIN = { x: 0, y: 0, z: 0 } as const;

/** A face as the tier writes it: on the low tier its `low` size, place and board. */
export function faceFor(face: FairSignFace, foliageScale: number): FairSignFace {
  const { low } = face;
  if (!low || foliageScale >= 1) return face;
  const { scale, ...own } = low;
  return { ...face, ...own, sign: scaledSign(face.sign, lowScaled(foliageScale, scale)) };
}

/** The faces the tier writes, each as it writes it. */
export function facesFor(faces: readonly FairSignFace[], foliageScale: number): FairSignFace[] {
  return faces
    .filter((face) => !face.fullOnly || foliageScale >= 1)
    .map((face) => faceFor(face, foliageScale));
}

/** The two short posts from the board's bottom down to what is under it. */
function addPosts(
  batches: LunaparkBatches,
  stand: (part: BufferGeometry) => BufferGeometry,
  { board, postsM }: FairSignFace,
): void {
  if (!board || !postsM) return;
  const { sizeM, spread, color } = FAIR_SIGN_POSTS;
  const top = -board.height * HALF;
  const z = -board.thickness * HALF;
  for (const side of [-1, 1]) {
    const x = side * board.width * spread;
    batches.flat.add(stand(beam({ x, y: top - postsM, z }, { x, y: top, z }, sizeM, color)));
  }
}

/** One face of a sign: built facing +z round its own middle, then stood on the model. */
function addFace(
  batches: LunaparkBatches,
  foliageScale: number,
  place: Matrix4,
  face: FairSignFace,
): void {
  const { at, yawDeg, board, sign } = face;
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
  addPosts(batches, stand, face);
  const middle = { x: 0, y: 0, z: FAIR_SIGN_LIFT_M };
  const letters = face.solid ? signBars(sign, middle) : tierSign(sign, middle, foliageScale);
  for (const part of letters) batches.bulbs.add(stand(part));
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
    for (const face of facesFor(faces, foliageScale)) addFace(batches, foliageScale, at, face);
  }
}
