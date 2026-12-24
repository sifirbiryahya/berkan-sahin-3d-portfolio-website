import { Mesh, Texture, type Group } from "three";
import { describe, expect, it } from "vitest";

import { TEXTURES } from "@/config/materials";
import { WORLD_HOUSE_LIST } from "@/config/world";

import { createFlatMaterialSet, createMaterialSet } from "../materials/createMaterialSet";

import { buildWorld } from "./buildWorld";
import { FAR_HOUSES_NAME, houseGroupName } from "./contract";
import { geometryTriangles } from "./stats";

const mats = createFlatMaterialSet();

function meshesOf(root: Group["children"][number] | undefined): Mesh[] {
  const found: Mesh[] = [];
  root?.traverse((object) => {
    if (object instanceof Mesh) found.push(object);
  });
  return found;
}

const triangles = (meshes: readonly Mesh[]) =>
  meshes.reduce((sum, mesh) => sum + geometryTriangles(mesh.geometry), 0);

describe("createFarHouses (low tier)", () => {
  const world = buildWorld(mats, { foliageScale: 0.5 });
  const far = meshesOf(world.getObjectByName(FAR_HOUSES_NAME));
  const near = WORLD_HOUSE_LIST.flatMap((house) =>
    meshesOf(world.getObjectByName(houseGroupName(house.id))),
  );

  it("draws all the houses as one plain mesh and one glass mesh", () => {
    expect(far.map((mesh) => mesh.material)).toEqual([mats.flat, mats.glass]);
  });

  it("holds every triangle of the houses, their doors included", () => {
    expect(triangles(far)).toBe(triangles(near));
  });

  it("starts hidden, with the houses themselves drawn", () => {
    expect(far.every((mesh) => !mesh.visible)).toBe(true);
    expect(near.every((mesh) => mesh.visible)).toBe(true);
  });

  it("stands where the houses stand", () => {
    const [flat] = far;
    flat?.geometry.computeBoundingBox();
    const box = flat?.geometry.boundingBox;
    for (const house of WORLD_HOUSE_LIST) {
      expect(house.position.x).toBeGreaterThan(box?.min.x ?? Infinity);
      expect(house.position.x).toBeLessThan(box?.max.x ?? -Infinity);
    }
  });

  // As on a phone: its surfaces do have their colour pictures (only the normal maps are left out).
  it("is built with textured materials too", () => {
    const pictures = Object.fromEntries(
      Object.keys(TEXTURES).map((name) => [name, { color: new Texture() }]),
    );
    const textured = buildWorld(createMaterialSet(pictures), { foliageScale: 0.5 });
    expect(triangles(meshesOf(textured.getObjectByName(FAR_HOUSES_NAME)))).toBe(triangles(far));
  });

  it("is not built for the other tiers", () => {
    expect(buildWorld(mats).getObjectByName(FAR_HOUSES_NAME)).toBeUndefined();
  });
});
