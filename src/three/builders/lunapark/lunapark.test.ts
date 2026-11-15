import { Box3, InstancedMesh, Mesh, MeshBasicMaterial } from "three";
import { describe, expect, it } from "vitest";

import { DISTRICTS, boxContains, mainGate, type GroundBox } from "@/config/districts";
import {
  CAROUSEL,
  LUNAPARK_BENCHES,
  LUNAPARK_BOUNDS,
  LUNAPARK_NAMES,
  LUNAPARK_USABLES,
  RIDES,
  RIDE_IDS,
  WHEEL,
  lunaparkObstacles,
  type LunaparkObstacle,
} from "@/config/lunapark";
import { SPAWN_POINT } from "@/config/world";
import { degToRad } from "@/lib/geometry";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { isWalkable } from "@/three/navigation/grid";
import { planRoute } from "@/three/navigation/planner";
import { getWorldGrid } from "@/three/navigation/worldGrid";
import { runStagedBuild } from "@/three/world/stagedBuild";

import { createSquareLife } from "../../life/squareLife";
import { districtBuildStages, createDistrictsGroup, buildDistricts } from "../buildDistricts";
import { districtGroupName } from "../contract";
import { countStats } from "../stats";
import { createLunapark } from "./createLunapark";

const grid = getWorldGrid();
const mats = createFlatMaterialSet();
const lunapark = DISTRICTS.lunapark;

const HALF = 1 / 2;
/** The shell (floor, fence timber and planks) is built apart: three calls. */
const SHELL_CALLS = 3;
/** The quality tiers' foliage scales (config/quality.ts: low 0.5, medium and high 1). */
const LOW_TIER_SCALE = 0.5;
/** The plan's own target under the district's limit (docs/plans/stage-12f-lunapark.md, B2). */
/** How far a slanted beam may reach under the ground at its foot (metres). */
const LEG_SINK_M = 0.15;
const TRIANGLE_TARGET = 25_000;
/** The fun fair's meshes, in the order they are added. */
const MESH_NAMES = [
  LUNAPARK_NAMES.flat,
  LUNAPARK_NAMES.timber,
  LUNAPARK_NAMES.bulbs,
  LUNAPARK_NAMES.wheel,
  LUNAPARK_NAMES.wheelBulbs,
  LUNAPARK_NAMES.cabins,
  LUNAPARK_NAMES.carousel,
  LUNAPARK_NAMES.carouselBulbs,
  LUNAPARK_NAMES.horses,
  LUNAPARK_NAMES.ship,
];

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

  it("is ten meshes on every tier (the thinning leaves out parts, not calls)", () => {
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

  it("are named and counted: ten, each once", () => {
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

  it("adds only the shell to the scene until its last stage, then its ten meshes", () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [lunapark]);
    for (const stage of stages.slice(0, -1)) {
      stage.run(target);
      expect(meshNames(target), stage.name).toEqual(["floor", "timber", "planks"]);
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
