import { type BufferGeometry, Mesh, type Object3D } from "three";

const WEIGHTS = 7;
const DIGITS = 6;

/** Helpers shared by the builder tests (kept out of the `*.test.ts` files so they are reused). */

export function meshesOf(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) meshes.push(object);
  });
  return meshes;
}

/**
 * How many values are NaN or infinite. Vertex data has hundreds of thousands of values: count them
 * and check the count once, an `expect` per value takes most of a minute on a busy machine.
 */
export function nonFiniteCount(values: ArrayLike<number>): number {
  let count = 0;
  for (let i = 0; i < values.length; i += 1) {
    if (!Number.isFinite(values[i])) count += 1;
  }
  return count;
}

/** A cheap fingerprint of all vertex positions (same seed -> same hash). */
export function positionHash(root: Object3D): string {
  let sum = 0;
  let count = 0;
  for (const mesh of meshesOf(root)) {
    const geometry: BufferGeometry = mesh.geometry;
    const array = geometry.getAttribute("position").array;
    for (let i = 0; i < array.length; i += 1) {
      sum += (array[i] ?? 0) * ((count % WEIGHTS) + 1);
      count += 1;
    }
  }
  return `${count}:${sum.toFixed(DIGITS)}`;
}
