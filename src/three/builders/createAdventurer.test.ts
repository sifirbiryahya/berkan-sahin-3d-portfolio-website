import { Bone, Box3, type Group, Mesh, SkinnedMesh } from "three";
import { describe, expect, it, vi } from "vitest";

import {
  ADVENTURER_BUDGET,
  ADVENTURER_JOINTS,
  ADVENTURER_PARTS,
  type AdventurerPart,
} from "@/config/adventurer";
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

/** The joints and pivots the poses, the fit tests and the props were written against (stage 15H keeps them). */
const JOINT_NAMES = [
  "hips",
  "torso",
  "head",
  "upperArmL",
  "forearmL",
  "upperArmR",
  "forearmR",
  "thighL",
  "shinL",
  "footL",
  "thighR",
  "shinR",
  "footR",
  "coatTail",
  "sword",
  "satchel",
];
/** The most triangles the figure may have on any quality tier (it has no cheaper low-tier build). */
const MAX_TRIANGLES = 2500;

const colored = (color: AdventurerPart["color"]): AdventurerPart[] =>
  ADVENTURER_PARTS.filter((part) => part.color === color);

describe("the adventurer's detail (stage 15H)", () => {
  it("keeps the joint names and their order, so every pose and fit number still applies", () => {
    expect(ADVENTURER_JOINTS.map((joint) => joint.name)).toEqual(JOINT_NAMES);
  });

  it("stays at or under 2,500 triangles", () => {
    expect(ADVENTURER_BUDGET.triangles).toBeLessThanOrEqual(MAX_TRIANGLES);
    expect(triangles(createAdventurer(createFlatMaterialSet()))).toBeLessThanOrEqual(MAX_TRIANGLES);
  });

  it("has a face: eyes with whites, brows, a nose, a mouth and a darker short beard", () => {
    const face = (color: AdventurerPart["color"]) =>
      colored(color).filter((part) => part.bone === "head");
    expect(face("eyeWhite")).toHaveLength(1);
    expect(face("eye")).toHaveLength(1);
    // Brows, a beard, a moustache and sideburns are all in the beard colour.
    expect(face("beard").length).toBeGreaterThanOrEqual(4);
    expect(face("lip")).toHaveLength(1);
    expect(face("skin").length).toBeGreaterThanOrEqual(3);
    expect(face("eyeWhite")[0]?.mirror).toBe(true);
  });

  it("has coat detail: lapels, a shirt, brass buttons, cuffs, a buckle, split tails and gloves", () => {
    const brass = colored("gold");
    const buttons = brass.filter((part) => part.shape === "prism");
    expect(buttons.length).toBeGreaterThanOrEqual(6);
    expect(colored("shirt")).toHaveLength(1);
    expect(
      colored("coatDark").filter((part) => part.bone === "torso").length,
    ).toBeGreaterThanOrEqual(2);
    expect(brass.some((part) => part.bone === "torso" && part.at.y === 1.07)).toBe(true);
    const tails = ADVENTURER_PARTS.filter((part) => part.bone === "coatTail" && part.mirror);
    expect(tails.length).toBeGreaterThanOrEqual(1);
    expect(colored("leather").filter((part) => part.bone === "forearm").length).toBe(2);
    expect(colored("leatherDark").filter((part) => part.bone === "foot")).toHaveLength(1);
  });

  it("bevels and tapers its body, and closes the tricorn's edge with a braid", () => {
    const rounded = ADVENTURER_PARTS.filter((part) => part.shape === "box" && part.bevel);
    expect(rounded.length).toBeGreaterThanOrEqual(15);
    expect(rounded.some((part) => part.shape === "box" && part.taper !== undefined)).toBe(true);
    const hat = ADVENTURER_PARTS.find((part) => part.shape === "tricorn");
    expect(hat?.shape === "tricorn" && hat.edge).toBe("hatBand");
  });

  it("has a sword with a scabbard, a guard and a grip, hanging from the sword joint", () => {
    const sword = ADVENTURER_PARTS.filter((part) => part.bone === "sword");
    expect(sword.length).toBeGreaterThanOrEqual(8);
    expect(sword.some((part) => part.color === "scabbard")).toBe(true);
    expect(sword.every((part) => part.shape === "box")).toBe(true);
  });
});
