import { describe, expect, it } from "vitest";

import { BUILD_STAGE_WEIGHTS } from "@/config/scene";
import { MOUNTAINS } from "@/config/scenery";
import { WORLD_HOUSE_LIST } from "@/config/world";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { runStagedBuild, totalWeight } from "@/three/world/stagedBuild";

import { buildWorld, createWorldGroup, worldBuildStages } from "./buildWorld";
import { countStats } from "./stats";

const EXPECTED_CHILD_ORDER = [
  "ground",
  "house:about",
  "house:cv",
  "house:posts",
  "house:contact",
  "fountain",
  "trees:round",
  "trees:cypress",
  "trees:pine",
  "bushes",
  "flower-bushes",
  "rose-bushes",
  "planters",
  "lanterns",
  "fences",
  "clutter",
  "playground",
  "garden",
  "treehouse",
  "pier",
  "lighthouse",
  "sailboat:0",
  "sailboat:1",
  "sailboat:2",
  "castle-island",
  "tufts",
  "wildflowers",
  "forest:round",
  "forest:pine",
  "mountains",
];

/** More stages than this per house or layer means the weights below were forgotten. */
const MIN_STAGES = 30;
/** Foliage scale of the low tier (see QUALITY.low). */
const LOW_FOLIAGE = 0.5;

const mats = createFlatMaterialSet();

describe("worldBuildStages", () => {
  it("builds nothing until a stage runs", () => {
    const world = createWorldGroup();
    worldBuildStages(mats);
    expect(world.children).toHaveLength(0);
  });

  it("has unique named stages with positive weights, several per house and per mountain layer", () => {
    const stages = worldBuildStages(mats);
    const names = stages.map((stage) => stage.name);
    expect(new Set(names).size).toBe(names.length);
    expect(stages.length).toBeGreaterThanOrEqual(MIN_STAGES);
    for (const stage of stages) expect(stage.weight).toBeGreaterThan(0);
    for (const house of WORLD_HOUSE_LIST) {
      const own = names.filter((name) => name.startsWith(`house:${house.id}`));
      // The first steps build parts, the last one adds the finished house to the world.
      expect(own.length).toBeGreaterThan(2);
      expect(own.at(-1)).toBe(`house:${house.id}`);
    }
    expect(names.filter((name) => name.startsWith("mountains:"))).toHaveLength(
      MOUNTAINS.ridges.length,
    );
    expect(totalWeight(stages)).toBeGreaterThan(0);
  });

  it("uses every weight of the config (a stage kind nobody builds would be dead data)", () => {
    const used = new Set(worldBuildStages(mats).map((stage) => stage.weight));
    for (const weight of Object.values(BUILD_STAGE_WEIGHTS)) expect(used.has(weight)).toBe(true);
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
    expect(countStats(world)).toEqual(countStats(buildWorld(mats)));
    expect(world.children.map((child) => child.name)).toEqual(EXPECTED_CHILD_ORDER);
    expect(world.name).toBe("world");
    expect(progress.at(-1)).toBe(1);
  });

  it("builds fewer plants but the same meshes for a lower foliage scale", () => {
    const full = countStats(buildWorld(mats));
    const low = countStats(buildWorld(mats, { foliageScale: LOW_FOLIAGE }));
    expect(low.meshes).toBe(full.meshes);
    expect(low.triangles).toBeLessThan(full.triangles);
  });
});
