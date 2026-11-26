import { Box3, InstancedMesh, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { DISTRICTS, boxContains, mainGate, type GroundBox } from "@/config/districts";
import {
  CAROUSEL,
  LUNAPARK_ARCH_MODEL,
  LUNAPARK_BENCHES,
  LUNAPARK_BIN_SOLID_M,
  LUNAPARK_BOUNDS,
  LUNAPARK_NAMES,
  LUNAPARK_QUEUE_FOOTPRINT,
  LUNAPARK_STALL_FOOTPRINT,
  LUNAPARK_STALLS,
  LUNAPARK_USABLES,
  RIDES,
  RIDE_IDS,
  TICKET_BOOTH,
  WHEEL,
  lunaparkObstacles,
  type LunaparkObstacle,
} from "@/config/lunapark";
import { NIGHT_POOL_NAMES } from "@/config/nightPools";
import { DISTRICT_MODELS, DISTRICT_MODEL_IDS } from "@/config/models";
import { SPAWN_POINT } from "@/config/world";
import { degToRad } from "@/lib/geometry";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { isWalkable } from "@/three/navigation/grid";
import { planRoute } from "@/three/navigation/planner";
import { getWorldGrid } from "@/three/navigation/worldGrid";
import { loadModelSetFromDisk } from "@/three/models/testing";
import { runStagedBuild } from "@/three/world/stagedBuild";

import { createSquareLife } from "../../life/squareLife";
import { districtBuildStages, createDistrictsGroup, buildDistricts } from "../buildDistricts";
import { districtGroupName } from "../contract";
import { countStats } from "../stats";
import { createLunaparkBatches } from "./batches";
import { createLunapark } from "./createLunapark";
import { addArch, addStalls } from "./entrance";

const grid = getWorldGrid();
// The real baked models (public/models), as the browser loads them.
const models = await loadModelSetFromDisk(DISTRICT_MODEL_IDS);
const mats = createFlatMaterialSet();
const lunapark = DISTRICTS.lunapark;

const HALF = 1 / 2;
/** The shell (floor, fence and name boards in one timber mesh) is built apart: two calls. */
const SHELL_CALLS = 2;
/** The quality tiers' foliage scales (config/quality.ts: low 0.5, medium and high 1). */
const LOW_TIER_SCALE = 0.5;
/** The plan's own target under the district's limit (docs/plans/stage-12f-lunapark.md, B2). */
/** How far a slanted beam may reach under the ground at its foot (metres). */
const LEG_SINK_M = 0.15;
const TRIANGLE_TARGET = 25_000;
/**
 * The fun fair's meshes without models, in the order they are added: stage 15E' added the standing
 * metal and the carousel's and the ship's moving metal (the wheel's frame became metal itself).
 */
const MESH_NAMES = [
  LUNAPARK_NAMES.flat,
  LUNAPARK_NAMES.metal,
  LUNAPARK_NAMES.bulbs,
  LUNAPARK_NAMES.wheel,
  LUNAPARK_NAMES.wheelBulbs,
  LUNAPARK_NAMES.cabins,
  LUNAPARK_NAMES.carousel,
  LUNAPARK_NAMES.carouselMetal,
  LUNAPARK_NAMES.carouselBulbs,
  LUNAPARK_NAMES.horses,
  LUNAPARK_NAMES.ship,
  LUNAPARK_NAMES.shipMetal,
  // Stage 15F: the ship's bulbs on the glass material, and the night light pools (one instanced mesh).
  LUNAPARK_NAMES.shipBulbs,
  NIGHT_POOL_NAMES.lunapark,
];
/** With the models loaded the props' atlas mesh joins them (one more draw call). */
const MESH_NAMES_WITH_MODELS = [...MESH_NAMES, LUNAPARK_NAMES.atlas];

function boxOf(obstacle: LunaparkObstacle): GroundBox {
  if (obstacle.kind === "circle") {
    const { center, radius } = obstacle;
    return {
      minX: center.x - radius,
      maxX: center.x + radius,
      minZ: center.z - radius,
      maxZ: center.z + radius,
    };
  }
  const yaw = degToRad(obstacle.yawDeg);
  const { center, width, depth } = obstacle;
  const reachX = Math.abs(Math.cos(yaw)) * width * HALF + Math.abs(Math.sin(yaw)) * depth * HALF;
  const reachZ = Math.abs(Math.sin(yaw)) * width * HALF + Math.abs(Math.cos(yaw)) * depth * HALF;
  return {
    minX: center.x - reachX,
    maxX: center.x + reachX,
    minZ: center.z - reachZ,
    maxZ: center.z + reachZ,
  };
}

function inside(box: GroundBox, outer: GroundBox): boolean {
  return (
    box.minX >= outer.minX &&
    box.maxX <= outer.maxX &&
    box.minZ >= outer.minZ &&
    box.maxZ <= outer.maxZ
  );
}

const meshNames = (root: ReturnType<typeof createDistrictsGroup>): string[] => {
  const names: string[] = [];
  root.traverse((object) => {
    if (object instanceof Mesh) names.push(object.name);
  });
  return names;
};

describe("the fun fair on the district registry (docs/adr/0019, 12F)", () => {
  it("is open, on land, fenced, with its gate on the promenade side", () => {
    expect(lunapark.open).toBe(true);
    expect(lunapark.overWater).toBe(false);
    expect(lunapark.shell.fence).toBe(true);
    expect(mainGate(lunapark).yawDeg).toBe(0);
  });

  it("puts the arrival south of the gate, inside the bounds", () => {
    expect(boxContains(LUNAPARK_BOUNDS, lunapark.arrival)).toBe(true);
    expect(lunapark.arrival.z).toBeGreaterThan(mainGate(lunapark).approach.z);
  });
});

describe("the fun fair's layout", () => {
  it("keeps every solid part inside the district", () => {
    for (const obstacle of lunaparkObstacles()) {
      expect(inside(boxOf(obstacle), LUNAPARK_BOUNDS), obstacle.id).toBe(true);
    }
  });

  it("keeps the built content inside the district's ground plan", () => {
    const group = createLunapark(mats);
    group.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(group);
    expect(bounds.min.x).toBeGreaterThanOrEqual(LUNAPARK_BOUNDS.minX);
    expect(bounds.max.x).toBeLessThanOrEqual(LUNAPARK_BOUNDS.maxX);
    expect(bounds.min.z).toBeGreaterThanOrEqual(LUNAPARK_BOUNDS.minZ);
    expect(bounds.max.z).toBeLessThanOrEqual(LUNAPARK_BOUNDS.maxZ);
    // The slanted legs end a hair under the ground (their square ends are sunk into it).
    expect(bounds.min.y).toBeGreaterThanOrEqual(-LEG_SINK_M);
    // The wheel is the tallest thing: about 26 m.
    expect(bounds.max.y).toBeGreaterThan(WHEEL.hubY + WHEEL.radiusM);
  });

  it("lets no solid of one ride lie on a solid of another, or on the dressing", () => {
    const shapes = lunaparkObstacles().map((obstacle) => ({ obstacle, box: boxOf(obstacle) }));
    const clashes: string[] = [];
    // The parts of one ride (its legs, hull, platform) meet by design.
    const rideOf = (id: string) => id.split(":").slice(0, 2).join(":");
    shapes.forEach((a, index) => {
      for (const b of shapes.slice(index + 1)) {
        const [first, second] = [a.obstacle.id, b.obstacle.id];
        if (/^lunapark:(wheel|ship)/.test(first) && rideOf(first) === rideOf(second)) continue;
        const overlap =
          a.box.minX + 0.02 < b.box.maxX - 0.02 &&
          b.box.minX + 0.02 < a.box.maxX - 0.02 &&
          a.box.minZ + 0.02 < b.box.maxZ - 0.02 &&
          b.box.minZ + 0.02 < a.box.maxZ - 0.02;
        if (overlap) clashes.push(`${a.obstacle.id} / ${b.obstacle.id}`);
      }
    });
    expect(clashes).toEqual([]);
  });

  it("lists the three rides and a bench in the Aletler menu", () => {
    expect(LUNAPARK_USABLES.map((usable) => usable.id)).toEqual([
      "wheel",
      "carousel",
      "ship",
      "lunapark-bench",
    ]);
  });
});

describe("the fun fair on the navigation grid", () => {
  const life = createSquareLife();
  const gate = mainGate(lunapark).approach;

  it("joins the gate and the arrival point to the spawn point and to each other", () => {
    for (const [name, point] of [
      ["gate", gate],
      ["arrival", lunapark.arrival],
    ] as const) {
      expect(isWalkable(grid, point), name).toBe(true);
      expect(planRoute(grid, SPAWN_POINT, point)?.exact, name).toBe(true);
      expect(planRoute(grid, lunapark.arrival, point)?.exact, name).toBe(true);
    }
  });

  it("reaches the three boarding points exactly from the promenade, the gate and the arrival", () => {
    for (const id of RIDE_IDS) {
      const { boarding } = RIDES[id];
      expect(isWalkable(grid, boarding), id).toBe(true);
      for (const from of [SPAWN_POINT, gate, lunapark.arrival]) {
        expect(planRoute(grid, from, boarding)?.exact, id).toBe(true);
      }
    }
  });

  it("keeps every boarding point outside the solids", () => {
    for (const id of RIDE_IDS) {
      const { boarding } = RIDES[id];
      for (const obstacle of lunaparkObstacles()) {
        const box = boxOf(obstacle);
        const within =
          boarding.x > box.minX &&
          boarding.x < box.maxX &&
          boarding.z > box.minZ &&
          boarding.z < box.maxZ;
        expect(within, `${id} in ${obstacle.id}`).toBe(false);
      }
    }
  });

  it("has a click volume on every ride and twelve cabins and horses", () => {
    for (const id of RIDE_IDS) {
      expect(RIDES[id].click.length, id).toBeGreaterThan(0);
      expect(RIDES[id].slots, id).toBeGreaterThan(0);
    }
    expect(RIDES.wheel.slots).toBe(12);
    expect(RIDES.carousel.slots).toBe(12);
    expect(CAROUSEL.horseCount).toBe(12);
    expect(WHEEL.cabinCount).toBe(12);
  });

  it("does not block the approach of a bench, which is reached from the arrival and the gate", () => {
    const seats = life.seats.filter((seat) => seat.id.startsWith("lunapark-bench:"));
    expect(seats).toHaveLength(LUNAPARK_BENCHES.length);
    for (const seat of seats) {
      expect(isWalkable(grid, seat.approach), seat.id).toBe(true);
      for (const from of [lunapark.arrival, gate, SPAWN_POINT]) {
        expect(planRoute(grid, from, seat.approach)?.exact, seat.id).toBe(true);
      }
    }
  });
});

describe("the gatehouse, stalls, bins and queue barriers without their models (stage 15E)", () => {
  /** How close a corner of the drawn box must be to the corner of its obstacle (metres). */
  const CORNER_TOLERANCE_M = 1e-3;
  const solids = lunaparkObstacles().filter((o) => /^lunapark:(arch|stall|bin|queue)/.test(o.id));
  const batches = createLunaparkBatches();
  addArch(batches);
  addStalls(batches);
  const positions = batches.flat
    .toMesh("fallback", new MeshBasicMaterial())
    .geometry.getAttribute("position");

  const hasVertexAt = (x: number, z: number): boolean => {
    for (let i = 0; i < positions.count; i += 1) {
      if (
        Math.abs(positions.getX(i) - x) < CORNER_TOLERANCE_M &&
        Math.abs(positions.getZ(i) - z) < CORNER_TOLERANCE_M
      ) {
        return true;
      }
    }
    return false;
  };

  it("has an obstacle for each of the four kinds", () => {
    for (const kind of ["arch", "stall", "bin", "queue"]) {
      expect(
        solids.some((o) => o.id.startsWith(`lunapark:${kind}`)),
        kind,
      ).toBe(true);
    }
  });

  it("draws a box on every one of their obstacles, so none is an invisible wall", () => {
    for (const obstacle of solids) {
      const box = boxOf(obstacle);
      expect(hasVertexAt(box.minX, box.minZ), obstacle.id).toBe(true);
      expect(hasVertexAt(box.maxX, box.maxZ), obstacle.id).toBe(true);
    }
  });
});

describe("the fun fair's build cost", () => {
  const full = countStats(createLunapark(mats));
  const medium = countStats(createLunapark(mats, 1));
  const low = countStats(createLunapark(mats, LOW_TIER_SCALE));

  it("stays within the district's budget, shell included, on every tier", () => {
    for (const [tier, stats] of [
      ["full", full],
      ["medium", medium],
      ["low", low],
    ] as const) {
      expect(stats.meshes + SHELL_CALLS, tier).toBeLessThanOrEqual(lunapark.budget.drawCalls);
      expect(stats.triangles, tier).toBeLessThanOrEqual(lunapark.budget.triangles);
      expect(stats.triangles, tier).toBeLessThan(TRIANGLE_TARGET);
    }
  });

  it("is fourteen meshes on every tier (the thinning leaves out parts, not calls)", () => {
    expect(full.meshes).toBe(MESH_NAMES.length);
    expect(medium.meshes).toBe(MESH_NAMES.length);
    expect(low.meshes).toBe(MESH_NAMES.length);
  });

  it("thins the light strings, the wheel's lattice and the canopy's scallops on the low tier", () => {
    expect(low.triangles).toBeLessThan(full.triangles);
    expect(medium.triangles).toBe(full.triangles);
  });
});

describe("the fun fair's meshes", () => {
  const fullGroup = createLunapark(mats);
  const lowGroup = createLunapark(mats, LOW_TIER_SCALE);

  it("are named and counted: fourteen, each once", () => {
    for (const group of [fullGroup, lowGroup]) {
      expect(group.name).toBe(LUNAPARK_NAMES.group);
      const names: string[] = [];
      group.traverse((object) => {
        if (object instanceof Mesh) names.push(object.name);
      });
      expect([...names].sort()).toEqual([...MESH_NAMES].sort());
    }
  });

  it("draw the cabins and the horses as twelve instances each, on every tier", () => {
    for (const group of [fullGroup, lowGroup]) {
      for (const name of [LUNAPARK_NAMES.cabins, LUNAPARK_NAMES.horses]) {
        const mesh = group.getObjectByName(name);
        expect(mesh, name).toBeInstanceOf(InstancedMesh);
        expect((mesh as InstancedMesh).count, name).toBe(12);
        expect((mesh as InstancedMesh).instanceColor, name).not.toBeNull();
      }
    }
  });

  it("carry the moving parts on named pivots, casting no shadow", () => {
    for (const name of Object.values(LUNAPARK_NAMES.pivot)) {
      const pivot = fullGroup.getObjectByName(name);
      expect(pivot, name).toBeDefined();
      expect(pivot?.children.length, name).toBeGreaterThan(0);
      pivot?.traverse((object) => {
        if (object instanceof Mesh) expect(object.castShadow, object.name).toBe(false);
      });
    }
    // The cabins hang on the hub, which does not turn.
    expect(fullGroup.getObjectByName(LUNAPARK_NAMES.wheelHub)).toBeDefined();
  });

  it("keep the standing parts casting shadows and write the bulbs' colours into the vertices", () => {
    const flat = fullGroup.getObjectByName(LUNAPARK_NAMES.flat) as Mesh;
    expect(flat.castShadow).toBe(true);
    for (const name of [
      LUNAPARK_NAMES.bulbs,
      LUNAPARK_NAMES.wheelBulbs,
      LUNAPARK_NAMES.carouselBulbs,
    ]) {
      const bulbs = fullGroup.getObjectByName(name) as Mesh;
      expect(bulbs.castShadow, name).toBe(false);
      expect(bulbs.receiveShadow, name).toBe(false);
      expect(bulbs.material, name).toBeInstanceOf(MeshBasicMaterial);
      expect((bulbs.material as MeshBasicMaterial).name, name).toBe("glass");
      expect(bulbs.geometry.getAttribute("color"), name).toBeDefined();
    }
  });
});

describe("the fun fair's staged build (docs/adr/0019)", () => {
  it("is built in several stages, between its shell and its last stage", () => {
    const stages = districtBuildStages(mats, undefined, [lunapark]);
    expect(stages.length).toBeGreaterThan(8);
    expect(stages[0]?.name).toBe("district:lunapark:shell");
    expect(stages[stages.length - 1]?.name).toBe("district:lunapark:content");
  });

  it("adds only the shell to the scene until its last stage, then its fourteen meshes", () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [lunapark]);
    for (const stage of stages.slice(0, -1)) {
      stage.run(target);
      expect(meshNames(target), stage.name).toEqual(["floor", "timber"]);
    }
    stages[stages.length - 1]?.run(target);
    const names = meshNames(target);
    for (const name of MESH_NAMES) expect(names).toContain(name);
    expect(names).toHaveLength(SHELL_CALLS + MESH_NAMES.length);
  });

  it("leaves only the shell of the fun fair when its build is aborted half way", async () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [lunapark]);
    const controller = new AbortController();
    const abortAfter = 5;
    let started = 0;
    const result = await runStagedBuild(target, stages, {
      signal: controller.signal,
      yieldToMain: () => {
        started += 1;
        if (started > abortAfter) controller.abort();
        return Promise.resolve();
      },
    });
    expect(result.completed).toBe(false);
    const group = target.getObjectByName(districtGroupName("lunapark"));
    expect(group?.getObjectByName(LUNAPARK_NAMES.group)).toBeUndefined();
    expect(countStats(target).meshes).toBeLessThanOrEqual(SHELL_CALLS);
  });

  it("is built with the other districts and within its own budget there", () => {
    const built = buildDistricts(mats);
    const group = built.getObjectByName(districtGroupName("lunapark"));
    if (!group) throw new Error("no lunapark group");
    const stats = countStats(group);
    expect(stats.meshes).toBeLessThanOrEqual(lunapark.budget.drawCalls);
    expect(stats.triangles).toBeLessThanOrEqual(lunapark.budget.triangles);
  });
});

