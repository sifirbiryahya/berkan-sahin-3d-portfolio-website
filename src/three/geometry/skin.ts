import { Float32BufferAttribute, Uint16BufferAttribute, type BufferGeometry } from "three";

/** Bone influences per vertex (three.js always reads four). */
const SKIN_SIZE = 4;

/**
 * Binds every vertex of a part, fully, to one bone (a rigid part: it moves with its joint). Used by
 * the procedural figures (the adventurer, the animals): each is one skinned mesh of rigid parts.
 */
export function bindToBone(geometry: BufferGeometry, bone: number): BufferGeometry {
  const count = geometry.getAttribute("position").count;
  const indices = new Uint16Array(count * SKIN_SIZE);
  const weights = new Float32Array(count * SKIN_SIZE);
  for (let i = 0; i < count; i += 1) {
    indices[i * SKIN_SIZE] = bone;
    weights[i * SKIN_SIZE] = 1;
  }
  geometry.setAttribute("skinIndex", new Uint16BufferAttribute(indices, SKIN_SIZE));
  geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, SKIN_SIZE));
  return geometry;
}
