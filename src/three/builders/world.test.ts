import {
  type BufferGeometry,
  type Group,
  InstancedMesh,
  type Material,
  Mesh,
  Vector3,
} from "three";
import { describe, expect, it, vi } from "vitest";

import { budgetDrawCalls, budgetTriangles } from "@/config/budget";
import { QUALITY, QUALITY_TIERS } from "@/config/quality";
import {
  ALL_LANTERNS,
  ALL_PLANTERS,
  BENCHES,
  BUSHES,
  DOOR_LANES,
  FLOWER_BEDS,
  FLOWER_BUSHES,
  ROSE_BUSHES,
  MARKET_STALLS,
  WELLS,
  distanceToSegment,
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
import { BOATS, PIER } from "@/config/scenery";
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
import { CASTLE_FLAGS_MESH } from "./createCastleIsland";
import { FOUNTAIN_JETS_MESH } from "./createFountain";
import { loadModelSetFromDisk } from "@/three/models/testing";

import { countStats } from "./stats";
import { meshesOf } from "./testing";

const mats: MaterialSet = createFlatMaterialSet();
// The real baked models (public/models), as the browser loads them.
const models = await loadModelSetFromDisk();
const world = buildWorld(mats, { models });

/** Draw calls reserved for the parts that are not built here (sea plane, sky dome and clouds). */
const RESERVED_DRAW_CALLS = 5;
/** The whole scene should stay close to this many draw calls (the budget is the hard limit). */
const DRAW_CALL_TARGET = 100;
const TRIANGLE_TARGET = 140_000;

describe("buildWorld totals", () => {
  const stats = countStats(world);

  it.each(QUALITY_TIERS)(
    "stays within the render budget of the %s tier, leaving room for sea and sky",
    (tier) => {
      const built = buildWorld(mats, { models, foliageScale: QUALITY[tier].foliageScale });
      const tierStats = countStats(built);
      expect(tierStats.meshes + RESERVED_DRAW_CALLS).toBeLessThanOrEqual(budgetDrawCalls(tier));
      expect(tierStats.triangles).toBeLessThanOrEqual(budgetTriangles(tier));
      disposeObject3D(built, new Set<Disposable>(allMaterials(mats)));
    },
  );

  it("stays near the planned size (at most 100 draw calls, 140k triangles)", () => {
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
    const repeated = [
      "trees:round",
      "trees:cypress",
      "trees:pine",
      "bushes",
      "flower-bushes",
      "planters",
      "lanterns",
      "fences",
      "tufts",
      "wildflowers",
      "forest:round",
      "forest:pine",
    ];
    for (const name of repeated) {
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
    for (const index of BOATS.keys()) {
      expect(world.getObjectByName(`sailboat:${index}`)).toBeDefined();
    }
    expect(BOATS).toHaveLength(3);
  });

  it("draws each sailboat as one mesh on the flat material (one draw call)", () => {
    for (const index of BOATS.keys()) {
      const boat = world.getObjectByName(`sailboat:${index}`);
      const meshes = boat ? meshesOf(boat) : [];
      expect(meshes).toHaveLength(1);
      expect(meshes[0]?.material).toBe(mats.flat);
    }
  });

  it("builds the animated castle flags and fountain jets under their well-known names", () => {
    expect(world.getObjectByName(CASTLE_FLAGS_MESH)).toBeInstanceOf(Mesh);
    expect(world.getObjectByName(FOUNTAIN_JETS_MESH)).toBeInstanceOf(Mesh);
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
  { name: "pines", spots: TREES.pine, clearance: PROP_CLEARANCE.pine },
  { name: "bushes", spots: BUSHES, clearance: PROP_CLEARANCE.bush },
  { name: "flower bushes", spots: FLOWER_BUSHES, clearance: PROP_CLEARANCE.bush },
  { name: "rose bushes", spots: ROSE_BUSHES, clearance: PROP_CLEARANCE.bush },
  { name: "benches", spots: BENCHES, clearance: PROP_CLEARANCE.bench },
  { name: "wells", spots: WELLS, clearance: PROP_CLEARANCE.well },
  { name: "market stalls", spots: MARKET_STALLS, clearance: PROP_CLEARANCE.stall },
  { name: "flower beds", spots: FLOWER_BEDS, clearance: PROP_CLEARANCE.bed },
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
});

/**
 * The dressing laid out by props.ts keeps a walking lane free (the porch and quay props are derived
 * from the houses and the quay instead): exactly these groups are checked, and each name must exist
 * in PROP_GROUPS.
 */
const DOOR_LANE_GROUPS = [
  "round trees",
  "cypresses",
  "pines",
  "bushes",
  "flower bushes",
  "rose bushes",
  "benches",
  "wells",
  "flower beds",
] as const;

describe("prop layout: door lanes", () => {
  it.each(DOOR_LANE_GROUPS)(
    "%s leave the walking lane from every door to the fountain free",
    (name) => {
      const group = PROP_GROUPS.find((candidate) => candidate.name === name);
      expect(group, `no prop group called ${name}`).toBeDefined();
      for (const spot of group?.spots ?? []) {
        for (const lane of DOOR_LANES) {
          expect(
            distanceToSegment(spot, lane.from, lane.to),
            `${name} at ${spot.x},${spot.z}`,
          ).toBeGreaterThanOrEqual(PROP_CLEARANCE.doorLane);
        }
      }
    },
  );
});

describe("prop layout: the quay", () => {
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
    const fresh = buildWorld(mats, { models });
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
      const fresh = buildWorld(mats, { models });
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
