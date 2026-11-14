import { Mesh, type BufferGeometry, type Material, type Matrix4 } from "three";

import { mergeOrThrow } from "./merge";

export interface ShadowFlags {
  cast?: boolean;
  receive?: boolean;
}

/** Collects the parts that share one material and merges them into a single mesh (one draw call). */
export class MeshBatch {
  private readonly parts: BufferGeometry[] = [];

  /** Add a part (it is moved by `transform` first, when given). The batch owns it from now on. */
  add(geometry: BufferGeometry, transform?: Matrix4): this {
    if (transform) geometry.applyMatrix4(transform);
    this.parts.push(geometry);
    return this;
  }

  get isEmpty(): boolean {
    return this.parts.length === 0;
  }

  /**
   * Merge the parts into one mesh (the batch is empty afterwards). `finish` may rework the merged geometry first (slice it, bake
   * occlusion into its colours) and returns the geometry to use.
   */
  toMesh(
    name: string,
    material: Material,
    shadows: ShadowFlags = {},
    finish?: (merged: BufferGeometry) => BufferGeometry,
  ): Mesh {
    const merged = mergeOrThrow(this.parts, name);
    // The merged geometry holds everything now: let go of the parts (they are not needed again).
    this.parts.length = 0;
    const geometry = finish ? finish(merged) : merged;
    if (geometry !== merged) {
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
    }
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = shadows.cast ?? false;
    mesh.receiveShadow = shadows.receive ?? false;
    return mesh;
  }
}
