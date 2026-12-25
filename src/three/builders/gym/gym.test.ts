import { Box3, Group, InstancedMesh, Matrix4, Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import {
  DISTRICTS,
  boxContains,
  distanceToBox,
  gatePose,
  mainGate,
  type GroundBox,
} from "@/config/districts";
import { DISTRICT_SHELL } from "@/config/districts/shell";
import { GYM_BUDGET } from "@/config/districts/gym";
import {
  GYM_AWNING,
  GYM_BOUNDS,
  GYM_CAMERA_LANE,
  GYM_EDGE_MARGIN_M,
  GYM_FINE_SEEN_WITHIN_M,
  GYM_GATE_SIGN,
  GYM_HALL,
  GYM_LOW_TRIANGLES,
  GYM_MACHINE_DETAIL,
  GYM_MACHINES,
  GYM_MODEL_BOUNDS,
  GYM_MODEL_IDS,
  GYM_MODEL_SCALE,
  GYM_NAMES,
  GYM_PALMS,
  GYM_PART_SEEN_WITHIN_M,
  GYM_PATHS,
  GYM_PIER_CORRIDOR,
  GYM_PLATFORM,
  GYM_STATIONS,
  HEX_DUMBBELL,
  PALM,
  awningPosts,
  hallFloodlightSpots,
  gymDetail,
  gymMachine,
  gymObstacles,
  machineFootprint,
  type GymObstacle,
} from "@/config/gym";
import { NAV } from "@/config/navigation";
import { DISTRICT_MODELS, DISTRICT_MODEL_IDS, MODEL_BODY_PART } from "@/config/models";
import { itemPoint } from "@/config/park/equipment";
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
import { DISTRICT_DETAIL_FLAG, districtGroupName } from "../contract";
import { countStats, geometryTriangles } from "../stats";
import { createGymBatches } from "./batches";
import { createGym } from "./createGym";
import { dumbbellParts } from "./freeWeights";
import { addMachine } from "./machines";
import { palmParts } from "./palm";

const grid = getWorldGrid();
const mats = createFlatMaterialSet();
// The real baked models (public/models), as the browser loads them.
const models = await loadModelSetFromDisk(DISTRICT_MODEL_IDS);
// The low tier loads the `.low.glb` bakes.
const lowModels = await loadModelSetFromDisk(DISTRICT_MODEL_IDS, "low");
const gym = DISTRICTS.gym;

const HALF = 1 / 2;
/** The shell (floor, gate posts and name board) is built apart: a floor and a timber mesh. */
const SHELL_CALLS = 2;
/**
 * The merged meshes of the gym: flat, timber, metal (chrome and steel), the mirror, foliage and
 * glass (the sign's bulbs and the lifeguard tower's windows).
 */
const MERGED_MESHES = 6;
/**
 * The meshes on the stations' own pivots: the EZ bar, the lat pulldown's bar and its cable (the
 * equal weights are drawn together, `SHARED_WEIGHTS`).
 */
const PIVOT_MESHES = 3;
/**
 * The equal weights, each drawn once for all of their pivots (stage 20A): the six dumbbells, and the
 * two barbells' rubber plates and chrome bars.
 */
const SHARED_WEIGHTS = [
  { name: GYM_NAMES.dumbbells, count: 6, material: mats.flat },
  { name: GYM_NAMES.barbells, count: 2, material: mats.flat },
  { name: GYM_NAMES.barbellBars, count: 2, material: mats.metal },
] as const;
/** The machines' own moving parts, drawn only when their models loaded (stage 16D). */
const MACHINE_PART_MESHES = [
  GYM_NAMES.pecArmLeft,
  GYM_NAMES.pecArmRight,
  GYM_NAMES.rowLever,
  GYM_NAMES.pressSled,
  GYM_NAMES.extensionLever,
  GYM_NAMES.curlLever,
  GYM_NAMES.bikeCrank,
].map((name) => `${name}:mesh`);
/**
 * On the medium and high tiers the low machines and the small gear are merged apart (painted and
 * metal), so they can be left out from far off (stage 20A).
 */
const FINE_MESHES = ["gym:flat-fine", "gym:metal-fine"];
/** The night light pools (stage 15F): one instanced mesh, hidden by day. */
const POOL_MESHES = 1;
/** The gym's materials: flat, timber, metal, mirror, foliage, glass and the night pool. */
const MATERIALS = 7;
/** The quality tiers' foliage scales (config/quality.ts: low 0.5, medium and high 1). */
const LOW_TIER_SCALE = 0.5;
/** The low tier draws well under this share of the full tier's triangles. */
const LOW_SHARE_MAX = 0.6;
/** What the fine mesh must hold for the far view to be worth it (stage 20A). */
const FINE_TRIANGLES_AT_LEAST = 30_000;
/** How far the reference camera may be from a box it stands south of and still count as near. */
const GYM_EYE_SLACK_M = 2;
/** The shared dumbbells' instances, in this order. */
const DUMBBELL_PIVOTS = [
  GYM_NAMES.pressDumbbellLeft,
  GYM_NAMES.pressDumbbellRight,
  GYM_NAMES.raiseDumbbellLeft,
  GYM_NAMES.raiseDumbbellRight,
  GYM_NAMES.curlDumbbellLeft,
  GYM_NAMES.curlDumbbellRight,
];
/** The shared barbells' instances, in this order. */
const BARBELL_PIVOTS = [GYM_NAMES.barbell, GYM_NAMES.squatBarbell];
/** How far the test moves a weight. */
const LIFT_M = 0.4;
/** Instance matrices are 32-bit floats. */
const FLOAT32_EPS = 1e-4;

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
  /^gym:(pullup|bench-press|sit-up|rings|squat-rack|dumbbell-rack$|power-rack|power-tower|cable|plate-tree|kettlebells|bag|plyo|rope|tyre|medicine|chalk|mirror)/;
/** The machine hall's solids (stage 16C): its machines and decor, and the awning's posts. */
const HALL_IDS = new Set([
  ...GYM_MACHINES.filter((machine) => machine.zone === "hall").map(
    (machine) => `gym:${machine.id}`,
  ),
  ...awningPosts().map((post) => `gym:awning-post:${post.id}`),
  ...hallFloodlightSpots().map((mast) => `gym:floodlight:${mast.id}`),
  ...gymObstacles()
    .filter((obstacle) => obstacle.id.startsWith("gym:free-"))
    .map((obstacle) => obstacle.id),
]);
/**
 * A machine's front is reached this far in front of its footprint (item frame +z): the body's
 * half width, its skin and a grid cell.
 */
const FRONT_CLEARANCE_M = NAV.agent.radiusM + NAV.agent.skinM + NAV.cellSizeM;
/** The baked bounds in `GYM_MODEL_BOUNDS` match the files to this (model metres). */
const BOUNDS_TOLERANCE_M = 0.01;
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

  it("stands the equipment on the platform, the machines in the hall and the dressing on the sand", () => {
    const platform = GYM_PLATFORM.box;
    const hall = GYM_HALL.box;
    const inside = (box: GroundBox, outer: GroundBox, id: string) => {
      expect(box.minX, id).toBeGreaterThanOrEqual(outer.minX);
      expect(box.maxX, id).toBeLessThanOrEqual(outer.maxX);
      expect(box.minZ, id).toBeGreaterThanOrEqual(outer.minZ);
      expect(box.maxZ, id).toBeLessThanOrEqual(outer.maxZ);
    };
    for (const { obstacle, box } of SHAPES) {
      if (isRail(obstacle)) continue;
      if (PLATFORM_ITEMS.test(obstacle.id)) {
        inside(box, platform, obstacle.id);
      } else if (HALL_IDS.has(obstacle.id)) {
        inside(box, hall, obstacle.id);
      } else {
        expect(overlaps(box, platform), obstacle.id).toBe(false);
        expect(overlaps(box, hall), obstacle.id).toBe(false);
      }
    }
  });

  it("lays the machine hall inside the district, apart from the platform and south of the arrival", () => {
    const hall = GYM_HALL.box;
    expect(boxContains(GYM_BOUNDS, { x: hall.minX, z: hall.minZ })).toBe(true);
    expect(boxContains(GYM_BOUNDS, { x: hall.maxX, z: hall.maxZ })).toBe(true);
    expect(overlaps(hall, GYM_PLATFORM.box)).toBe(false);
    expect(hall.minZ).toBeGreaterThan(gym.arrival.z);
    expect(GYM_AWNING.westX).toBeGreaterThanOrEqual(hall.minX);
    expect(GYM_AWNING.toZ).toBeLessThanOrEqual(hall.maxZ);
  });

  it("keeps the camera's lane behind the arrival free of palms and awning posts", () => {
    const inLane = (x: number, z: number) =>
      z > gym.arrival.z && Math.abs(x - gym.arrival.x) < GYM_CAMERA_LANE.halfWidthM;
    for (const palm of GYM_PALMS) expect(inLane(palm.x, palm.z), palm.id).toBe(false);
    for (const post of awningPosts()) expect(inLane(post.x, post.z), post.id).toBe(false);
    expect(GYM_AWNING.eastX + GYM_AWNING.roof.overhangM).toBeLessThan(
      gym.arrival.x - GYM_CAMERA_LANE.halfWidthM,
    );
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

  it("reaches the front of every machine, on the platform and in the hall, from the arrival", () => {
    for (const machine of GYM_MACHINES) {
      const footprint = machineFootprint(machine);
      const front = itemPoint(machine.item, {
        x: footprint.offsetX,
        z: footprint.offsetZ + footprint.depth * HALF + FRONT_CLEARANCE_M,
      });
      const point = { x: front.x, z: front.z };
      expect(isWalkable(grid, point), machine.id).toBe(true);
      expect(planRoute(grid, gym.arrival, point)?.exact, machine.id).toBe(true);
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
  // With the baked machines (a stand-in box has only its corners, on the footprint's very edge).
  const group = createGym(mats, 1, models);
  group.updateMatrixWorld(true);
  const world: Mesh[] = [];
  group.traverse((object) => {
    if (object instanceof Mesh) world.push(object);
  });
  const vertex = new Vector3();
  /** Where each copy of a mesh is drawn: an instanced mesh has one matrix per copy. */
  function placesOf(mesh: Mesh): Matrix4[] {
    if (!(mesh instanceof InstancedMesh)) return [mesh.matrixWorld];
    return Array.from({ length: mesh.count }, (_, index) => {
      const copy = new Matrix4();
      mesh.getMatrixAt(index, copy);
      return copy.premultiply(mesh.matrixWorld);
    });
  }

  /** The highest vertex of the gym's meshes inside a footprint (the moving parts where they rest). */
  function topInside(box: GroundBox): number {
    let top = 0;
    for (const mesh of world) {
      const position = mesh.geometry.getAttribute("position");
      for (const place of placesOf(mesh)) {
        for (let i = 0; i < position.count; i += 1) {
          vertex.fromBufferAttribute(position, i).applyMatrix4(place);
          if (
            vertex.x >= box.minX &&
            vertex.x <= box.maxX &&
            vertex.z >= box.minZ &&
            vertex.z <= box.maxZ
          ) {
            top = Math.max(top, vertex.y);
          }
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

  it("stays within the gym's budget, shell included, on every tier", () => {
    for (const [tier, stats, cap] of [
      ["full", full, GYM_BUDGET.triangles.high],
      ["medium", medium, GYM_BUDGET.triangles.medium],
      ["low", low, GYM_BUDGET.triangles.low],
    ] as const) {
      expect(stats.meshes + SHELL_CALLS, tier).toBeLessThanOrEqual(GYM_BUDGET.drawCalls);
      expect(stats.triangles, tier).toBeLessThanOrEqual(cap);
    }
    expect(gym.budget.drawCalls).toBe(GYM_BUDGET.drawCalls);
    expect(gym.budget.triangles).toBe(GYM_BUDGET.triangles.medium);
    expect(GYM_LOW_TRIANGLES).toBe(GYM_BUDGET.triangles.low);
  });

  it("is six merged meshes (flat, timber, metal, mirror, foliage, glass), the two fine ones, the moving parts and the pools", () => {
    expect(full.meshes).toBe(
      MERGED_MESHES + FINE_MESHES.length + PIVOT_MESHES + SHARED_WEIGHTS.length + POOL_MESHES,
    );
    expect(full.materials).toBe(MATERIALS);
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

  it("thins its palms and dressing on the low tier and keeps every call (it splits off no fine mesh)", () => {
    expect(low.triangles).toBeLessThan(full.triangles);
    expect(low.meshes).toBe(full.meshes - FINE_MESHES.length);
  });

  it("draws the low machines and small gear apart, left out from far off, on the desktop tiers", () => {
    const group = createGym(mats);
    for (const name of FINE_MESHES) {
      const mesh = group.getObjectByName(name) as Mesh;
      expect(mesh, name).toBeInstanceOf(Mesh);
      expect(mesh.userData[DISTRICT_DETAIL_FLAG], name).toBe(GYM_FINE_SEEN_WITHIN_M);
      // Near at hand it looks as before: it casts and receives shadows.
      expect(mesh.castShadow, name).toBe(true);
      expect(mesh.receiveShadow, name).toBe(true);
    }
    const low = createGym(mats, LOW_TIER_SCALE);
    for (const name of FINE_MESHES) expect(low.getObjectByName(name), name).toBeUndefined();
  });

  it("leaves enough standing in the far view: the big frames, the floor, the hall", () => {
    // Most of the machines' triangles are in the fine mesh, which the fun fair is too far to see.
    const group = createGym(mats, 1, models);
    const triangles = (name: string) =>
      geometryTriangles((group.getObjectByName(name) as Mesh).geometry);
    expect(triangles("gym:flat-fine")).toBeGreaterThan(FINE_TRIANGLES_AT_LEAST);
    expect(triangles("gym:flat")).toBeGreaterThan(triangles("gym:flat-fine") / 2);
  });

  it("never leaves out the fine mesh of someone standing in the gym, even zoomed all the way out", () => {
    // The reference camera stands south of the character, at most its orbit's ground share away.
    const elevation = degToRad(CAMERA.elevationDeg.atMaxDistance);
    const reach = CAMERA.distance.max * Math.cos(elevation);
    expect(GYM_FINE_SEEN_WITHIN_M - DISTRICT_SHELL.view.hysteresisM).toBeGreaterThanOrEqual(
      reach - GYM_EYE_SLACK_M,
    );
    // And from the fun fair's arrival, where the camera is south of the visitor, it is left out.
    const { x, z } = DISTRICTS.lunapark.arrival;
    const zoom = CAMERA.distance.default;
    expect(distanceToBox(gym.bounds, x, z + zoom * Math.cos(elevation))).toBeGreaterThan(
      GYM_FINE_SEEN_WITHIN_M,
    );
  });

  it("carries every moving part of the stations on a named pivot of its own, apart from the merged meshes", () => {
    for (const scale of [1, LOW_TIER_SCALE]) {
      const group = createGym(mats, scale);
      expect(group.name).toBe(GYM_NAMES.group);
      let partMeshes = 0;
      for (const part of GYM_STATIONS.flatMap((station) => station.moving)) {
        const pivot = group.getObjectByName(part.name);
        expect(pivot, part.name).toBeInstanceOf(Group);
        expect(pivot?.parent, part.name).toBe(group);
        for (const mesh of pivot?.children ?? []) {
          expect(mesh).toBeInstanceOf(Mesh);
          expect((mesh as Mesh).castShadow).toBe(false);
          partMeshes += 1;
        }
      }
      expect(partMeshes).toBe(PIVOT_MESHES);
      // The group's other meshes are the merged ones, the shared weights and the night pools.
      const rest = group.children.filter((child) => child instanceof Mesh);
      const fine = scale < 1 ? 0 : FINE_MESHES.length;
      expect(rest).toHaveLength(MERGED_MESHES + fine + SHARED_WEIGHTS.length + POOL_MESHES);
    }
  });

  it.each([
    ["medium and high", 1],
    ["low", LOW_TIER_SCALE],
  ])("draws the equal weights together on the %s tier: one mesh each", (_name, scale) => {
    const group = createGym(mats, scale);
    for (const shared of SHARED_WEIGHTS) {
      const mesh = group.getObjectByName(shared.name) as InstancedMesh;
      expect(mesh, shared.name).toBeInstanceOf(InstancedMesh);
      expect(mesh.count, shared.name).toBe(shared.count);
      expect(mesh.material, shared.name).toBe(shared.material);
      expect(mesh.castShadow, shared.name).toBe(false);
      expect(mesh.receiveShadow, shared.name).toBe(true);
      expect(mesh.userData[DISTRICT_DETAIL_FLAG], shared.name).toBe(GYM_PART_SEEN_WITHIN_M);
    }
  });

  it("keeps every shared weight on its pivot, at rest and when the exercise moves it", () => {
    const group = createGym(mats);
    const names = new Map<string, readonly string[]>([
      [GYM_NAMES.dumbbells, DUMBBELL_PIVOTS],
      [GYM_NAMES.barbells, BARBELL_PIVOTS],
      [GYM_NAMES.barbellBars, BARBELL_PIVOTS],
    ]);
    const matrix = new Matrix4();
    const at = new Vector3();
    const expectOnPivots = () => {
      group.updateMatrixWorld();
      for (const [name, pivots] of names) {
        const mesh = group.getObjectByName(name) as InstancedMesh;
        pivots.forEach((pivotName, index) => {
          const pivot = group.getObjectByName(pivotName);
          if (!pivot) throw new Error(`no pivot ${pivotName}`);
          mesh.getMatrixAt(index, matrix);
          at.setFromMatrixPosition(matrix);
          expect(at.distanceTo(pivot.position), `${name} ${pivotName}`).toBeLessThan(FLOAT32_EPS);
          // Frustum culling reads this sphere: it has to follow the weights.
          expect(mesh.boundingSphere?.containsPoint(at), `${name} ${pivotName}`).toBe(true);
        });
      }
    };
    expectOnPivots();
    const lifted = group.getObjectByName(GYM_NAMES.pressDumbbellLeft);
    const bar = group.getObjectByName(GYM_NAMES.squatBarbell);
    lifted?.position.add(new Vector3(0, LIFT_M, -LIFT_M));
    bar?.position.add(new Vector3(LIFT_M, LIFT_M, 0));
    const dumbbells = group.getObjectByName(GYM_NAMES.dumbbells) as InstancedMesh;
    const version = dumbbells.instanceMatrix.version;
    expectOnPivots();
    expect(dumbbells.instanceMatrix.version).toBeGreaterThan(version);
    // Nothing moved since: nothing is sent to the graphics card again.
    const settled = dumbbells.instanceMatrix.version;
    group.updateMatrixWorld();
    expect(dumbbells.instanceMatrix.version).toBe(settled);
  });

  it("holds each dumbbell the way its exercise grips it, and each bar across its station", () => {
    const group = createGym(mats);
    const size = new Vector3();
    const matrix = new Matrix4();
    const box = new Box3();
    /** Is the instance longer along the world's x than along its z? */
    const alongX = (name: string, index: number): boolean => {
      const mesh = group.getObjectByName(name) as InstancedMesh;
      mesh.geometry.computeBoundingBox();
      mesh.getMatrixAt(index, matrix);
      box.copy(mesh.geometry.boundingBox ?? new Box3()).applyMatrix4(matrix);
      box.getSize(size);
      return size.x > size.z;
    };
    const station = (pivotName: string) => {
      const found = GYM_STATIONS.find((s) => s.moving.some((part) => part.name === pivotName));
      if (!found) throw new Error(`no station for ${pivotName}`);
      return found;
    };
    const stationAlongX = (pivotName: string) =>
      Math.abs(Math.cos(degToRad(station(pivotName).item.yawDeg))) > Math.SQRT1_2;
    DUMBBELL_PIVOTS.forEach((pivotName, index) => {
      // The raise holds its dumbbells along the body, the press and the curl across it.
      const across = !pivotName.includes("raise");
      expect(alongX(GYM_NAMES.dumbbells, index), pivotName).toBe(
        across === stationAlongX(pivotName),
      );
    });
    BARBELL_PIVOTS.forEach((pivotName, index) => {
      for (const name of [GYM_NAMES.barbells, GYM_NAMES.barbellBars]) {
        expect(alongX(name, index), pivotName).toBe(stationAlongX(pivotName));
      }
    });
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
    expect(names(LOW_TIER_SCALE)).toEqual(names(1).filter((name) => !FINE_MESHES.includes(name)));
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

  it("adds only the shell to the scene until its last stage, then its meshes and the moving parts", () => {
    const target = createDistrictsGroup();
    const stages = districtBuildStages(mats, undefined, [gym]);
    for (const stage of stages.slice(0, -1)) {
      stage.run(target);
      expect(meshNames(target), stage.name).toEqual(["floor", "timber"]);
    }
    stages[stages.length - 1]?.run(target);
    const names = meshNames(target);
    for (const name of ["gym:flat", "gym:timber", "gym:foliage", GYM_NAMES.barbells]) {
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

describe("the gym with its baked models (stage 15E, 16C)", () => {
  const full = createGym(mats, 1, models);
  const stats = countStats(full);
  const meshNames = (group: ReturnType<typeof createGym>): string[] => {
    const names: string[] = [];
    group.traverse((object) => {
      if (object instanceof Mesh) names.push(object.name);
    });
    return names.sort();
  };

  it("has the same named meshes as without them, and the machines' own moving parts", () => {
    expect(meshNames(full)).toEqual([...meshNames(createGym(mats)), ...MACHINE_PART_MESHES].sort());
    for (const name of ["gym:flat", "gym:timber", "gym:foliage", "gym:glass"]) {
      expect(meshNames(full), name).toContain(name);
    }
  });

  it("stays within the gym's draw-call and triangle budget on every tier, shell included", () => {
    for (const [tier, scale, set, cap] of [
      ["medium and high", 1, models, GYM_BUDGET.triangles.medium],
      ["low", LOW_TIER_SCALE, lowModels, GYM_BUDGET.triangles.low],
    ] as const) {
      const built = countStats(createGym(mats, scale, set));
      expect(built.meshes + SHELL_CALLS, tier).toBeLessThanOrEqual(GYM_BUDGET.drawCalls);
      expect(built.triangles, tier).toBeLessThanOrEqual(cap);
    }
    expect(stats.triangles).toBeGreaterThan(0);
  });

  it("has every machine model, with the bounds the layout was planned with", () => {
    for (const id of GYM_MODEL_IDS) {
      expect(models.has(id), id).toBe(true);
      const box = models.boundsOf(id);
      const { min, max } = GYM_MODEL_BOUNDS[id];
      expect(Math.abs(box.min.x - min[0]), id).toBeLessThanOrEqual(BOUNDS_TOLERANCE_M);
      expect(Math.abs(box.min.y - min[1]), id).toBeLessThanOrEqual(BOUNDS_TOLERANCE_M);
      expect(Math.abs(box.min.z - min[2]), id).toBeLessThanOrEqual(BOUNDS_TOLERANCE_M);
      expect(Math.abs(box.max.x - max[0]), id).toBeLessThanOrEqual(BOUNDS_TOLERANCE_M);
      expect(Math.abs(box.max.y - max[1]), id).toBeLessThanOrEqual(BOUNDS_TOLERANCE_M);
      expect(Math.abs(box.max.z - max[2]), id).toBeLessThanOrEqual(BOUNDS_TOLERANCE_M);
    }
  });

  it("puts the machines in the merged meshes on the low tier too, with the same names", () => {
    expect(meshNames(createGym(mats, LOW_TIER_SCALE, lowModels))).toEqual(
      meshNames(full).filter((name) => !FINE_MESHES.includes(name)),
    );
  });

  it("has both palm models, each a trunk and a crown the manifest puts on the foliage mesh", () => {
    for (const id of DISTRICT_MODELS.gym.palms) {
      expect(models.partsOf(id), id).toEqual(expect.arrayContaining([TRUNK_PART, MODEL_BODY_PART]));
      expect(models.materialOf(id), id).toBe("foliage");
    }
  });
});

describe("the dumbbell racks (stage 16F)", () => {
  const RACK = gymMachine("dumbbell-rack");
  const PER_RACK =
    GYM_MACHINE_DETAIL.dumbbellRack.perTray * GYM_MACHINE_DETAIL.dumbbellRack.trays.length;

  it("carry a full row of dumbbells on every tray, inside the rack and over the floor", () => {
    const detail = gymDetail(1);
    const batches = createGymBatches();
    addMachine(batches, RACK, detail);
    // Without the model the metal batch holds the dumbbells' handles alone.
    const handles = batches.metal.toMesh("handles", createFlatMaterialSet().metal);
    const head = { size: HEX_DUMBBELL.head.sizeTo, length: HEX_DUMBBELL.head.lengthTo };
    const [handle] = dumbbellParts({ x: 0, y: 0 }, head, undefined, detail).metal;
    if (!handle) throw new Error("a dumbbell has no handle");
    expect(geometryTriangles(handles.geometry)).toBe(PER_RACK * geometryTriangles(handle));

    const box = new Box3().setFromObject(handles);
    const { min, max } = GYM_MODEL_BOUNDS[RACK.model];
    const half = ((max[0] - min[0]) / 2) * GYM_MODEL_SCALE;
    expect(box.min.x).toBeGreaterThan(RACK.item.at.x - half);
    expect(box.max.x).toBeLessThan(RACK.item.at.x + half);
    expect(box.min.y).toBeGreaterThan(GYM_PLATFORM.lift + HEX_DUMBBELL.head.sizeTo / 2);
    expect(box.max.y).toBeLessThan((max[1] - min[1]) * GYM_MODEL_SCALE + HEX_DUMBBELL.head.sizeTo);
  });
});
