import type { Mesh } from "three";
import { describe, expect, it } from "vitest";

import { RESERVED_LAND, boxContains, drawnPaths } from "@/config/districts";
import { WALK_BOUNDS } from "@/config/navigation";
import { BEACH, GROUND } from "@/config/scenery";
import { COAST_X } from "@/config/world";

import { createFlatMaterialSet } from "../materials/createMaterialSet";

import { beachGeometry } from "./createBeach";
import { createGround, pickPlaneBounds } from "./createGround";
import { pathGeometries } from "./createPaths";
import { flowerPlantings, forestPlantings, tuftPlantings } from "./scatter";
import { distanceToReservedLand, landHeight } from "./terrain";

/** Points spread over a box (its corners, edge middles and centre). */
function samples(box: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  const xs = [box.minX, (box.minX + box.maxX) / 2, box.maxX];
  const zs = [box.minZ, (box.minZ + box.maxZ) / 2, box.maxZ];
  return xs.flatMap((x) => zs.map((z) => ({ x, z })));
}

describe("the land of the districts and paths (docs/adr/0019)", () => {
  it("is flat, whatever the hills do around it", () => {
    for (const box of RESERVED_LAND) {
      for (const point of samples(box)) expect(landHeight(point.x, point.z)).toBe(0);
    }
  });

  it("grows no forest and no ground cover", () => {
    const plantings = [...forestPlantings(), ...tuftPlantings(), ...flowerPlantings()];
    expect(plantings.length).toBeGreaterThan(0);
    for (const item of plantings) {
      expect(RESERVED_LAND.some((box) => boxContains(box, item))).toBe(false);
      expect(distanceToReservedLand(item.x, item.z)).toBeGreaterThan(0);
    }
  });
});

describe("the paths", () => {
  it("draws one strip per path, just above the ground, over its own box", () => {
    const strips = pathGeometries();
    const boxes = drawnPaths();
    expect(strips).toHaveLength(boxes.length);
    strips.forEach((strip, index) => {
      strip.computeBoundingBox();
      const bounds = strip.boundingBox;
      const box = boxes[index];
      if (!bounds || !box) throw new Error("no bounds");
      expect(bounds.min.x).toBeCloseTo(box.minX, 6);
      expect(bounds.max.z).toBeCloseTo(box.maxZ, 6);
      expect(bounds.min.y).toBeGreaterThan(0);
      expect(strip.getAttribute("color")).toBeDefined();
    });
  });
});

describe("the beach", () => {
  it("runs along the coast south of the quay and slopes under the water", () => {
    const geometry = beachGeometry();
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;
    if (!bounds) throw new Error("no bounds");
    expect(bounds.min.z).toBe(BEACH.startZ);
    expect(bounds.max.z).toBe(BEACH.endZ);
    expect(bounds.min.x).toBeCloseTo(COAST_X - BEACH.widthM, 6);
    expect(bounds.max.x).toBeGreaterThan(COAST_X);
    expect(bounds.min.y).toBeLessThan(GROUND.quay.bottom + 1);
    // Every face looks up.
    const normals = geometry.getAttribute("normal");
    for (let i = 0; i < normals.count; i += 1) expect(normals.getY(i)).toBeGreaterThan(0);
  });

  it("is drawn with the sand material alone, so the night tint reaches nothing else", () => {
    const mats = createFlatMaterialSet();
    const ground = createGround(mats);
    const sandMeshes = ground.children.filter(
      (child): child is Mesh => "material" in child && child.name === "beach",
    );
    expect(sandMeshes).toHaveLength(1);
    expect(sandMeshes[0]?.material).toBe(mats.sand);
    const far = ground.children.find((child) => child.name === "land-far") as Mesh | undefined;
    expect(far?.material).toBe(mats.flat);
  });

  it("takes over where the quay ends", () => {
    expect(GROUND.quay.zMax).toBe(BEACH.startZ);
  });
});

describe("the picking plane", () => {
  it("covers every walkable box on land and stops at the quay line", () => {
    const pick = pickPlaneBounds();
    expect(pick.minX).toBeLessThanOrEqual(WALK_BOUNDS.minX);
    expect(pick.minZ).toBeLessThanOrEqual(WALK_BOUNDS.minZ);
    expect(pick.maxZ).toBeGreaterThanOrEqual(WALK_BOUNDS.maxZ);
    expect(pick.maxX).toBeLessThan(COAST_X);
  });
});
