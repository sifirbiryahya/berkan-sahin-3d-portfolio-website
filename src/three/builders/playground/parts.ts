import type { BufferGeometry } from "three";

import type { Vec3 } from "@/lib/geometry";

import { boxGeometry, place } from "@/three/geometry/shapes";

import { styled } from "../parts/style";

/**
 * Part lists of a playground item, one per material: `wood` (textured timber), `paint` (flat
 * painted metal, plastic and sand). Every part stands in the item's own frame.
 */
export interface PlaygroundParts {
  wood: BufferGeometry[];
  paint: BufferGeometry[];
}

export function emptyPlaygroundParts(): PlaygroundParts {
  return { wood: [], paint: [] };
}

/**
 * A straight bar (box) from `from` to `to` with a square cross-section `size`. Only bars in a
 * vertical plane through x or z are needed here: the bar is tilted about x or about z.
 */
export function bar(from: Vec3, to: Vec3, size: number, color: string, wood: boolean) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  const geometry = boxGeometry({ x: size, y: length, z: size });
  // A vertical bar leans towards +z when turned about x by a positive angle, towards -x when
  // turned about z by a positive angle.
  place(geometry, {
    rotation: { x: Math.atan2(dz, dy), y: 0, z: -Math.atan2(dx, dy) },
    position: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 },
  });
  return styled(geometry, wood ? "timber" : null, color);
}
