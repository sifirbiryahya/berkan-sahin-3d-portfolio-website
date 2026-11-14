import { Mesh } from "three";
import { describe, expect, it } from "vitest";

import { DISTRICTS, boxContains, gatePose, mainGate, type GroundBox } from "@/config/districts";
import {
  GYM_BOUNDS,
  GYM_EDGE_MARGIN_M,
  GYM_NAMES,
  GYM_PALMS,
  GYM_PATHS,
  GYM_PIER_CORRIDOR,
  GYM_PLATFORM,
  GYM_STATIONS,
  PALM,
  gymObstacles,
  type GymObstacle,
} from "@/config/gym";
import { SEATING } from "@/config/squareLife";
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
import { countStats, geometryTriangles } from "../stats";
import { createGym } from "./createGym";
import { palmParts } from "./palm";

const grid = getWorldGrid();
const mats = createFlatMaterialSet();
const gym = DISTRICTS.gym;

const HALF = 1 / 2;
/** The shell (floor, gate posts and name board) is built apart: a floor, timber and planks. */
const SHELL_CALLS = 3;
/** The quality tiers' foliage scales (config/quality.ts: low 0.5, medium and high 1). */
const LOW_TIER_SCALE = 0.5;

/** Where an obstacle lies, as a box. */
function boxOf(obstacle: GymObstacle): GroundBox {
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

function overlaps(a: GroundBox, b: GroundBox, shrink = 0): boolean {
  return (
    a.minX + shrink < b.maxX - shrink &&
    b.minX + shrink < a.maxX - shrink &&
    a.minZ + shrink < b.maxZ - shrink &&
    b.minZ + shrink < a.maxZ - shrink
  );
}

const isRail = (obstacle: GymObstacle) => obstacle.id.startsWith("gym:rail:");
const SHAPES = gymObstacles().map((obstacle) => ({ obstacle, box: boxOf(obstacle) }));
const PLATFORM_ITEMS = /^gym:(pullup|bench-press|sit-up|parallel|rings|squat|dumbbell)/;

describe("the gym on the district registry (docs/adr/0019, 12D)", () => {
  it("is open, on land, without a fence, with its gate on the promenade side", () => {
    expect(gym.open).toBe(true);
    expect(gym.overWater).toBe(false);
    expect(gym.shell.fence).toBe(false);
    expect(mainGate(gym).yawDeg).toBe(0);
  });

  it("puts the arrival south of the platform, in the middle of its south opening", () => {
    const { south } = GYM_PLATFORM.openings;
    expect(gym.arrival.z).toBeGreaterThan(GYM_PLATFORM.box.maxZ);
    expect(gym.arrival.x).toBeGreaterThan(south.from);
    expect(gym.arrival.x).toBeLessThan(south.to);
  });
});

describe("the gym's layout", () => {
  it("keeps the platform and everything on the sand inside the district, with room to spare", () => {
    const inner: GroundBox = {
      minX: GYM_BOUNDS.minX + GYM_EDGE_MARGIN_M * HALF,
      maxX: GYM_BOUNDS.maxX - GYM_EDGE_MARGIN_M * HALF,
      minZ: GYM_BOUNDS.minZ,
      maxZ: GYM_BOUNDS.maxZ - GYM_EDGE_MARGIN_M * HALF,
    };
    for (const { obstacle, box } of SHAPES) {
      expect(box.minX, obstacle.id).toBeGreaterThanOrEqual(inner.minX);
      expect(box.maxX, obstacle.id).toBeLessThanOrEqual(inner.maxX);
      expect(box.minZ, obstacle.id).toBeGreaterThanOrEqual(inner.minZ);
      expect(box.maxZ, obstacle.id).toBeLessThanOrEqual(inner.maxZ);
    }
    expect(boxContains(GYM_BOUNDS, { x: GYM_PLATFORM.box.minX, z: GYM_PLATFORM.box.minZ })).toBe(
      true,
    );
    expect(boxContains(GYM_BOUNDS, { x: GYM_PLATFORM.box.maxX, z: GYM_PLATFORM.box.maxZ })).toBe(
      true,
    );
  });

  it("lets no piece of equipment, bench, tower, shower or palm lie on another", () => {
    const clashes: string[] = [];
    SHAPES.forEach((a, index) => {
      for (const b of SHAPES.slice(index + 1)) {
        // The rail's runs meet at the corners of the platform.
        if (isRail(a.obstacle) && isRail(b.obstacle)) continue;
        if (overlaps(a.box, b.box, 0.02)) clashes.push(`${a.obstacle.id} / ${b.obstacle.id}`);
      }
    });
    expect(clashes).toEqual([]);
  });

  it("stands the equipment on the platform and the dressing on the sand", () => {
    const platform = GYM_PLATFORM.box;
    for (const { obstacle, box } of SHAPES) {
      if (isRail(obstacle)) continue;
      if (PLATFORM_ITEMS.test(obstacle.id)) {
        expect(box.minX, obstacle.id).toBeGreaterThanOrEqual(platform.minX);
        expect(box.maxX, obstacle.id).toBeLessThanOrEqual(platform.maxX);
        expect(box.minZ, obstacle.id).toBeGreaterThanOrEqual(platform.minZ);
        expect(box.maxZ, obstacle.id).toBeLessThanOrEqual(platform.maxZ);
      } else {
        expect(overlaps(box, platform), obstacle.id).toBe(false);
      }
    }
  });

  it("keeps the corridor to the pier gate free of every solid", () => {
    for (const { obstacle, box } of SHAPES) {
      expect(overlaps(box, GYM_PIER_CORRIDOR), obstacle.id).toBe(false);
    }
  });

  it("leaves the platform's openings and the paths open", () => {
    const { openings, box } = GYM_PLATFORM;
    const middle = (from: number, to: number) => (from + to) * HALF;
    expect(
      isWalkable(grid, { x: middle(openings.north.from, openings.north.to), z: box.minZ }),
    ).toBe(true);
    expect(
      isWalkable(grid, { x: middle(openings.south.from, openings.south.to), z: box.maxZ }),
    ).toBe(true);
    expect(isWalkable(grid, { x: box.maxX, z: middle(openings.east.from, openings.east.to) })).toBe(
      true,
    );
    for (const strip of GYM_PATHS.strips) {
      expect(
        isWalkable(grid, {
          x: (strip.minX + strip.maxX) * HALF,
          z: (strip.minZ + strip.maxZ) * HALF,
        }),
        strip.id,
      ).toBe(true);
    }
  });
});

describe("the gym on the navigation grid", () => {
  const life = createSquareLife();
  const gate = mainGate(gym).approach;
  const pier = DISTRICTS.pier;
  const pierGate = pier.gates[0];
  if (!pierGate) throw new Error("the pier has no gate");

  it("joins the gate and the arrival point to the spawn point and to each other", () => {
    for (const [name, point] of [
      ["gate", gate],
      ["arrival", gym.arrival],
    ] as const) {
      expect(isWalkable(grid, point), name).toBe(true);
      expect(planRoute(grid, SPAWN_POINT, point)?.exact, name).toBe(true);
      expect(planRoute(grid, gym.arrival, point)?.exact, name).toBe(true);
    }
  });

  it("reaches the pier gate point from the arrival (the pier opens in stage 12E)", () => {
    const { point } = gatePose(pier, pierGate);
    expect(isWalkable(grid, point)).toBe(true);
    expect(planRoute(grid, gym.arrival, point)?.exact).toBe(true);
    expect(planRoute(grid, gate, point)?.exact).toBe(true);
  });

  it("does not block the approach of any station, which is reached exactly from the arrival and the gate", () => {
    expect(life.stations).toHaveLength(GYM_STATIONS.length);
    for (const station of life.stations) {
      expect(isWalkable(grid, station.approach), station.id).toBe(true);
      for (const from of [gym.arrival, gate, SPAWN_POINT]) {
        const route = planRoute(grid, from, station.approach);
        expect(route?.exact, station.id).toBe(true);
      }
    }
  });

  it("brings the character within arrival distance of the approach of the gym's benches", () => {
    const seats = life.seats.filter((seat) => seat.id.startsWith("gym-bench:"));
    expect(seats.length).toBeGreaterThanOrEqual(2);
    for (const seat of seats) {
      const route = planRoute(grid, gym.arrival, seat.approach);
      const stop = route?.target ?? { x: Infinity, z: Infinity };
      expect(
        Math.hypot(stop.x - seat.approach.x, stop.z - seat.approach.z),
        seat.id,
      ).toBeLessThanOrEqual(SEATING.arriveM);
    }
  });
});

describe("the palm", () => {
  it("is a few hundred triangles, the same every time for a seed, different between seeds", () => {
    const a = palmParts(1);
    const again = palmParts(1);
    const other = palmParts(2);
    const triangles = geometryTriangles(a.trunk) + geometryTriangles(a.crown);
    expect(triangles).toBeGreaterThanOrEqual(300);
    expect(triangles).toBeLessThanOrEqual(500);
    expect(Array.from(a.crown.getAttribute("position").array)).toEqual(
      Array.from(again.crown.getAttribute("position").array),
    );
    expect(Array.from(a.crown.getAttribute("position").array)).not.toEqual(
      Array.from(other.crown.getAttribute("position").array),
    );
  });

  it("stands on the ground and reaches the configured height, the fronds round its top", () => {
    const { trunk, crown } = palmParts(3);
    trunk.computeBoundingBox();
    crown.computeBoundingBox();
    expect(trunk.boundingBox?.min.y).toBeCloseTo(0, 6);
    expect(trunk.boundingBox?.max.y).toBeCloseTo(PALM.trunk.height, 6);
    expect(crown.boundingBox?.max.y).toBeGreaterThan(PALM.trunk.height);
    // The fronds droop: their tips come down below the top of the trunk.
    expect(crown.boundingBox?.min.y).toBeLessThan(PALM.trunk.height);
  });

  it("has a palm on every spot of the layout, unique", () => {
    expect(new Set(GYM_PALMS.map((palm) => palm.id)).size).toBe(GYM_PALMS.length);
    expect(new Set(GYM_PALMS.map((palm) => palm.seed)).size).toBe(GYM_PALMS.length);
    expect(GYM_PALMS.length).toBeGreaterThanOrEqual(8);
    expect(GYM_PALMS.length).toBeLessThanOrEqual(10);
  });
});

describe("the gym's build cost", () => {
  const full = countStats(createGym(mats));
  const medium = countStats(createGym(mats, 1));
  const low = countStats(createGym(mats, LOW_TIER_SCALE));

  it("stays within the district's budget, shell included, on every tier", () => {
    for (const [tier, stats] of [
      ["full", full],
      ["medium", medium],
      ["low", low],
    ] as const) {
      expect(stats.meshes + SHELL_CALLS, tier).toBeLessThanOrEqual(gym.budget.drawCalls);
      expect(stats.triangles, tier).toBeLessThanOrEqual(gym.budget.triangles);
    }
  });

  it("is three merged meshes and the barbell", () => {
    expect(full.meshes).toBe(3 + 1);
  });

  it("thins its palms and dressing on the low tier and keeps every call", () => {
    expect(low.triangles).toBeLessThan(full.triangles);
    expect(low.meshes).toBe(full.meshes);
  });

  it("carries the barbell on a named pivot", () => {
    const group = createGym(mats);
    expect(group.name).toBe(GYM_NAMES.group);
    const pivot = group.getObjectByName(GYM_NAMES.barbell);
    expect(pivot).toBeDefined();
    const mesh = pivot?.children[0];
    expect(mesh).toBeInstanceOf(Mesh);
    expect((mesh as Mesh).castShadow).toBe(false);
  });

  it("keeps the stations whole on the low tier", () => {
    // The pull-up posts, benches and rack are the same triangles on every tier: only palms and dressing thin out.
    const thinner = full.triangles - low.triangles;
    expect(thinner).toBeGreaterThan(0);
    expect(low.triangles).toBeGreaterThan(thinner);
  });
});

describe("the gym's staged build (docs/adr/0019)", () => {
  const meshNames = (root: ReturnType<typeof createDistrictsGroup>): string[] => {
    const names: string[] = [];
    root.traverse((object) => {
      if (object instanceof Mesh) names.push(object.name);
    });
    return names;
  };

  it("is built in several stages, between its shell and its last stage", () => {
    const stages = districtBuildStages(mats, undefined, [gym]);
    expect(stages.length).toBeGreaterThan(8);
    expect(stages[0]?.name).toBe("district:gym:shell");
    expect(stages[stages.length - 1]?.name).toBe("district:gym:content");
  });

  it("adds only the shell to the scene until its last stage, then its meshes and the barbell", () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [gym]);
    for (const stage of stages.slice(0, -1)) {
      stage.run(target);
      expect(meshNames(target), stage.name).toEqual(["floor", "timber", "planks"]);
    }
    stages[stages.length - 1]?.run(target);
    const names = meshNames(target);
    for (const name of ["gym:flat", "gym:timber", "gym:foliage", `${GYM_NAMES.barbell}:mesh`]) {
      expect(names).toContain(name);
    }
  });

  it("leaves only the shell of the gym when its build is aborted half way", async () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [gym]);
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
    const group = target.getObjectByName(districtGroupName("gym"));
    expect(group?.getObjectByName(GYM_NAMES.group)).toBeUndefined();
    expect(countStats(target).meshes).toBeLessThanOrEqual(SHELL_CALLS);
  });

  it("is built with the other districts and within its own budget there", () => {
    const built = buildDistricts(mats);
    const group = built.getObjectByName(districtGroupName("gym"));
    if (!group) throw new Error("no gym group");
    const stats = countStats(group);
    expect(stats.meshes).toBeLessThanOrEqual(gym.budget.drawCalls);
    expect(stats.triangles).toBeLessThanOrEqual(gym.budget.triangles);
  });
});
