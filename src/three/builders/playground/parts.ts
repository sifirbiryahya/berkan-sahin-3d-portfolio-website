import { Matrix4, Quaternion, Vector3, type BufferGeometry } from "three";

import type { Vec3 } from "@/lib/geometry";

import { boxGeometry } from "@/three/geometry/shapes";

import { styled } from "../parts/style";

/**
 * Part lists of a playground item, one per material: `wood` (textured timber), `paint` (flat
 * painted steel, rubber, plastic and sand) and `metal` (stainless steel and bolt heads: shiny).
 * Every part stands in the item's own frame.
 */
export interface PlaygroundParts {
  wood: BufferGeometry[];
  paint: BufferGeometry[];
  metal: BufferGeometry[];
}

export function emptyPlaygroundParts(): PlaygroundParts {
  return { wood: [], paint: [], metal: [] };
}

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const DIRECTION = new Vector3();
const MIDDLE = new Vector3();
const TURN = new Quaternion();
const MOVE = new Matrix4();

/**
 * A straight bar (box) from `from` to `to` with a square cross-section `size`. The box's long
 * axis is turned onto the bar's direction by the shortest turn, so a bar in a vertical plane stays
 * in it and slopes the right way, whichever end is lower.
 */
export function bar(from: Vec3, to: Vec3, size: number, color: string, wood: boolean) {
  DIRECTION.set(to.x - from.x, to.y - from.y, to.z - from.z);
  const length = DIRECTION.length();
  const geometry = boxGeometry({ x: size, y: length, z: size });
  if (length > 0) TURN.setFromUnitVectors(UP, DIRECTION.divideScalar(length));
  else TURN.identity();
  MIDDLE.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  geometry.applyMatrix4(MOVE.compose(MIDDLE, TURN, ONE));
  return styled(geometry, wood ? "timber" : null, color);
}
