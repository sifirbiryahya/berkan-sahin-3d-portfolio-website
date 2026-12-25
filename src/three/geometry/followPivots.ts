import {
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";

/** One copy of a shared mesh: the node it goes with, and how the copy sits on it. */
export interface FollowedPivot {
  node: Object3D;
  local: Matrix4;
}

const MATRIX_VALUES = 16;
const next = new Matrix4();

/**
 * Equal things that move apart, drawn with one call: an instance per node, carried along whenever
 * the scene's matrices are updated (so right before a frame is drawn). The instances are uploaded,
 * and the culling sphere recomputed, only when a node has moved. No allocation per frame.
 */
class PivotInstances extends InstancedMesh {
  constructor(
    geometry: BufferGeometry,
    material: Material,
    private readonly followed: readonly FollowedPivot[],
  ) {
    super(geometry, material, followed.length);
    this.instanceMatrix.setUsage(DynamicDrawUsage);
    for (const { node } of followed) node.updateMatrix();
    this.follow();
  }

  override updateMatrixWorld(force?: boolean): void {
    super.updateMatrixWorld(force);
    this.follow();
  }

  private follow(): void {
    const values = this.instanceMatrix.array;
    let moved = false;
    for (let index = 0; index < this.followed.length; index += 1) {
      const pivot = this.followed[index];
      if (!pivot) continue;
      next.multiplyMatrices(pivot.node.matrix, pivot.local);
      for (let value = 0; value < MATRIX_VALUES; value += 1) {
        const stored = Math.fround(next.elements[value] ?? 0);
        const at = index * MATRIX_VALUES + value;
        if (values[at] !== stored) {
          values[at] = stored;
          moved = true;
        }
      }
    }
    if (!moved) return;
    this.instanceMatrix.needsUpdate = true;
    this.computeBoundingSphere();
  }
}

/**
 * One instanced mesh over `pivots`, casting no shadow (the shadow map is drawn once) and receiving
 * it. The nodes and the mesh must be children of the same parent, the mesh added after the nodes:
 * three updates children in order, so the nodes' matrices are current when the mesh reads them.
 */
export function followPivots(
  name: string,
  geometry: BufferGeometry,
  material: Material,
  pivots: readonly FollowedPivot[],
): InstancedMesh {
  const mesh = new PivotInstances(geometry, material, pivots);
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}
