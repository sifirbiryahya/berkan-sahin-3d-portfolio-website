import { Mesh } from "three";
import { describe, expect, it } from "vitest";

import { DISTRICTS, OPEN_DISTRICTS, gatePose } from "@/config/districts";
import { PLAYGROUND_NAMES } from "@/config/playground";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { buildDistricts, districtBuildStages, createDistrictsGroup } from "../buildDistricts";
import { DISTRICTS_GROUP_NAME, districtGroupName } from "../contract";
import { countStats } from "../stats";
import { createDistrictShell, fenceRuns } from "./createDistrictShell";

const mats = createFlatMaterialSet();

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
      const group = built.getObjectByName(districtGroupName(district.id));
      if (!group) throw new Error(`no group for ${district.id}`);
      const stats = countStats(group);
      expect(stats.meshes, district.id).toBeLessThanOrEqual(district.budget.drawCalls);
      expect(stats.triangles, district.id).toBeLessThanOrEqual(district.budget.triangles);
    }
  });

  it("carries the moving parts of what it holds (the swings of the park)", () => {
    expect(built.getObjectByName(PLAYGROUND_NAMES.swingSeat(0))).toBeDefined();
  });

  it("reports each district once it is complete", () => {
    const done: string[] = [];
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, (district) => done.push(district.id));
    stages.forEach((stage, index) => {
      stage.run(target);
      // A district is reported only after its last stage.
      if (index % 2 === 0) expect(done).toHaveLength(index / 2);
    });
    expect(done).toEqual(OPEN_DISTRICTS.map((district) => district.id));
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
