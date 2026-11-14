import { Mesh, type Object3D } from "three";
import { describe, expect, it } from "vitest";

import { DISTRICTS, OPEN_DISTRICTS, gatePose, type DistrictId } from "@/config/districts";
import { PLAYGROUND_NAMES } from "@/config/playground";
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
const GARDEN_MESHES = [
  "garden:flat",
  "garden:stone",
  "garden:timber",
  "garden:canopy",
  "garden:leaves",
  "garden:petals",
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
    expect(built.getObjectByName(PLAYGROUND_NAMES.swingSeat(0))).toBeDefined();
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

  it("builds the garden in several stages and the park in one, with unique names", () => {
    const stages = districtBuildStages(mats);
    const names = stages.map((stage) => stage.name);
    expect(new Set(names).size).toBe(names.length);
    const garden = stages.filter((stage) => stage.name.startsWith("district:garden:"));
    const park = stages.filter((stage) => stage.name.startsWith("district:park:"));
    // The shell, many steps, and the last stage that hands the finished content over.
    expect(garden.length).toBeGreaterThan(10);
    expect(park.map((stage) => stage.name)).toEqual([
      "district:park:shell",
      "district:park:content",
    ]);
    for (const stage of stages) expect(stage.weight).toBeGreaterThan(0);
  });

  it("adds only the garden's shell to the scene until its last stage, then its six meshes", () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [DISTRICTS.garden]);
    const shellMeshes = ["floor", "timber", "planks"];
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

  it("thins the garden on the low tier and leaves the paths, the water and the benches whole", () => {
    const low = buildDistricts(mats, { foliageScale: 0.5 });
    const full = countStats(districtGroup(built, "garden"));
    const thin = countStats(districtGroup(low, "garden"));
    expect(thin.triangles).toBeLessThan(full.triangles * 0.75);
    expect(thin.meshes).toBe(full.meshes);
    // The park does not change with the tier.
    const lowPark = countStats(districtGroup(low, "park"));
    const fullPark = countStats(districtGroup(built, "park"));
    expect(lowPark).toEqual(fullPark);
  });
});

describe("the district shell", () => {
  it("is a floor, the fence with its gate posts and the name boards: three meshes", () => {
    const shell = createDistrictShell(DISTRICTS.park, mats);
    const meshes = shell.children.filter((child): child is Mesh => child instanceof Mesh);
    expect(meshes.map((mesh) => mesh.name)).toEqual(["floor", "timber", "planks"]);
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
