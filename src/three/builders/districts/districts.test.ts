import { Mesh, type Object3D } from "three";
import { describe, expect, it } from "vitest";

import {
  DISTRICTS,
  DISTRICT_SHELL,
  OPEN_DISTRICTS,
  gatePose,
  type DistrictId,
} from "@/config/districts";
import { NIGHT_POOL_NAMES } from "@/config/nightPools";
import { GROUND_Y } from "@/config/world";
import { PARK_NAMES, SWING_SET } from "@/config/park";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { runStagedBuild } from "@/three/world/stagedBuild";

import { buildDistricts, districtBuildStages, createDistrictsGroup } from "../buildDistricts";
import { DISTRICTS_GROUP_NAME, districtGroupName } from "../contract";
import { countStats } from "../stats";
import { createDistrictShell, fenceRuns } from "./createDistrictShell";

const mats = createFlatMaterialSet();

/** The group of a district inside a built districts group (a missing one is a failure). */
function districtGroup(root: Object3D, id: DistrictId): Object3D {
  const group = root.getObjectByName(districtGroupName(id));
  if (!group) throw new Error(`no group for ${id}`);
  return group;
}

/** The meshes the garden is merged into, in the order of its merging. */
/** The meshes the park is merged into (besides its moving parts). */
const PARK_MESHES = ["park:flat", "park:timber", "park:canopy", "park:glass"];

const GARDEN_MESHES = [
  "garden:flat",
  "garden:stone",
  "garden:timber",
  "garden:glass",
  "garden:canopy",
  "garden:leaves",
  "garden:petals",
  NIGHT_POOL_NAMES.garden,
];

describe("the district build (docs/adr/0019)", () => {
  const built = buildDistricts(mats);

  it("builds one named group per open district, inside the districts group", () => {
    expect(built.name).toBe(DISTRICTS_GROUP_NAME);
    expect(built.children.map((child) => child.name)).toEqual(
      OPEN_DISTRICTS.map((district) => districtGroupName(district.id)),
    );
  });

  it("keeps every district within its own draw call and triangle budget", () => {
    for (const district of OPEN_DISTRICTS) {
      const stats = countStats(districtGroup(built, district.id));
      expect(stats.meshes, district.id).toBeLessThanOrEqual(district.budget.drawCalls);
      expect(stats.triangles, district.id).toBeLessThanOrEqual(district.budget.triangles);
    }
  });

  it("carries the moving parts of what it holds (the swings of the park)", () => {
    expect(built.getObjectByName(PARK_NAMES.swingSeat(0))).toBeDefined();
    expect(built.getObjectByName(PARK_NAMES.seesawPlank)).toBeDefined();
  });

  it("reports each district once, after its last stage", () => {
    const done: string[] = [];
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, (district) => done.push(district.id));
    const last = new Map(
      OPEN_DISTRICTS.map((district) => [
        district.id,
        stages.findLastIndex((stage) => stage.name.startsWith(`district:${district.id}:`)),
      ]),
    );
    stages.forEach((stage, index) => {
      stage.run(target);
      const finished = OPEN_DISTRICTS.filter((district) => (last.get(district.id) ?? 0) <= index);
      expect(done, stage.name).toEqual(finished.map((district) => district.id));
    });
    expect(done).toEqual(OPEN_DISTRICTS.map((district) => district.id));
  });

  it("builds the garden and the park in several stages each, with unique names", () => {
    const stages = districtBuildStages(mats);
    const names = stages.map((stage) => stage.name);
    expect(new Set(names).size).toBe(names.length);
    const garden = stages.filter((stage) => stage.name.startsWith("district:garden:"));
    const park = stages.filter((stage) => stage.name.startsWith("district:park:"));
    // The shell, many steps, and the last stage that hands the finished content over.
    expect(garden.length).toBeGreaterThan(10);
    expect(park.length).toBeGreaterThan(8);
    expect(park[0]?.name).toBe("district:park:shell");
    expect(park[park.length - 1]?.name).toBe("district:park:content");
    for (const stage of stages) expect(stage.weight).toBeGreaterThan(0);
  });

  it("adds only the garden's shell to the scene until its last stage, then its eight meshes", () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [DISTRICTS.garden]);
    const shellMeshes = ["floor", "timber"];
    const meshNames = () => {
      const names: string[] = [];
      target.traverse((object) => {
        if (object instanceof Mesh) names.push(object.name);
      });
      return names;
    };
    for (const stage of stages.slice(0, -1)) {
      stage.run(target);
      expect(meshNames(), stage.name).toEqual(shellMeshes);
    }
    stages[stages.length - 1]?.run(target);
    expect(meshNames()).toEqual([...shellMeshes, ...GARDEN_MESHES]);
  });

  it("puts nothing of the garden's content in the scene before its last stage", () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [DISTRICTS.garden]);
    for (const stage of stages.slice(0, -1)) stage.run(target);
    const group = target.getObjectByName(districtGroupName("garden"));
    // Only the shell is there: the steps collected geometry in memory (nothing to free if aborted).
    expect(group?.getObjectByName("garden")).toBeUndefined();
    expect(group?.getObjectByName("floor")).toBeDefined();
    stages[stages.length - 1]?.run(target);
    expect(group?.getObjectByName("garden")).toBeDefined();
  });

  it("leaves only the shell in the scene when the build is aborted half way", async () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [DISTRICTS.garden]);
    const controller = new AbortController();
    const abortAfter = 6;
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
    expect(result.stagesRun).toBe(abortAfter);
    const group = target.getObjectByName(districtGroupName("garden"));
    expect(group?.getObjectByName("garden")).toBeUndefined();
    expect(countStats(target).meshes).toBeLessThanOrEqual(DISTRICTS.garden.budget.drawCalls);
  });

  it("builds the park whole in the shell, then its three merged meshes and its moving parts at the end", () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [DISTRICTS.park]);
    const meshNames = () => {
      const names: string[] = [];
      target.traverse((object) => {
        if (object instanceof Mesh) names.push(object.name);
      });
      return names;
    };
    for (const stage of stages.slice(0, -1)) {
      stage.run(target);
      expect(meshNames(), stage.name).toEqual(["floor", "timber"]);
    }
    stages[stages.length - 1]?.run(target);
    const names = meshNames();
    for (const name of PARK_MESHES) expect(names).toContain(name);
    expect(names).toContain(`${PARK_NAMES.seesawPlank}:mesh`);
    expect(names.filter((name) => name.startsWith("park:swing-seat:"))).toHaveLength(
      SWING_SET.seats.count,
    );
  });

  it("leaves only the shell of the park when its build is aborted half way", async () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [DISTRICTS.park]);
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
    const group = target.getObjectByName(districtGroupName("park"));
    expect(group?.getObjectByName(PARK_NAMES.group)).toBeUndefined();
    expect(countStats(target).meshes).toBeLessThanOrEqual(3);
  });

  it("thins the park on the low tier and keeps the equipment, the benches and the moving parts", () => {
    const low = buildDistricts(mats, { foliageScale: 0.5 });
    const full = countStats(districtGroup(built, "park"));
    const thin = countStats(districtGroup(low, "park"));
    expect(thin.triangles).toBeLessThan(full.triangles);
    expect(thin.meshes).toBe(full.meshes);
    expect(districtGroup(low, "park").getObjectByName(PARK_NAMES.seesawPlank)).toBeDefined();
  });

  it("thins the garden on the low tier and leaves the paths, the water and the benches whole", () => {
    const low = buildDistricts(mats, { foliageScale: 0.5 });
    const full = countStats(districtGroup(built, "garden"));
    const thin = countStats(districtGroup(low, "garden"));
    expect(thin.triangles).toBeLessThan(full.triangles * 0.75);
    expect(thin.meshes).toBe(full.meshes);
  });
});

