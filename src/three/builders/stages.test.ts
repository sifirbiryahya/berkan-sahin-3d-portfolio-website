import { describe, expect, it } from "vitest";

import { BUILD_STAGE_WEIGHTS } from "@/config/scene";
import { WORLD_HOUSE_LIST } from "@/config/world";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { runStagedBuild, totalWeight } from "@/three/world/stagedBuild";

import { buildWorld, createWorldGroup, worldBuildStages } from "./buildWorld";
import { countStats } from "./stats";

/** Totals of the world as the single-function build produced it before it was split into stages. */
const EXPECTED = { meshes: 56, triangles: 22_256, materials: 11 };
const EXPECTED_CHILD_ORDER = [
  "ground",
  "house:about",
  "house:cv",
  "house:posts",
  "house:contact",
  "fountain",
  "trees:round",
  "trees:cypress",
  "planters",
  "lanterns",
  "fences",
  "pier",
  "lighthouse",
  "sailboat:0",
  "sailboat:1",
  "castle-island",
  "mountains",
];

const mats = createFlatMaterialSet();

describe("worldBuildStages", () => {
  it("builds nothing until a stage runs", () => {
    const world = createWorldGroup();
    worldBuildStages(mats);
    expect(world.children).toHaveLength(0);
  });

  it("has one named stage per seam with a positive weight (a stage per house)", () => {
    const stages = worldBuildStages(mats);
    const names = stages.map((stage) => stage.name);
    expect(new Set(names).size).toBe(names.length);
    for (const house of WORLD_HOUSE_LIST) expect(names).toContain(`house:${house.id}`);
    for (const stage of stages) expect(stage.weight).toBeGreaterThan(0);
    const houseStages = stages.filter((stage) => stage.name.startsWith("house:"));
    const otherStages = stages.filter((stage) => !stage.name.startsWith("house:"));
    expect(totalWeight(stages)).toBe(
      totalWeight(otherStages) + houseStages.length * BUILD_STAGE_WEIGHTS.house,
    );
  });

  it("produces the same mesh, triangle and material counts as the single-function build", () => {
    expect(countStats(buildWorld(mats))).toEqual(EXPECTED);
  });

  it("gives the same result when the stages run through the scheduler", async () => {
    const world = createWorldGroup();
    const stages = worldBuildStages(mats);
    const progress: number[] = [];
    const result = await runStagedBuild(world, stages, {
      yieldToMain: () => Promise.resolve(),
      onProgress: (fraction) => progress.push(fraction),
    });
    expect(result.completed).toBe(true);
    expect(result.stagesRun).toBe(stages.length);
    expect(countStats(world)).toEqual(EXPECTED);
    expect(world.children.map((child) => child.name)).toEqual(EXPECTED_CHILD_ORDER);
    expect(world.name).toBe("world");
    expect(progress.at(-1)).toBe(1);
  });
});
