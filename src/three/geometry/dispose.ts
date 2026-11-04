import {
  InstancedMesh,
  Mesh,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Texture,
} from "three";

export type Disposable = Material | BufferGeometry | Texture;

/**
 * Free the GPU resources of an object tree: geometries and materials (and instance buffers).
 * Anything in `skip` is kept: shared materials and textures have one owner (the resource provider),
 * not the scene that happens to use them. Each resource is disposed once.
 */
export function disposeObject3D(root: Object3D, skip: ReadonlySet<Disposable> = new Set()): void {
  const done = new Set<Disposable>();
  const release = (resource: Disposable) => {
    if (skip.has(resource) || done.has(resource)) return;
    done.add(resource);
    resource.dispose();
  };

  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    release(object.geometry);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) release(material);
    // An InstancedMesh also frees its instance buffers.
    if (object instanceof InstancedMesh) object.dispose();
  });
}
