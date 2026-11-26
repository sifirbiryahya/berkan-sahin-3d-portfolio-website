import { Bone, Group, Skeleton, SkinnedMesh, type BufferGeometry } from "three";

import {
  ANIMAL_BODIES,
  ANIMAL_JOINT_NAMES,
  ANIMAL_VARIANTS,
  type AnimalJoint,
  type AnimalPart,
  type AnimalSpec,
} from "@/config/animals";
import { degToRad } from "@/lib/geometry";

import { prepare } from "@/three/geometry/attributes";
import { bevelBoxGeometry } from "@/three/geometry/bevel";
import { MeshBatch } from "@/three/geometry/batch";
import { disposeObject3D } from "@/three/geometry/dispose";
import { required } from "@/three/geometry/guard";
import { coneGeometry, place } from "@/three/geometry/shapes";
import { bindToBone } from "@/three/geometry/skin";
import { allMaterials, type MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "../parts/style";

/** The parent of each joint: the body is the root, the second tail joint hangs on the first. */
export const ANIMAL_JOINT_PARENTS: Record<AnimalJoint, AnimalJoint | null> = {
  body: null,
  head: "body",
  tail1: "body",
  tail2: "tail1",
  legFL: "body",
  legFR: "body",
  legBL: "body",
  legBR: "body",
};

const CONE_SEGMENTS = 4;

/** Name of an animal's group and of its mesh. */
export function animalName(id: string): string {
  return `animal:${id}`;
}

function jointIndex(joint: AnimalJoint): number {
  return ANIMAL_JOINT_NAMES.indexOf(joint);
}

/** The joint a mirrored copy follows: the right-hand twin of a left joint, or the same joint. */
function mirroredJoint(joint: AnimalJoint): AnimalJoint {
  const twin = joint.endsWith("L") ? `${joint.slice(0, -1)}R` : joint;
  return ANIMAL_JOINT_NAMES.find((name) => name === twin) ?? joint;
}

function partGeometry(part: AnimalPart, color: string, sign: number): BufferGeometry {
  const centre = { x: part.at.x * sign, y: part.at.y, z: part.at.z };
  const tilt = { x: degToRad(part.tiltXDeg ?? 0), y: 0, z: 0 };
  if (part.cone) {
    const cone = prepare(coneGeometry(part.size.x / 2, part.size.y, CONE_SEGMENTS));
    // The cone stands on y = 0: centre it on its middle before it is placed.
    cone.translate(0, -part.size.y / 2, 0);
    place(cone, { rotation: tilt, position: centre });
    return styled(cone, null, color);
  }
  if (part.bevel !== undefined) {
    const rounded = styled(bevelBoxGeometry(part.size, part.bevel, part.taper), null, color);
    return place(rounded, { rotation: tilt, position: centre });
  }
  const box = block({ size: part.size, at: { x: 0, y: 0, z: 0 }, surface: null, color });
  return place(box, { rotation: tilt, position: centre });
}

function createBones(spec: AnimalSpec): Bone[] {
  const { joints } = ANIMAL_BODIES[spec.kind];
  const bones = ANIMAL_JOINT_NAMES.map((name) => {
    const bone = new Bone();
    bone.name = name;
    return bone;
  });
  ANIMAL_JOINT_NAMES.forEach((name, index) => {
    const bone = required(bones[index], `bone "${name}"`);
    const parent = ANIMAL_JOINT_PARENTS[name];
    const origin = parent === null ? { x: 0, y: 0, z: 0 } : joints[parent];
    const here = joints[name];
    bone.position.set(here.x - origin.x, here.y - origin.y, here.z - origin.z);
    if (parent !== null) required(bones[jointIndex(parent)], `bone "${parent}"`).add(bone);
  });
  return bones;
}

/**
 * A cat or a dog from `ANIMAL_BODIES`: chamfered, tapered boxes (and cones for cat ears) in the colours of its variant,
 * merged into ONE skinned mesh (one draw call, the shared `flat` material). Every part is bound
 * rigidly to one joint; the joints are named bones (`ANIMAL_JOINT_NAMES`) under the root `body`.
 * The animal stands on y = 0 and faces +z. No shadow is cast (the shadow map is static); the scene
 * draws a blob shadow under it. Ownership: geometry and skeleton belong to the caller
 * (`disposeAnimal`), the material to the shared set.
 */
export function createAnimal(spec: AnimalSpec, materials: MaterialSet): Group {
  const body = ANIMAL_BODIES[spec.kind];
  const colors = required(ANIMAL_VARIANTS[spec.kind][spec.variant], `variant ${spec.variant}`);
  const bones = createBones(spec);
  const batch = new MeshBatch();
  for (const part of body.parts) {
    const copies = part.mirror ? [1, -1] : [1];
    for (const sign of copies) {
      const joint = sign < 0 ? mirroredJoint(part.joint) : part.joint;
      batch.add(bindToBone(partGeometry(part, colors[part.color], sign), jointIndex(joint)));
    }
  }
  const name = animalName(spec.id);
  const baked = batch.toMesh(name, materials.flat, { receive: true });
  const mesh = new SkinnedMesh(baked.geometry, baked.material);
  mesh.name = name;
  mesh.receiveShadow = true;
  // Small and moving: the rest-pose bounds would cull it wrongly while it lies or sits.
  mesh.frustumCulled = false;

  const group = new Group();
  group.name = name;
  group.add(mesh, required(bones[0], "the root bone"));
  group.updateMatrixWorld(true);
  mesh.bind(new Skeleton(bones));
  return group;
}

/** The skinned mesh of an animal built by `createAnimal` (a direct child of its group). */
export function animalMesh(group: Group): SkinnedMesh | null {
  return group.children.find((child): child is SkinnedMesh => child instanceof SkinnedMesh) ?? null;
}

/** Frees the geometry and the skeleton's bone texture; the shared materials are left alone. */
export function disposeAnimal(root: Group, materials: MaterialSet): void {
  disposeObject3D(root, new Set(allMaterials(materials)));
  root.traverse((object) => {
    if (object instanceof SkinnedMesh) object.skeleton.dispose();
  });
}
