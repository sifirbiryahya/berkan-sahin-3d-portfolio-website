import {
  type BufferGeometry,
  type Group,
  InstancedMesh,
  type Material,
  Mesh,
  Vector3,
} from "three";
import { describe, expect, it, vi } from "vitest";

import { BUDGET } from "@/config/budget";
import {
  ALL_LANTERNS,
  ALL_PLANTERS,
  FENCE,
  FENCE_RUNS,
  FOUNTAIN_KEEP_OUT,
  PORCH_LANTERNS,
  PORCH_PLANTERS,
  PROP_CLEARANCE,
  QUAY_LANTERNS,
  TREES,
  type PropSpot,
} from "@/config/props";
import { PIER } from "@/config/scenery";
import { COAST_X, FOUNTAIN, WORLD_HOUSE_LIST, type WorldHouse } from "@/config/world";
import { degToRad, groundDistance } from "@/lib/geometry";
import { disposeObject3D, type Disposable } from "@/three/geometry/dispose";
import {
  allMaterials,
  createFlatMaterialSet,
  type MaterialSet,
} from "@/three/materials/createMaterialSet";

import { buildWorld } from "./buildWorld";
import { houseGroupName } from "./contract";
import { countStats } from "./stats";
import { meshesOf } from "./testing";

const mats: MaterialSet = createFlatMaterialSet();
const world = buildWorld(mats);

/** Draw calls reserved for the parts that are not built here (sea plane, sky dome and clouds). */
const RESERVED_DRAW_CALLS = 5;
/** The whole scene should stay close to this many draw calls (the budget is the hard limit). */
const DRAW_CALL_TARGET = 75;
const TRIANGLE_TARGET = 30_000;

describe("buildWorld totals", () => {
  const stats = countStats(world);

  it("stays within the render budget, leaving room for sea and sky", () => {
    expect(stats.meshes + RESERVED_DRAW_CALLS).toBeLessThanOrEqual(BUDGET.drawCalls);
    expect(stats.triangles).toBeLessThanOrEqual(BUDGET.triangles);
  });

  it("stays near the planned size (about 75 draw calls, about 30k triangles)", () => {
    expect(stats.meshes).toBeLessThanOrEqual(DRAW_CALL_TARGET);
    expect(stats.triangles).toBeLessThanOrEqual(TRIANGLE_TARGET);
  });

  it("shares the materials of the set: nothing creates its own", () => {
    const shared = new Set<Material>(allMaterials(mats));
    for (const mesh of meshesOf(world)) {
      expect(shared.has(mesh.material as Material), mesh.name).toBe(true);
    }
    expect(stats.materials).toBeLessThanOrEqual(shared.size);
  });

  it("places the four houses from WORLD_HOUSES", () => {
    for (const house of WORLD_HOUSE_LIST) {
      const group = world.getObjectByName(houseGroupName(house.id));
      expect(group, house.id).toBeDefined();
      expect(group?.position.x).toBe(house.position.x);
      expect(group?.position.z).toBe(house.position.z);
      expect(group?.rotation.y).toBeCloseTo(degToRad(house.yawDeg));
    }
  });

  it("instances repeated props: one InstancedMesh per material, not one mesh per prop", () => {
    for (const name of ["trees:round", "trees:cypress", "planters", "lanterns", "fences"]) {
      const group = world.getObjectByName(name) as Group;
      expect(group, name).toBeDefined();
      expect(group.children.length).toBeGreaterThan(0);
      for (const child of group.children) expect(child).toBeInstanceOf(InstancedMesh);
    }
    const lanterns = world.getObjectByName("lanterns") as Group;
    expect((lanterns.children[0] as InstancedMesh).count).toBe(ALL_LANTERNS.length);
    const fences = world.getObjectByName("fences") as Group;
    expect((fences.children[0] as InstancedMesh).count).toBe(
      FENCE_RUNS.reduce((sum, run) => sum + run.segments, 0),
    );
  });

  it("names the boats so they can be animated", () => {
    expect(world.getObjectByName("sailboat:0")).toBeDefined();
  });
});

/** Is a ground point inside a house's footprint grown by `margin` metres? */
function insideHouse(point: { x: number; z: number }, house: WorldHouse, margin: number): boolean {
  const yaw = degToRad(house.yawDeg);
  const dx = point.x - house.position.x;
  const dz = point.z - house.position.z;
  const localX = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const localZ = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return (
    Math.abs(localX) <= house.footprint.width / 2 + margin &&
    Math.abs(localZ) <= house.footprint.depth / 2 + margin
  );
}

const SAMPLE_STEP = 0.5;

/** Points along every fence run (the fence line, not just its segment starts). */
function fencePoints(): PropSpot[] {
  return FENCE_RUNS.flatMap((run) => {
    const yaw = degToRad(run.yawDeg);
    const length = run.segments * FENCE.segmentLength;
    return Array.from({ length: Math.floor(length / SAMPLE_STEP) + 1 }, (_, i) => ({
      x: run.x + Math.cos(yaw) * i * SAMPLE_STEP,
      z: run.z - Math.sin(yaw) * i * SAMPLE_STEP,
    }));
  });
}

