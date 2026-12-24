import { Group, Mesh, type BufferGeometry } from "three";

import { MeshBatch } from "@/three/geometry/batch";
import type { MaterialSet } from "@/three/materials/createMaterialSet";
import type { SurfaceName } from "@/three/materials/surfaces";

import { FAR_HOUSES_NAME } from "./contract";
import { toFlatColor } from "./parts/toFlatColor";

/** The textured materials a house is made of (its glass is kept apart). */
const HOUSE_SURFACES: readonly SurfaceName[] = ["plaster", "timber", "roof", "stone", "planks"];

/** A part of a house for the plain mesh: its colours as its textured material would show them. */
function plainPart(mesh: Mesh, geometry: BufferGeometry, mats: MaterialSet): BufferGeometry {
  const surface = HOUSE_SURFACES.find((name) => mats[name] === mesh.material);
  if (!surface) throw new Error(`No plain colour for the house mesh "${mesh.name}"`);
  return toFlatColor(geometry, surface, mats);
}

/**
 * The far version of all the houses together (stage 19A, low tier): two meshes where the houses
 * take six each. Everything but the glass is one plain mesh, the windows one glass mesh, both copied
 * from the finished houses where they stand (the doors shut). Hidden until `updateFarDetail` shows
 * them; the houses themselves stay, with their anchors, doors and outlines.
 */
export function createFarHouses(houses: readonly Group[], mats: MaterialSet): Group {
  const flat = new MeshBatch();
  const glass = new MeshBatch();
  for (const house of houses) {
    house.updateWorldMatrix(true, true);
    house.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const geometry = (object.geometry as BufferGeometry).clone();
      geometry.applyMatrix4(object.matrixWorld);
      if (object.material === mats.glass) glass.add(geometry);
      else flat.add(plainPart(object, geometry, mats));
    });
  }
  const group = new Group();
  group.name = FAR_HOUSES_NAME;
  const meshes = [
    flat.toMesh("houses-far:flat", mats.flat),
    glass.toMesh("houses-far:glass", mats.glass),
  ];
  for (const mesh of meshes) mesh.visible = false;
  group.add(...meshes);
  return group;
}
