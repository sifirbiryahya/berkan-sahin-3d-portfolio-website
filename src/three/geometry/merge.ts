import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { BufferGeometry } from "three";

import { PART_ATTRIBUTES } from "./attributes";

/**
 * Merge parts into one geometry. `mergeGeometries` returns null (and only logs) when the parts do
 * not carry the same attributes; here that is an error. The inputs are disposed.
 */
export function mergeOrThrow(
  geometries: readonly BufferGeometry[],
  label = "geometry",
): BufferGeometry {
  if (geometries.length === 0) throw new Error(`Cannot merge ${label}: no parts`);
  for (const geometry of geometries) {
    if (geometry.index) throw new Error(`Cannot merge ${label}: a part is indexed (use prepare)`);
    for (const name of PART_ATTRIBUTES) {
      if (!geometry.hasAttribute(name)) {
        throw new Error(`Cannot merge ${label}: a part has no "${name}" attribute`);
      }
    }
  }
  const merged = mergeGeometries([...geometries], false);
  if (!merged) throw new Error(`Cannot merge ${label}: mergeGeometries returned null`);
  for (const geometry of geometries) geometry.dispose();
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}