const PROP_GROUPS: { name: string; spots: readonly PropSpot[]; clearance: number }[] = [
  { name: "round trees", spots: TREES.round, clearance: PROP_CLEARANCE.round },
  { name: "cypresses", spots: TREES.cypress, clearance: PROP_CLEARANCE.cypress },
  { name: "planters", spots: ALL_PLANTERS, clearance: PROP_CLEARANCE.planter },
  { name: "lanterns", spots: ALL_LANTERNS, clearance: PROP_CLEARANCE.lantern },
  { name: "fences", spots: fencePoints(), clearance: PROP_CLEARANCE.fence },
];

describe("prop layout keep-out rules", () => {
  for (const { name, spots, clearance } of PROP_GROUPS) {
    describe(name, () => {
      it("has props", () => {
        expect(spots.length).toBeGreaterThan(0);
      });

      it("stays out of the fountain's keep-out circle", () => {
        for (const spot of spots) {
          const distance = groundDistance({ x: spot.x, y: 0, z: spot.z }, FOUNTAIN.position);
          expect(distance, `${name} at ${spot.x},${spot.z}`).toBeGreaterThanOrEqual(
            FOUNTAIN_KEEP_OUT + clearance,
          );
        }
      });

      it("stays out of every house footprint", () => {
        for (const spot of spots) {
          for (const house of WORLD_HOUSE_LIST) {
            expect(
              insideHouse(spot, house, clearance),
              `${name} at ${spot.x},${spot.z} vs ${house.id}`,
            ).toBe(false);
          }
        }
      });

      it("keeps away from every door approach point", () => {
        for (const spot of spots) {
          for (const house of WORLD_HOUSE_LIST) {
            const distance = groundDistance(
              { x: spot.x, y: 0, z: spot.z },
              house.doorApproachPoint,
            );
            expect(
              distance,
              `${name} at ${spot.x},${spot.z} vs ${house.id}`,
            ).toBeGreaterThanOrEqual(PROP_CLEARANCE.approach);
          }
        }
      });

      it("stands on the land, not in the sea", () => {
        for (const spot of spots) {
          expect(spot.x).toBeLessThan(COAST_X);
        }
      });
    });
  }

  it("keeps the quay lanterns and fences clear of the pier", () => {
    const half = PIER.width / 2;
    for (const spot of [...QUAY_LANTERNS, ...fencePoints()]) {
      if (spot.x > PIER.startX) {
        expect(Math.abs(spot.z - PIER.z)).toBeGreaterThanOrEqual(half);
      }
    }
  });

  it("derives the porch props from the houses (two lanterns and two planters each)", () => {
    expect(PORCH_LANTERNS).toHaveLength(WORLD_HOUSE_LIST.length * 2);
    expect(PORCH_PLANTERS).toHaveLength(WORLD_HOUSE_LIST.length * 2);
  });
});

describe("disposeObject3D on the whole world", () => {
  it("frees every geometry once and leaves the shared materials alone", () => {
    const fresh = buildWorld(mats);
    const geometries = new Set<BufferGeometry>(meshesOf(fresh).map((mesh) => mesh.geometry));
    const geometrySpies = [...geometries].map((geometry) => vi.spyOn(geometry, "dispose"));
    const materialSpies = allMaterials(mats).map((material) => vi.spyOn(material, "dispose"));

    disposeObject3D(fresh, new Set<Disposable>(allMaterials(mats)));

    for (const spy of geometrySpies) expect(spy).toHaveBeenCalledTimes(1);
    for (const spy of materialSpies) expect(spy).not.toHaveBeenCalled();
  });

  it("does not grow when the world is built and freed again and again", () => {
    // Re-entry: every build creates its own geometries; none are shared across builds.
    const seen = new Set<BufferGeometry>();
    for (let i = 0; i < 3; i += 1) {
      const fresh = buildWorld(mats);
      for (const mesh of meshesOf(fresh)) {
        expect(seen.has(mesh.geometry)).toBe(false);
        seen.add(mesh.geometry);
      }
      disposeObject3D(fresh, new Set<Disposable>(allMaterials(mats)));
    }
  });

  it("every mesh is a Mesh with a name and a bounding volume that contains its vertices", () => {
    const point = new Vector3();
    for (const mesh of meshesOf(world)) {
      expect(mesh).toBeInstanceOf(Mesh);
      expect(mesh.name).not.toBe("");
      const geometry = mesh.geometry;
      geometry.computeBoundingSphere();
      const sphere = geometry.boundingSphere;
      expect(sphere).not.toBeNull();
      const position = geometry.getAttribute("position");
      for (
        let i = 0;
        i < position.count;
        i += position.count > 1 ? Math.ceil(position.count / 20) : 1
      ) {
        point.fromBufferAttribute(position, i);
        expect(sphere?.distanceToPoint(point)).toBeLessThanOrEqual(1e-3);
      }
    }
  });
});
