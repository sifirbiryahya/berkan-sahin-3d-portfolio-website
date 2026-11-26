import { Bone, Group, Matrix4, Skeleton, SkinnedMesh, type BufferGeometry } from "three";

import {
  ADVENTURER_JOINTS,
  ADVENTURER_PALETTE,
  ADVENTURER_PARTS,
  type AdventurerPart,
  type PrismPart,
  type TricornPart,
} from "@/config/adventurer";
import { FULL_TURN, degToRad, type Vec3 } from "@/lib/geometry";

import { bevelBoxGeometry } from "@/three/geometry/bevel";
import { MeshBatch } from "@/three/geometry/batch";
import { disposeObject3D } from "@/three/geometry/dispose";
import { required } from "@/three/geometry/guard";
import { mergeOrThrow } from "@/three/geometry/merge";
import { cylinderGeometry, place, placementMatrix } from "@/three/geometry/shapes";
import { trianglesGeometry } from "@/three/geometry/solid";
import { prepare } from "@/three/geometry/attributes";
import { bindToBone } from "@/three/geometry/skin";
import { allMaterials, type MaterialSet } from "@/three/materials/createMaterialSet";

import { block, styled } from "./parts/style";

/** Name of the group `createAdventurer` returns, and of its one mesh. */
export const ADVENTURER_NAME = "adventurer";

const TRICORN_CORNERS = 3;
const SIDES = [
  { sign: 1, suffix: "L" },
  { sign: -1, suffix: "R" },
] as const;

const jointIndex = new Map<string, number>(ADVENTURER_JOINTS.map((joint, i) => [joint.name, i]));

function boneIndex(name: string): number {
  return required(jointIndex.get(name), `joint "${name}"`);
}

function jointPosition(name: string): Vec3 {
  return required(ADVENTURER_JOINTS[boneIndex(name)], `joint "${name}"`).at;
}

type Triangle = readonly [Vec3, Vec3, Vec3];

/** The triangles of one sheet of a tricorn brim, `drop` metres below the part's height. */
function tricornSheet(part: TricornPart, centre: Vec3, drop: number): Triangle[] {
  const corners = Array.from({ length: TRICORN_CORNERS }, (_, k) => {
    const angle = (k / TRICORN_CORNERS) * FULL_TURN;
    return {
      x: centre.x + part.radius * Math.sin(angle),
      y: centre.y - drop,
      z: centre.z + part.radius * Math.cos(angle),
    };
  });
  const middle = { x: centre.x, y: centre.y - drop, z: centre.z };
  return corners.flatMap((corner, k): Triangle[] => {
    const next = required(corners[(k + 1) % TRICORN_CORNERS], "a brim corner");
    const raised = {
      x: (corner.x + next.x) / 2,
      y: centre.y - drop + part.lift,
      z: (corner.z + next.z) / 2,
    };
    return [
      [middle, corner, raised],
      [middle, raised, next],
    ];
  });
}

/**
 * The braid that closes the gap between the two sheets along the brim's six outer edges (a corner,
 * the lifted middle of the edge, the next corner): one quad per segment, facing outwards.
 */
function tricornEdge(part: TricornPart, centre: Vec3): Triangle[] {
  const upper = tricornSheet(part, centre, 0);
  const lower = tricornSheet(part, centre, part.thickness);
  // Every sheet triangle is [middle, a, b]; the outer segment of it is a -> b.
  return upper.flatMap((top, k): Triangle[] => {
    const bottom = required(lower[k], "a lower brim triangle");
    return [
      [top[1], top[2], bottom[2]],
      [top[1], bottom[2], bottom[1]],
    ];
  });
}

/** A hat brim: an upper and a lower sheet (the upper faces up, the lower down) and the braid round its edge, merged. */
function tricornGeometry(part: TricornPart, centre: Vec3, color: string): BufferGeometry {
  const below = { x: centre.x, y: centre.y - 1, z: centre.z };
  const above = { x: centre.x, y: centre.y + 1, z: centre.z };
  const middle = { x: centre.x, y: centre.y - part.thickness / 2, z: centre.z };
  const upper = trianglesGeometry(tricornSheet(part, centre, 0), below, "away");
  const lower = trianglesGeometry(tricornSheet(part, centre, part.thickness), above, "away");
  const edge = trianglesGeometry(tricornEdge(part, centre), middle, "away");
  return mergeOrThrow(
    [
      styled(prepare(upper), null, color),
      styled(prepare(lower), null, color),
      styled(prepare(edge), null, ADVENTURER_PALETTE[part.edge]),
    ],
    "brim",
  );
}

/** A prism standing on its own axis: up (a hat), forwards (a button) or sideways (a cuff button). */
function prismGeometry(part: PrismPart, centre: Vec3, color: string): BufferGeometry {
  const prism = cylinderGeometry(part.radiusTop, part.radiusBottom, part.height, part.segments);
  place(prism, { position: { x: 0, y: -part.height / 2, z: 0 } });
  const turns = {
    x: part.axis === "z" ? Math.PI / 2 : 0,
    y: 0,
    z: part.axis === "x" ? -Math.PI / 2 : 0,
  };
  place(prism, { rotation: turns });
  place(prism, { position: centre });
  return styled(prism, null, color);
}