describe("the district shell", () => {
  it("is a floor, the fence with its gate posts and the name boards: two meshes", () => {
    const shell = createDistrictShell(DISTRICTS.park, mats);
    const meshes = shell.children.filter((child): child is Mesh => child instanceof Mesh);
    expect(meshes.map((mesh) => mesh.name)).toEqual(["floor", "timber"]);
  });

  it("leaves every gate open", () => {
    for (const district of OPEN_DISTRICTS) {
      const runs = fenceRuns(district);
      for (const gate of district.gates) {
        const { point } = gatePose(district, gate);
        const blocked = runs.some((run) => {
          const along = run.alongX ? point.x : point.z;
          const across = run.alongX ? point.z : point.x;
          return across === run.at && along > run.from && along < run.to;
        });
        expect(blocked, `${district.id}:${gate.id}`).toBe(false);
      }
    }
  });

  it("closes the rest of the outline", () => {
    const district = DISTRICTS.park;
    const { minX, maxX, minZ, maxZ } = district.bounds;
    const perimeter = 2 * (maxX - minX + (maxZ - minZ));
    const fenced = fenceRuns(district).reduce((sum, run) => sum + (run.to - run.from), 0);
    const gaps = district.gates.reduce((sum, gate) => sum + gate.width, 0);
    expect(fenced).toBeCloseTo(perimeter - gaps, 6);
  });
});

describe("the floor's patches (stage 19B)", () => {
  const shell = createDistrictShell(DISTRICTS.lunapark, mats);
  const floor = shell.getObjectByName("floor") as Mesh;
  const { patches } = DISTRICTS.lunapark.shell.floor;

  it("are part of the paved floor's one mesh, a hair above it", () => {
    expect(floor.material).toBe(mats.paving);
    const positions = floor.geometry.getAttribute("position");
    const heights = new Set<number>();
    for (let i = 0; i < positions.count; i += 1) heights.add(Number(positions.getY(i).toFixed(3)));
    expect([...heights].sort((a, b) => a - b)).toEqual([
      GROUND_Y,
      GROUND_Y + DISTRICT_SHELL.floorLift,
      GROUND_Y + (patches?.liftM ?? 0),
      GROUND_Y + (patches?.kerbs?.heightM ?? 0),
    ]);
  });

  it("carry the paths' kerbs in the same mesh, so night lights them like the paths", () => {
    const kerbs = patches?.kerbs;
    // Two sides of every path.
    expect(kerbs?.boxes).toHaveLength(2 * (patches?.boxes.length ?? 0));
    const positions = floor.geometry.getAttribute("position");
    const normals = floor.geometry.getAttribute("normal");
    const top = GROUND_Y + (kerbs?.heightM ?? 0);
    let onTop = 0;
    for (let i = 0; i < positions.count; i += 1) {
      if (Math.abs(positions.getY(i) - top) < 1e-3 && normals.getY(i) > 0.5) onTop += 1;
    }
    // Two triangles on each kerb's top.
    expect(onTop).toBe((kerbs?.boxes.length ?? 0) * 6);
  });

  it("never face down, and lie inside the district", () => {
    const normals = floor.geometry.getAttribute("normal");
    for (let i = 0; i < normals.count; i += 1) expect(normals.getY(i)).toBeGreaterThanOrEqual(0);
    for (const box of patches?.boxes ?? []) {
      expect(box.minX).toBeGreaterThanOrEqual(DISTRICTS.lunapark.bounds.minX);
      expect(box.maxZ).toBeLessThanOrEqual(DISTRICTS.lunapark.bounds.maxZ);
    }
  });
});