describe("the fun fair with its baked models (stage 15E)", () => {
  /** How far a hand-written footprint may be from the baked model's own bounds (metres). */
  const FOOTPRINT_TOLERANCE_M = 0.15;
  /** Vertices this low stand on the ground: the footing of a building (the bridge of the gatehouse is higher). */
  const FOOTING_Y_M = 0.05;
  const ids = DISTRICT_MODELS.lunapark;
  const full = createLunapark(mats, 1, models);
  const stats = countStats(full);

  /** The size of a model's bounds along x and z once it is turned by `yawDeg` (a quarter turn swaps them). */
  const footprintOf = (id: string, yawDeg: number) => {
    const size = models.boundsOf(id).getSize(new Vector3());
    const turned = Math.abs(Math.sin(degToRad(yawDeg))) > HALF;
    return turned ? { alongX: size.z, alongZ: size.x } : { alongX: size.x, alongZ: size.z };
  };

  it("builds the same named meshes as without them and the atlas mesh of the props", () => {
    const names: string[] = [];
    full.traverse((object) => {
      if (object instanceof Mesh) names.push(object.name);
    });
    expect(names.sort()).toEqual([...MESH_NAMES_WITH_MODELS].sort());
  });

  it("stays within the district's draw-call and triangle budget, shell included", () => {
    expect(stats.meshes + SHELL_CALLS).toBeLessThanOrEqual(lunapark.budget.drawCalls);
    expect(stats.triangles).toBeLessThanOrEqual(lunapark.budget.triangles);
  });

  it("stays within the budget on the low tier too", () => {
    const low = countStats(createLunapark(mats, LOW_TIER_SCALE, models));
    expect(low.meshes + SHELL_CALLS).toBeLessThanOrEqual(lunapark.budget.drawCalls);
    expect(low.triangles).toBeLessThanOrEqual(lunapark.budget.triangles);
  });

  it("has every model it draws", () => {
    for (const id of Object.values(ids)) expect(models.has(id), id).toBe(true);
    expect(models.has(DISTRICT_MODELS.bin)).toBe(true);
  });

  it("has stall footprints that match the baked stalls", () => {
    for (const stall of LUNAPARK_STALLS) {
      const id = stall.kind === "food" ? ids.stallFood : ids.stallDrinks;
      const { alongX, alongZ } = footprintOf(id, stall.yawDeg);
      expect(Math.abs(alongX - LUNAPARK_STALL_FOOTPRINT.alongX), stall.id).toBeLessThanOrEqual(
        FOOTPRINT_TOLERANCE_M,
      );
      expect(Math.abs(alongZ - LUNAPARK_STALL_FOOTPRINT.alongZ), stall.id).toBeLessThanOrEqual(
        FOOTPRINT_TOLERANCE_M,
      );
    }
  });

  it("has a queue footprint that matches the baked queue piece", () => {
    const { alongX, alongZ } = footprintOf(ids.queueStraight, 0);
    expect(Math.abs(alongX - LUNAPARK_QUEUE_FOOTPRINT.length)).toBeLessThanOrEqual(
      FOOTPRINT_TOLERANCE_M,
    );
    expect(Math.abs(alongZ - LUNAPARK_QUEUE_FOOTPRINT.width)).toBeLessThanOrEqual(
      FOOTPRINT_TOLERANCE_M,
    );
  });

  it("has a bin radius that matches the baked bin", () => {
    const size = models.boundsOf(DISTRICT_MODELS.bin).getSize(new Vector3());
    expect(Math.abs(size.x / 2 - LUNAPARK_BIN_SOLID_M)).toBeLessThanOrEqual(FOOTPRINT_TOLERANCE_M);
    expect(Math.abs(size.z / 2 - LUNAPARK_BIN_SOLID_M)).toBeLessThanOrEqual(FOOTPRINT_TOLERANCE_M);
  });

  it("has a booth footprint (its width and depth turned by its yaw) that matches the baked booth", () => {
    const { alongX, alongZ } = footprintOf(ids.booth, TICKET_BOOTH.yawDeg);
    expect(Math.abs(alongX - TICKET_BOOTH.footprint.alongX)).toBeLessThanOrEqual(
      FOOTPRINT_TOLERANCE_M,
    );
    expect(Math.abs(alongZ - TICKET_BOOTH.footprint.alongZ)).toBeLessThanOrEqual(
      FOOTPRINT_TOLERANCE_M,
    );
  });

  it("has gatehouse buildings that match the baked gatehouse's footings", () => {
    const position = models.geometryOf(ids.entrance).getAttribute("position");
    let inner = Infinity;
    let outer = -Infinity;
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      if (position.getY(i) > FOOTING_Y_M || x <= 0) continue;
      inner = Math.min(inner, x);
      outer = Math.max(outer, x);
    }
    const { buildingOffsetX, buildingWidthM, buildingDepthM } = LUNAPARK_ARCH_MODEL;
    expect(Math.abs(inner - (buildingOffsetX - buildingWidthM / 2))).toBeLessThanOrEqual(
      FOOTPRINT_TOLERANCE_M,
    );
    expect(Math.abs(outer - (buildingOffsetX + buildingWidthM / 2))).toBeLessThanOrEqual(
      FOOTPRINT_TOLERANCE_M,
    );
    expect(Math.abs(footprintOf(ids.entrance, 0).alongZ - buildingDepthM)).toBeLessThanOrEqual(
      FOOTPRINT_TOLERANCE_M,
    );
  });
});