/** One part's geometry in model space, on a side (`sign` +1: as written, -1: the mirrored copy). */
function partGeometry(part: AdventurerPart, sign: number): BufferGeometry {
  const color = ADVENTURER_PALETTE[part.color];
  const centre = { x: part.at.x * sign, y: part.at.y, z: part.at.z };
  if (part.shape === "tricorn") return tricornGeometry(part, centre, color);
  if (part.shape === "prism") return prismGeometry(part, centre, color);
  if (part.bevel === undefined) {
    return block({
      size: part.size,
      at: centre,
      surface: null,
      color,
      ...(part.rotZ === undefined ? {} : { rotationZ: part.rotZ * sign }),
    });
  }
  const rounded = bevelBoxGeometry(part.size, part.bevel, part.taper);
  place(rounded, { rotation: { x: 0, y: 0, z: (part.rotZ ?? 0) * sign }, position: centre });
  return styled(rounded, null, color);
}

/** Turns a part about its joint (pitch, then roll): the rest pose of the sword hanging back. */
function tiltAbout(geometry: BufferGeometry, pivot: Vec3, xDeg: number, zDeg: number): void {
  const turn = placementMatrix({ rotation: { x: degToRad(xDeg), y: 0, z: degToRad(zDeg) } });
  const there = new Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z);
  const back = new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
  geometry.applyMatrix4(there.multiply(turn).multiply(back));
}

/** The bones in joint order, parented as the joint table says, at their rest places. */
function createBones(): Bone[] {
  const bones = ADVENTURER_JOINTS.map((joint) => {
    const bone = new Bone();
    bone.name = joint.name;
    return bone;
  });
  ADVENTURER_JOINTS.forEach((joint, index) => {
    const bone = required(bones[index], `bone "${joint.name}"`);
    const origin = joint.parent === null ? { x: 0, y: 0, z: 0 } : jointPosition(joint.parent);
    bone.position.set(joint.at.x - origin.x, joint.at.y - origin.y, joint.at.z - origin.z);
    if (joint.parent !== null) {
      required(bones[boneIndex(joint.parent)], `bone "${joint.parent}"`).add(bone);
    }
  });
  return bones;
}

/** Adds every part (and the mirrored copies) to the batch, bound to its bone. */
function addParts(batch: MeshBatch): void {
  for (const part of ADVENTURER_PARTS) {
    const copies = part.mirror ? SIDES : [{ sign: 1, suffix: "" }];
    for (const { sign, suffix } of copies) {
      // A mirrored part follows the joint of its side (thighL / thighR), or the shared one (head).
      const bone = jointIndex.has(`${part.bone}${suffix}`) ? `${part.bone}${suffix}` : part.bone;
      const geometry = partGeometry(part, sign);
      if (part.tilt) {
        tiltAbout(geometry, jointPosition(bone), part.tilt.xDeg, part.tilt.zDeg * sign);
      }
      batch.add(bindToBone(geometry, boneIndex(bone)));
    }
  }
}

/**
 * The adventurer (docs/design/01-homepage-meydan.jpg, from behind: a navy long coat, a tricorn hat,
 * brown cross straps, a belt, a sword at the hip, boots), built from chamfered boxes and small prisms
 * (a face with a short beard, lapels, brass buttons, gloves) with vertex colours, all merged into ONE skinned mesh (one draw call, material `flat` of the shared
 * set). Every part is bound to one joint; the joints are named bones (`ADVENTURER_JOINTS`) in a
 * hierarchy under the root `hips`. The figure stands on y = 0, faces +z and is 1.8 m tall with the
 * hat; it casts no shadow (the shadow map is static: the character has a blob shadow instead).
 *
 * Ownership: the geometry and the skeleton belong to the caller (`disposeAdventurer`); the
 * material belongs to the shared set.
 */
export function createAdventurer(materials: MaterialSet): Group {
  const bones = createBones();
  const batch = new MeshBatch();
  addParts(batch);
  const baked = batch.toMesh(ADVENTURER_NAME, materials.flat, { receive: true });

  const mesh = new SkinnedMesh(baked.geometry, baked.material);
  mesh.name = ADVENTURER_NAME;
  mesh.receiveShadow = true;
  // Tiny and almost always in view: no culling (the posed bounds move with the limbs anyway).
  mesh.frustumCulled = false;

  const group = new Group();
  group.name = ADVENTURER_NAME;
  group.add(mesh, required(bones[0], "the root bone"));
  group.updateMatrixWorld(true);
  mesh.bind(new Skeleton(bones));
  return group;
}

/** Frees the geometry and the skeleton's bone texture; the shared materials are left alone. */
export function disposeAdventurer(root: Group, materials: MaterialSet): void {
  disposeObject3D(root, new Set(allMaterials(materials)));
  root.traverse((object) => {
    if (object instanceof SkinnedMesh) object.skeleton.dispose();
  });
}
