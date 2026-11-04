import { Color, Group, InstancedMesh, Matrix4, Mesh, StaticDrawUsage, type Object3D } from "three";

import type { Vec3 } from "@/lib/geometry";
import { degToRad } from "@/lib/geometry";

import { placementMatrix } from "./shapes";

export interface InstanceOptions {
  name?: string;
  /** Per-instance colour tints by mesh name (cycled by instance index; multiplied with vertex colours). */
  tints?: Record<string, readonly string[]>;
}

/** The matrix of one instance standing at (x, y, z), turned by `yawDeg` and scaled uniformly. */
export function instanceMatrix(
  position: Vec3,
  yawDeg = 0,
  scale = 1,
  target = new Matrix4(),
): Matrix4 {
  return placementMatrix(
    {
      position,
      rotation: { x: 0, y: degToRad(yawDeg), z: 0 },
      scale: { x: scale, y: scale, z: scale },
    },
    target,
  );
}

const instanceColor = new Color();
const combined = new Matrix4();

function meshesOf(prototype: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  prototype.traverse((object) => {
    if (object instanceof Mesh && object.visible) meshes.push(object);
  });
  return meshes;
}

/**
 * Turn a prototype (a builder's group) and a list of placements into one `InstancedMesh` per child
 * mesh: N copies cost one draw call per material instead of N. The instanced meshes share the
 * prototype's geometries and materials, so dispose the returned group, not the prototype.
 */
export function instantiate(
  prototype: Object3D,
  transforms: readonly Matrix4[],
  options: InstanceOptions = {},
): Group {
  const group = new Group();
  group.name = options.name ?? prototype.name;
  if (transforms.length === 0) return group;

  prototype.updateMatrixWorld(true);
  for (const mesh of meshesOf(prototype)) {
    if (Array.isArray(mesh.material)) {
      throw new Error(
        `Mesh "${mesh.name}" has a material array; builders use one material per mesh`,
      );
    }
    const instanced = new InstancedMesh(mesh.geometry, mesh.material, transforms.length);
    instanced.name = mesh.name;
    instanced.castShadow = mesh.castShadow;
    instanced.receiveShadow = mesh.receiveShadow;
    instanced.instanceMatrix.setUsage(StaticDrawUsage);

    const tints = options.tints?.[mesh.name];
    transforms.forEach((transform, index) => {
      combined.multiplyMatrices(transform, mesh.matrixWorld);
      instanced.setMatrixAt(index, combined);
      if (tints && tints.length > 0) {
        instanced.setColorAt(index, instanceColor.set(tints[index % tints.length] ?? "#ffffff"));
      }
    });
    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    instanced.computeBoundingSphere();
    instanced.computeBoundingBox();
    group.add(instanced);
  }
  return group;
}
