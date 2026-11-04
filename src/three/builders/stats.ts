import { InstancedMesh, Mesh, type BufferGeometry, type Material, type Object3D } from "three";

const TRIANGLE_VERTICES = 3;

export interface SceneStats {
  /** Visible meshes; an InstancedMesh counts once. This is the draw-call estimate of the main pass. */
  meshes: number;
  /** Triangles drawn, with instances multiplied. */
  triangles: number;
  /** Distinct materials. */
  materials: number;
}

export function geometryTriangles(geometry: BufferGeometry): number {
  const count = geometry.index ? geometry.index.count : geometry.getAttribute("position").count;
  return count / TRIANGLE_VERTICES;
}

/** Mesh, triangle and material counts of an object tree (invisible meshes are not drawn, so not counted). */
export function countStats(root: Object3D): SceneStats {
  const materials = new Set<Material>();
  let meshes = 0;
  let triangles = 0;
  root.traverse((object) => {
    if (!(object instanceof Mesh) || !object.visible) return;
    meshes += 1;
    const instances = object instanceof InstancedMesh ? object.count : 1;
    triangles += geometryTriangles(object.geometry) * instances;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
    }
  });
  return { meshes, triangles, materials: materials.size };
}
