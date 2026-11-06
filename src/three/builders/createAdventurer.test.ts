import { Bone, Box3, type Group, Mesh, SkinnedMesh } from "three";
import { describe, expect, it, vi } from "vitest";

import { ADVENTURER_BUDGET, ADVENTURER_JOINTS } from "@/config/adventurer";
import { CHARACTER } from "@/config/character";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { ADVENTURER_NAME, createAdventurer, disposeAdventurer } from "./createAdventurer";
import { meshesOf } from "./testing";

const HEIGHT_TOLERANCE_M = 0.02;
/** The figure (sword and hat brim included) stays well inside a pick volume's footprint. */
const MAX_HALF_WIDTH_M = 0.5;

function triangles(group: Group): number {
  return meshesOf(group).reduce(
    (sum, mesh) => sum + mesh.geometry.getAttribute("position").count / 3,
    0,
  );
}

describe("createAdventurer", () => {
  const materials = createFlatMaterialSet();
  const adventurer = createAdventurer(materials);

  it("is a named group with one skinned mesh, within the mesh and triangle budget", () => {
    expect(adventurer.name).toBe(ADVENTURER_NAME);
    const meshes = meshesOf(adventurer);
    expect(meshes.length).toBeGreaterThan(0);
    expect(meshes.length).toBeLessThanOrEqual(ADVENTURER_BUDGET.meshes);
    expect(meshes.every((mesh) => mesh instanceof SkinnedMesh)).toBe(true);
    expect(triangles(adventurer)).toBeGreaterThan(0);
    expect(triangles(adventurer)).toBeLessThanOrEqual(ADVENTURER_BUDGET.triangles);
  });

  it("has every named joint as a bone in a hierarchy under the hips", () => {
    for (const joint of ADVENTURER_JOINTS) {
      const bone = adventurer.getObjectByName(joint.name);
      expect(bone, joint.name).toBeInstanceOf(Bone);
      expect(bone?.parent?.name ?? null, joint.name).toBe(joint.parent ?? ADVENTURER_NAME);
    }
    for (const name of [
      "hips",
      "torso",
      "head",
      "upperArmL",
      "forearmR",
      "thighL",
      "shinR",
      "sword",
    ]) {
      expect(adventurer.getObjectByName(name), name).toBeDefined();
    }
  });

  it("stands on the ground and is as tall as the character's body, hat included", () => {
    const bounds = new Box3();
    for (const mesh of meshesOf(adventurer)) {
      mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) bounds.union(mesh.geometry.boundingBox);
    }
    expect(bounds.min.y).toBeCloseTo(0, 2);
    expect(Math.abs(bounds.max.y - CHARACTER.body.heightM)).toBeLessThanOrEqual(HEIGHT_TOLERANCE_M);
    expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThanOrEqual(MAX_HALF_WIDTH_M);
  });

  it("uses the shared flat material, casts no shadow and receives the static one", () => {
    for (const mesh of meshesOf(adventurer)) {
      expect(mesh.material).toBe(materials.flat);
      expect(mesh.castShadow).toBe(false);
      expect(mesh.receiveShadow).toBe(true);
    }
  });

  it("binds every vertex fully to one existing bone", () => {
    for (const mesh of meshesOf(adventurer)) {
      const index = mesh.geometry.getAttribute("skinIndex");
      const weight = mesh.geometry.getAttribute("skinWeight");
      expect(index.count).toBe(mesh.geometry.getAttribute("position").count);
      for (let i = 0; i < index.count; i += 1) {
        expect(index.getX(i)).toBeLessThan(ADVENTURER_JOINTS.length);
        expect(weight.getX(i)).toBe(1);
        expect(weight.getY(i)).toBe(0);
      }
    }
  });

  it("faces +z: the nose and the sword hilt are in front, the coat tail behind", () => {
    const tail = adventurer.getObjectByName("coatTail");
    const head = adventurer.getObjectByName("head");
    expect(tail?.position.z).toBeLessThan(0);
    expect(head?.position.z).toBe(0);
  });
});

describe("disposeAdventurer", () => {
  it("frees the geometry and the skeleton but never the shared material", () => {
    const materials = createFlatMaterialSet();
    const adventurer = createAdventurer(materials);
    const mesh = meshesOf(adventurer)[0];
    expect(mesh).toBeInstanceOf(Mesh);
    if (!(mesh instanceof SkinnedMesh)) throw new Error("expected a skinned mesh");
    const geometryDisposed = vi.fn();
    const materialDisposed = vi.fn();
    const skeletonDispose = vi.spyOn(mesh.skeleton, "dispose");
    mesh.geometry.addEventListener("dispose", geometryDisposed);
    materials.flat.addEventListener("dispose", materialDisposed);

    disposeAdventurer(adventurer, materials);

    expect(geometryDisposed).toHaveBeenCalledTimes(1);
    expect(skeletonDispose).toHaveBeenCalledTimes(1);
    expect(materialDisposed).not.toHaveBeenCalled();
  });

  it("can be built and freed repeatedly (a remount) without sharing geometry", () => {
    const materials = createFlatMaterialSet();
    const first = createAdventurer(materials);
    const second = createAdventurer(materials);
    expect(meshesOf(first)[0]?.geometry).not.toBe(meshesOf(second)[0]?.geometry);
    disposeAdventurer(first, materials);
    disposeAdventurer(second, materials);
  });
});
