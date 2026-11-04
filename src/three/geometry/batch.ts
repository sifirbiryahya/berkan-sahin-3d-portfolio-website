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

  toMesh(name: string, material: Material, shadows: ShadowFlags = {}): Mesh {
    const mesh = new Mesh(mergeOrThrow(this.parts, name), material);
    mesh.name = name;
    mesh.castShadow = shadows.cast ?? false;
    mesh.receiveShadow = shadows.receive ?? false;
    return mesh;
  }
}
