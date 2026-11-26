import { Group, Mesh } from "three";
import { describe, expect, it } from "vitest";

import { DISTRICTS, boxContains, gatePose, mainGate, type GroundBox } from "@/config/districts";
import { DISTRICT_SHELL } from "@/config/districts/shell";
import {
  GYM_BOUNDS,
  GYM_EDGE_MARGIN_M,
  GYM_GATE_SIGN,
  GYM_LOW_TRIANGLES,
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
import { DISTRICT_MODELS, DISTRICT_MODEL_IDS, MODEL_BODY_PART } from "@/config/models";
import { SEATING } from "@/config/squareLife";
import { SPAWN_POINT } from "@/config/world";
import { degToRad } from "@/lib/geometry";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { isWalkable } from "@/three/navigation/grid";
import { planRoute } from "@/three/navigation/planner";
import { getWorldGrid } from "@/three/navigation/worldGrid";
import { loadModelSetFromDisk } from "@/three/models/testing";
import { TRUNK_PART } from "@/three/models/modelParts";
import { runStagedBuild } from "@/three/world/stagedBuild";

import { createSquareLife } from "../../life/squareLife";
import { districtBuildStages, createDistrictsGroup, buildDistricts } from "../buildDistricts";
import { districtGroupName } from "../contract";
import { countStats, geometryTriangles } from "../stats";
import { createGym } from "./createGym";
import { palmParts } from "./palm";

const grid = getWorldGrid();
const mats = createFlatMaterialSet();
// The real baked models (public/models), as the browser loads them.
const models = await loadModelSetFromDisk(DISTRICT_MODEL_IDS);
const gym = DISTRICTS.gym;

const HALF = 1 / 2;
/** The shell (floor, gate posts and name board) is built apart: a floor and a timber mesh. */
const SHELL_CALLS = 2;
/**
 * The merged meshes of the gym: flat, timber, metal (chrome and steel), the mirror, foliage and
 * glass (the sign's bulbs and the lifeguard tower's windows).
 */
const MERGED_MESHES = 6;
/** The barbell is two more: its rubber plates and its chrome bar. */
const BARBELL_MESHES = 2;
/** The night light pools (stage 15F): one instanced mesh, hidden by day. */
const POOL_MESHES = 1;
/** The gym added at most this many meshes of its own materials to the scene (metal, mirror, the barbell's bar). */
const ADDED_MESHES = 3;
/** The gym's materials: flat, timber, metal, mirror, foliage, glass and the night pool. */
const MATERIALS = 7;
/** The quality tiers' foliage scales (config/quality.ts: low 0.5, medium and high 1). */
const LOW_TIER_SCALE = 0.5;
/** The low tier draws well under this share of the full tier's triangles. */
const LOW_SHARE_MAX = 0.6;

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
const PLATFORM_ITEMS =
  /^gym:(pullup|bench-press|sit-up|parallel|rings|squat|dumbbell|power-rack|cable|plate-tree|kettlebells|bag|plyo|rope|tyre|medicine|chalk|mirror)/;
/** The decor equipment of stage 15E' (each one has an obstacle). */
const GEAR_OBSTACLES = [
  "gym:power-rack",
  "gym:cable",
  "gym:plate-tree",
  "gym:kettlebells",
  "gym:bag-post",
  "gym:bag",
  "gym:plyo",
  "gym:rope-post",
  "gym:tyre",
  "gym:medicine-balls",
  "gym:chalk",
  "gym:mirror",
];
/** Rubber floor and base plates lie lower than this: a drawn solid rises above it. */
const SOLID_MIN_HEIGHT_M = 0.12;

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

describe("the gym's obstacles and what is drawn (stage 15E')", () => {
  const group = createGym(mats);
  const world = group.children.filter((child): child is Mesh => child instanceof Mesh);

  /** The highest vertex of the gym's merged meshes inside a footprint (the barbell moves, it is left out). */
  function topInside(box: GroundBox): number {
    let top = 0;
    for (const mesh of world) {
      const position = mesh.geometry.getAttribute("position");
      for (let i = 0; i < position.count; i += 1) {
        const x = position.getX(i);
        const z = position.getZ(i);
        if (x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ) {
          top = Math.max(top, position.getY(i));
        }
      }
    }
    return top;
  }

  it("has something drawn standing in every obstacle", () => {
    const empty = SHAPES.filter(({ box }) => topInside(box) < SOLID_MIN_HEIGHT_M).map(
      ({ obstacle }) => obstacle.id,
    );
    expect(empty).toEqual([]);
  });

  it("has an obstacle for every piece of the new equipment", () => {
    const ids = SHAPES.map(({ obstacle }) => obstacle.id);
    for (const id of GEAR_OBSTACLES) expect(ids, id).toContain(id);
  });

  it("keeps the lanes through the platform walkable: from the arrival to the east opening and to the gate", () => {
    const { box, openings } = GYM_PLATFORM;
    const east = { x: box.maxX, z: (openings.east.from + openings.east.to) * HALF };
    const north = { x: (openings.north.from + openings.north.to) * HALF, z: box.minZ + 1 };
    for (const [name, target] of [
      ["east opening", east],
      ["north opening", north],
    ] as const) {
      expect(isWalkable(grid, target), name).toBe(true);
      expect(planRoute(grid, gym.arrival, target)?.exact, name).toBe(true);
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

  it("is six merged meshes (flat, timber, metal, mirror, foliage, glass) and the barbell's two", () => {
    expect(full.meshes).toBe(MERGED_MESHES + BARBELL_MESHES + POOL_MESHES);
    expect(full.materials).toBe(MATERIALS);
  });

  it("adds only the metal, the mirror and the barbell's bar to the gym's draw calls (stage 15E')", () => {
    // Before the iron gym the gym was five meshes: flat, timber, foliage, glass and the barbell.
    const BEFORE = 5;
    expect(full.meshes - BEFORE - POOL_MESHES).toBeLessThanOrEqual(ADDED_MESHES);
  });

  it.each([
    ["medium and high", 1],
    ["low", LOW_TIER_SCALE],
  ])(
    "stays within the budget on the %s tier: draw calls, triangles and materials",
    (_name, scale) => {
      const built = countStats(createGym(mats, scale));
      expect(built.meshes + SHELL_CALLS).toBeLessThanOrEqual(gym.budget.drawCalls);
      expect(built.materials).toBeLessThanOrEqual(MATERIALS);
      const cap = scale >= 1 ? gym.budget.triangles : GYM_LOW_TRIANGLES;
      expect(built.triangles).toBeLessThanOrEqual(cap);
    },
  );

  it("thins its palms and dressing on the low tier and keeps every call", () => {
    expect(low.triangles).toBeLessThan(full.triangles);
    expect(low.meshes).toBe(full.meshes);
  });

  it("carries the barbell on a named pivot of its own, apart from the merged meshes", () => {
    for (const scale of [1, LOW_TIER_SCALE]) {
      const group = createGym(mats, scale);
      expect(group.name).toBe(GYM_NAMES.group);
      const pivot = group.getObjectByName(GYM_NAMES.barbell);
      expect(pivot).toBeInstanceOf(Group);
      expect(pivot?.parent).toBe(group);
      expect(pivot?.children).toHaveLength(BARBELL_MESHES);
      for (const mesh of pivot?.children ?? []) {
        expect(mesh).toBeInstanceOf(Mesh);
        expect((mesh as Mesh).castShadow).toBe(false);
      }
      // The merged meshes are the group's other children: none of them is the barbell.
      const merged = group.children.filter((child) => child instanceof Mesh);
      expect(merged).toHaveLength(MERGED_MESHES + POOL_MESHES);
    }
  });

  it("draws the barbell's bar in metal and its plates in the flat material", () => {
    const pivot = createGym(mats).getObjectByName(GYM_NAMES.barbell);
    const materials = (pivot?.children ?? []).map((mesh) => (mesh as Mesh).material);
    expect(materials).toEqual([mats.flat, mats.metal]);
  });

  it("thins its detail on the low tier but builds every piece of equipment", () => {
    // The same equipment on both: only the sides and the tiny parts thin out.
    const names = (scale: number) => {
      const found: string[] = [];
      createGym(mats, scale).traverse((object) => {
        if (object instanceof Mesh) found.push(object.name);
      });
      return found.sort();
    };
    expect(names(LOW_TIER_SCALE)).toEqual(names(1));
    expect(low.triangles).toBeLessThan(full.triangles * LOW_SHARE_MAX);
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
      expect(meshNames(target), stage.name).toEqual(["floor", "timber"]);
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

describe("the gym's gate sign (stage 15E)", () => {
  const gate = mainGate(gym);
  const { gatePost } = DISTRICT_SHELL;
  /** The sign's bulbs must hang at least this high above the DOM name label that floats over the gate (metres). */
  const MIN_LABEL_CLEARANCE_M = 1;

  it("hangs its board above the district's name label, so the label never covers the bulbs", () => {
    expect(GYM_GATE_SIGN.board.bottomY).toBeGreaterThanOrEqual(
      DISTRICT_SHELL.labelHeightM + MIN_LABEL_CLEARANCE_M,
    );
    expect(GYM_GATE_SIGN.poleHeightM).toBeGreaterThan(
      GYM_GATE_SIGN.board.bottomY + GYM_GATE_SIGN.board.height,
    );
  });

  it("stands on the shell's gate posts, on the gate's fence line, outside the gate's gap", () => {
    const gap = gym.gates[0]?.width ?? 0;
    expect(GYM_GATE_SIGN.x).toBe(gate.point.x);
    expect(GYM_GATE_SIGN.z).toBe(gate.point.z);
    expect(GYM_GATE_SIGN.poleOffsetX).toBeCloseTo((gap + gatePost.size) / 2);
    expect(GYM_GATE_SIGN.poleOffsetX - GYM_GATE_SIGN.poleSizeM / 2).toBeGreaterThan(gap / 2);
  });

  it("keeps the gate corridor walkable under the sign", () => {
    expect(isWalkable(grid, gate.approach)).toBe(true);
    expect(planRoute(grid, SPAWN_POINT, gate.approach)?.exact).toBe(true);
  });
});

describe("the gym with its baked models (stage 15E)", () => {
  const full = createGym(mats, 1, models);
  const stats = countStats(full);
  const meshNames = (group: ReturnType<typeof createGym>): string[] => {
    const names: string[] = [];
    group.traverse((object) => {
      if (object instanceof Mesh) names.push(object.name);
    });
    return names.sort();
  };

  it("has the same named meshes as without them", () => {
    expect(meshNames(full)).toEqual(meshNames(createGym(mats)));
    for (const name of ["gym:flat", "gym:timber", "gym:foliage", "gym:glass"]) {
      expect(meshNames(full), name).toContain(name);
    }
  });

  it("stays within the district's draw-call and triangle budget on every tier, shell included", () => {
    for (const scale of [1, LOW_TIER_SCALE]) {
      const built = countStats(createGym(mats, scale, models));
      expect(built.meshes + SHELL_CALLS, `scale ${scale}`).toBeLessThanOrEqual(
        gym.budget.drawCalls,
      );
      expect(built.triangles, `scale ${scale}`).toBeLessThanOrEqual(gym.budget.triangles);
    }
    expect(stats.triangles).toBeGreaterThan(0);
  });

  it("has both palm models, each a trunk and a crown the manifest puts on the foliage mesh", () => {
    for (const id of DISTRICT_MODELS.gym.palms) {
      expect(models.partsOf(id), id).toEqual(expect.arrayContaining([TRUNK_PART, MODEL_BODY_PART]));
      expect(models.materialOf(id), id).toBe("foliage");
    }
  });
});
