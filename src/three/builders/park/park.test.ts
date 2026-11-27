import { describe, expect, it } from "vitest";

import { Mesh, Vector3 } from "three";

import { NIGHT_POOL_NAMES, poolSpotsOf } from "@/config/nightPools";

import { benchModelStretchX } from "@/config/benchModel";
import { budgetDrawCalls, budgetTriangles } from "@/config/budget";
import { CAMERA } from "@/config/camera";
import {
  DISTRICTS,
  boxContains,
  distanceToBox,
  mainGate,
  type GroundBox,
} from "@/config/districts";
import { DISTRICT_MODELS, DISTRICT_MODEL_IDS } from "@/config/models";
import {
  PAD_OF_ITEM,
  PARK_APPARATUS,
  PARK_BENCHES,
  PARK_BOUNDS,
  PARK_LAMPS,
  PARK_NAMES,
  PARK_EDGE_MARGIN_M,
  PARK_PADS,
  PARK_PATHS,
  PARK_TREE,
  PARK_TREES,
  parkObstacles,
  type ParkObstacle,
} from "@/config/park";
import { CLUTTER, PROP_CLEARANCE } from "@/config/props";
import { modelSize } from "@/config/roomModels";
import { SEATING } from "@/config/squareLife";
import { PLAZA, SPAWN_POINT } from "@/config/world";
import { degToRad } from "@/lib/geometry";
import { fitScaleForAspect } from "@/three/camera/framing";
import { rigPose } from "@/three/camera/rigMath";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { isWalkable } from "@/three/navigation/grid";
import { planRoute } from "@/three/navigation/planner";
import { getWorldGrid } from "@/three/navigation/worldGrid";
import { loadModelSetFromDisk } from "@/three/models/testing";

import { createSquareLife } from "../../life/squareLife";
import { countStats } from "../stats";
import { createPark } from "./createPark";

const grid = getWorldGrid();
const mats = createFlatMaterialSet();
const park = DISTRICTS.park;
// The real baked models (public/models), as the browser loads them, for each tier's files.
const models = await loadModelSetFromDisk(DISTRICT_MODEL_IDS);
const lowModels = await loadModelSetFromDisk(DISTRICT_MODEL_IDS, "low");

/** A lamp head is one box: 36 vertices (two triangles on each of 6 faces, not indexed). */
const HEAD_VERTICES = 36;
/** Resolution of the overlap check (metres). */
const CELL_M = 0.2;
const HALF = 1 / 2;
/** Equipment that is joined by design (the tower stands against the slide's platform): shrunk by this much when compared. */
const JOINT_TOLERANCE_M = 0.15;

type Group = "path" | "pad" | "equipment" | "furniture";

interface Shape {
  id: string;
  group: Group;
  box: GroundBox;
  contains: (x: number, z: number) => boolean;
}

const boxShape = (id: string, group: Group, box: GroundBox): Shape => ({
  id,
  group,
  box,
  contains: (x, z) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ,
});

function obstacleShape(obstacle: ParkObstacle, shrink: number): Shape {
  const group: Group = /^park:(bench|tree|lamp|bin|crate|utility-box|fountain)/.test(obstacle.id)
    ? "furniture"
    : "equipment";
  if (obstacle.kind === "circle") {
    const { center, radius } = obstacle;
    return {
      id: obstacle.id,
      group,
      box: {
        minX: center.x - radius,
        maxX: center.x + radius,
        minZ: center.z - radius,
        maxZ: center.z + radius,
      },
      contains: (x, z) => Math.hypot(x - center.x, z - center.z) <= radius - shrink,
    };
  }
  const yaw = degToRad(obstacle.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const { center, width, depth } = obstacle;
  const reach = Math.abs(cos) * width * HALF + Math.abs(sin) * depth * HALF;
  const reachZ = Math.abs(sin) * width * HALF + Math.abs(cos) * depth * HALF;
  return {
    id: obstacle.id,
    group,
    box: {
      minX: center.x - reach,
      maxX: center.x + reach,
      minZ: center.z - reachZ,
      maxZ: center.z + reachZ,
    },
    contains: (x, z) => {
      const dx = x - center.x;
      const dz = z - center.z;
      return (
        Math.abs(dx * cos - dz * sin) <= width * HALF - shrink &&
        Math.abs(dx * sin + dz * cos) <= depth * HALF - shrink
      );
    },
  };
}

function shapes(shrink = 0): Shape[] {
  return [
    ...PARK_PATHS.strips.map((strip) => boxShape(`path:${strip.id}`, "path", strip)),
    ...PARK_PADS.list.map((pad) => boxShape(`pad:${pad.id}`, "pad", pad.box)),
    ...parkObstacles().map((obstacle) => obstacleShape(obstacle, shrink)),
  ];
}

/** Which ground cells a shape covers. */
function cellsOf(shape: Shape): Set<string> {
  const cells = new Set<string>();
  const { box } = shape;
  for (let x = Math.floor(box.minX / CELL_M) * CELL_M; x <= box.maxX; x += CELL_M) {
    for (let z = Math.floor(box.minZ / CELL_M) * CELL_M; z <= box.maxZ; z += CELL_M) {
      if (shape.contains(x + CELL_M * HALF, z + CELL_M * HALF)) {
        cells.add(`${Math.round(x / CELL_M)},${Math.round(z / CELL_M)}`);
      }
    }
  }
  return cells;
}

/** Pairs that may share ground: the tower against the slide it is joined to. */
function mayOverlap(a: Shape, b: Shape): boolean {
  const ids = [a.id, b.id];
  return ids.includes("park:tower") && ids.includes("park:slide");
}

/** The pad an equipment obstacle belongs to. */
function padOf(id: string): string {
  const name = id.replace("park:", "");
  const key = (Object.keys(PAD_OF_ITEM) as (keyof typeof PAD_OF_ITEM)[]).find((item) =>
    name.startsWith(item === "springRider" ? "spring-rider" : item === "bars" ? "bars" : item),
  );
  if (!key) throw new Error(`no pad for ${id}`);
  return PAD_OF_ITEM[key];
}

describe("the park's layout (docs/adr/0019, 12C addendum)", () => {
  const all = shapes();

  it("keeps the pads and everything that stands in the park inside the fence, with room to spare", () => {
    const inner: GroundBox = {
      minX: PARK_BOUNDS.minX + PARK_EDGE_MARGIN_M,
      maxX: PARK_BOUNDS.maxX - PARK_EDGE_MARGIN_M,
      minZ: PARK_BOUNDS.minZ,
      maxZ: PARK_BOUNDS.maxZ - PARK_EDGE_MARGIN_M,
    };
    for (const shape of all.filter((entry) => entry.group !== "path")) {
      expect(shape.box.minX, shape.id).toBeGreaterThanOrEqual(inner.minX);
      expect(shape.box.maxX, shape.id).toBeLessThanOrEqual(inner.maxX);
      expect(shape.box.minZ, shape.id).toBeGreaterThanOrEqual(inner.minZ + PARK_EDGE_MARGIN_M);
      expect(shape.box.maxZ, shape.id).toBeLessThanOrEqual(inner.maxZ);
    }
    for (const strip of PARK_PATHS.strips) {
      expect(strip.minX, strip.id).toBeGreaterThanOrEqual(PARK_BOUNDS.minX);
      expect(strip.maxX, strip.id).toBeLessThanOrEqual(PARK_BOUNDS.maxX);
      expect(strip.minZ, strip.id).toBeGreaterThanOrEqual(PARK_BOUNDS.minZ);
      expect(strip.maxZ, strip.id).toBeLessThanOrEqual(PARK_BOUNDS.maxZ);
    }
  });

  it("lets no pad, path, piece of equipment or furniture lie on another", () => {
    const owners = new Map<string, Shape[]>();
    for (const shape of shapes(JOINT_TOLERANCE_M)) {
      for (const cell of cellsOf(shape)) owners.set(cell, [...(owners.get(cell) ?? []), shape]);
    }
    const clashes: string[] = [];
    for (const [cell, here] of owners) {
      for (const [i, a] of here.entries()) {
        for (const b of here.slice(i + 1)) {
          // Paths run into each other, and the pads are the ground under the equipment they carry.
          const groups = [a.group, b.group];
          if (groups.every((group) => group === "path")) continue;
          if (a.id === b.id || mayOverlap(a, b)) continue;
          const padAndOwn =
            groups.includes("pad") &&
            groups.includes("equipment") &&
            ((a.group === "pad" && a.id === `pad:${padOf(b.id)}`) ||
              (b.group === "pad" && b.id === `pad:${padOf(a.id)}`));
          if (!padAndOwn) clashes.push(`${a.id} / ${b.id} at ${cell}`);
        }
      }
    }
    expect(clashes.slice(0, 5)).toEqual([]);
  });

  it("stands every piece of equipment wholly on its own pad", () => {
    for (const shape of all.filter((entry) => entry.group === "equipment")) {
      const pad = PARK_PADS.list.find((candidate) => candidate.id === padOf(shape.id));
      if (!pad) throw new Error(`no pad for ${shape.id}`);
      expect(shape.box.minX, shape.id).toBeGreaterThanOrEqual(pad.box.minX);
      expect(shape.box.maxX, shape.id).toBeLessThanOrEqual(pad.box.maxX);
      expect(shape.box.minZ, shape.id).toBeGreaterThanOrEqual(pad.box.minZ);
      expect(shape.box.maxZ, shape.id).toBeLessThanOrEqual(pad.box.maxZ);
    }
  });

  it("lies off the plaza and puts the arrival on the ring path, south of all the equipment", () => {
    for (const shape of all) {
      expect(Math.hypot(shape.box.minX, shape.box.minZ), shape.id).toBeGreaterThan(PLAZA.radius);
    }
    const south = PARK_PATHS.strips.find((strip) => strip.id === "ring-south");
    if (!south) throw new Error("no south ring path");
    expect(boxContains(south, park.arrival)).toBe(true);
    for (const shape of all.filter((entry) => entry.group === "equipment")) {
      expect(shape.box.maxZ, shape.id).toBeLessThan(park.arrival.z);
    }
  });

  it("turns every bench to a play area it can see across a path", () => {
    for (const bench of PARK_BENCHES) {
      const yaw = degToRad(bench.yawDeg);
      const looksAt = { x: bench.x + Math.sin(yaw) * 5, z: bench.z + Math.cos(yaw) * 5 };
      const nearest = Math.min(
        ...PARK_PADS.list.map((pad) => distanceToBox(pad.box, looksAt.x, looksAt.z)),
      );
      expect(nearest, bench.id).toBeLessThan(3);
    }
  });

  it("keeps clear of the square's doors and spawn point", () => {
    for (const shape of all) {
      expect(
        Math.hypot(shape.box.minX - SPAWN_POINT.x, shape.box.minZ - SPAWN_POINT.z),
        shape.id,
      ).toBeGreaterThan(PROP_CLEARANCE.spawn);
    }
  });
});

describe("the park on the navigation grid", () => {
  const life = createSquareLife();
  const gate = mainGate(park).approach;
  const seats = life.seats
    .filter((seat) => boxContains(park.bounds, seat.ground))
    .map((seat) => [seat.id, seat.approach] as const);
  const apparatus = PARK_APPARATUS.flatMap((item) => [
    [`${item.id}:approach`, item.approach] as const,
    [`${item.id}:exit`, life.apparatus.get(item.id)?.exit ?? item.approach] as const,
  ]);

  it("joins the gate, the arrival point and the start and end of every apparatus", () => {
    const points = [["gate", gate] as const, ["arrival", park.arrival] as const, ...apparatus];
    for (const [name, point] of points) {
      expect(isWalkable(grid, point), name).toBe(true);
      expect(planRoute(grid, SPAWN_POINT, point)?.exact, name).toBe(true);
      expect(planRoute(grid, park.arrival, point)?.exact, name).toBe(true);
    }
  });

  it("brings the character within arrival distance of the approach of every seat", () => {
    // The walk may stop a little short where the grid is blocked (a seat stands in its own obstacle).
    expect(seats.length).toBeGreaterThan(8);
    for (const [name, point] of seats) {
      for (const from of [SPAWN_POINT, park.arrival]) {
        const route = planRoute(grid, from, point);
        expect(route, name).not.toBeNull();
        const stop = route?.target ?? { x: Infinity, z: Infinity };
        expect(Math.hypot(stop.x - point.x, stop.z - point.z), name).toBeLessThanOrEqual(
          SEATING.arriveM,
        );
      }
    }
  });

  it("blocks the equipment but lets the character walk under the monkey bars and along the paths", () => {
    for (const obstacle of parkObstacles()) {
      if (/^park:(bench|lamp|bin)/.test(obstacle.id)) continue;
      expect(isWalkable(grid, { x: obstacle.center.x, z: obstacle.center.z }), obstacle.id).toBe(
        false,
      );
    }
    // Under the rungs, between the two feet of each end, it is open.
    expect(isWalkable(grid, { x: -103, z: 72 })).toBe(true);
    for (const strip of PARK_PATHS.strips) {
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

describe("the park's build cost", () => {
  /** The shell (floor, fence and gate posts, name boards) is built apart: two calls. */
  const SHELL_CALLS = 2;
  /** Flat, timber, canopy, the metal and the lamp heads' glass; the night light pools; and the moving parts: three swing seats and the plank. */
  const MERGED_MESHES = 5 + 1;
  const MOVING_MESHES = 3 + 1;
  /** Stage 15E' added at most three meshes to the seven the park had: the metal, the atlas and one spare. */
  const MESHES_BEFORE = 3 + MOVING_MESHES;
  /** Stage 15 QA added the lamp heads' glass and the lamps' night light pools: two more. */
  const ADDED_MESHES_MAX = 3 + 2;
  /** The quality tiers' foliage scales (config/quality.ts: low 0.5, medium and high 1). */
  const LOW_TIER_SCALE = 0.5;
  /** The park alone stays a small part of what a whole view may draw (calls and triangles of its tier). */
  const PARK_SHARE_MAX = 0.1;

  const plain = countStats(createPark(mats));
  const full = countStats(createPark(mats, 1, models));
  const thin = countStats(createPark(mats, LOW_TIER_SCALE, lowModels));

  it("stays within the district's budget, shell included, on every tier", () => {
    for (const stats of [plain, full, thin]) {
      expect(stats.meshes + SHELL_CALLS).toBeLessThanOrEqual(park.budget.drawCalls);
      expect(stats.triangles).toBeLessThanOrEqual(park.budget.triangles);
    }
  });

  it("is a dozen calls: the merged meshes (plus the atlas of the models) and the moving parts", () => {
    expect(plain.meshes).toBe(MERGED_MESHES + MOVING_MESHES);
    expect(full.meshes).toBe(MERGED_MESHES + 1 + MOVING_MESHES);
    expect(full.meshes - MESHES_BEFORE).toBeLessThanOrEqual(ADDED_MESHES_MAX);
  });

  it("takes only a small share of each tier's view budget", () => {
    expect(thin.meshes).toBeLessThanOrEqual(budgetDrawCalls("low") * PARK_SHARE_MAX);
    expect(thin.triangles).toBeLessThanOrEqual(budgetTriangles("low") * PARK_SHARE_MAX);
    expect(full.meshes).toBeLessThanOrEqual(budgetDrawCalls("medium") * PARK_SHARE_MAX);
    expect(full.triangles).toBeLessThanOrEqual(budgetTriangles("medium") * PARK_SHARE_MAX);
  });

  it("thins its trees, lamps and bins on the low tier and keeps every call", () => {
    expect(thin.triangles).toBeLessThan(full.triangles);
    expect(thin.meshes).toBe(full.meshes);
  });

  it("draws the rails, rungs and chute on the metal material and the models on the atlas", () => {
    const names = new Set<string>();
    createPark(mats, 1, models).traverse((object) => {
      if (object instanceof Mesh) names.add(object.name);
    });
    expect(names).toContain("park:metal");
    expect(names).toContain("park:atlas");
    // Without the models the same park draws procedural stand-ins and has no atlas mesh.
    const bare = new Set<string>();
    createPark(mats).traverse((object) => {
      if (object instanceof Mesh) bare.add(object.name);
    });
    expect(bare).toContain("park:metal");
    expect(bare).not.toContain("park:atlas");
  });
});

describe("the park's lamps at night (stage 15 QA)", () => {
  it("draw every lamp head on the glowing glass material, one mesh for all", () => {
    for (const scale of [1, 0.5]) {
      const group = createPark(mats, scale);
      const glass = group.getObjectByName(PARK_NAMES.glass);
      expect(glass).toBeInstanceOf(Mesh);
      expect((glass as Mesh).material).toBe(mats.glass);
      const lamps = PARK_LAMPS.filter((lamp) => scale >= 1 || lamp.essential);
      const heads = (glass as Mesh).geometry.getAttribute("position").count / HEAD_VERTICES;
      expect(heads).toBe(lamps.length);
    }
  });

  it("has one pool of light per built lamp, on the shared pool material", () => {
    for (const scale of [1, 0.5]) {
      const group = createPark(mats, scale);
      const pools = group.getObjectByName(NIGHT_POOL_NAMES.park);
      expect(pools).toBeInstanceOf(Mesh);
      expect((pools as Mesh).material).toBe(mats.nightPool);
      expect(poolSpotsOf("park", scale)).toHaveLength(
        PARK_LAMPS.filter((lamp) => scale >= 1 || lamp.essential).length,
      );
    }
  });
});

describe("the park's models (docs/adr/0022)", () => {
  const bench = modelSize(DISTRICT_MODELS.park.bench);

  it("stretches the bench model to the footprint of the square's bench and keeps its seat height", () => {
    expect(bench.width * benchModelStretchX(DISTRICT_MODELS.park.bench)).toBeCloseTo(
      CLUTTER.bench.length,
      6,
    );
    // Seat plus backrest: taller than the seat (baked so that the seat is 0.58 m), no deeper than the obstacle.
    expect(bench.height).toBeGreaterThan(CLUTTER.bench.seatHeight);
    expect(bench.depth).toBeLessThanOrEqual(CLUTTER.bench.seatDepth + 0.1);
  });

  it("blocks the grid under the crates and the cabinet", () => {
    const ids = parkObstacles().map((obstacle) => obstacle.id);
    expect(ids.filter((id) => id.startsWith("park:crate:")).length).toBeGreaterThanOrEqual(3);
    expect(ids).toContain("park:utility-box");
  });
});

describe("the camera behind the rider (stage 15E')", () => {
  const life = createSquareLife();
  /** The view of a 16:10 laptop: the aspect the follow camera is tuned on. */
  const ASPECT = CAMERA.referenceAspect;
  /** The camera looks at the rider's chest; a crown must stay this far (metres) off that line of sight. */
  const CHEST_M = 1.5;
  const SIGHT_MARGIN_M = 0.6;

  interface Crown {
    id: string;
    centre: Vector3;
    radius: number;
  }

  const crownsOf = (trees: readonly { id: string; x: number; z: number; scale: number }[]) =>
    trees.flatMap((tree): Crown[] =>
      PARK_TREE.crown.map((lump) => ({
        id: tree.id,
        centre: new Vector3(
          tree.x + lump.dx * tree.scale,
          lump.y * tree.scale,
          tree.z + lump.dz * tree.scale,
        ),
        radius: lump.radius * tree.scale,
      })),
    );

  /** How far the crown's centre is from the segment between the camera and the rider's chest, over its radius. */
  function clearance(crown: Crown, ground: { x: number; z: number }): number {
    const target = { x: ground.x, y: 0, z: ground.z };
    const pose = rigPose(target, CAMERA.distance.default, ASPECT, fitScaleForAspect(ASPECT));
    const from = new Vector3(pose.position.x, pose.position.y, pose.position.z);
    const line = new Vector3(target.x, CHEST_M, target.z).sub(from);
    const length = line.length();
    line.normalize();
    const along = Math.min(Math.max(crown.centre.clone().sub(from).dot(line), 0), length);
    return from.addScaledVector(line, along).distanceTo(crown.centre) - crown.radius;
  }

  it("has no tree crown between the camera and the end of any apparatus' route", () => {
    for (const runtime of life.apparatus.values()) {
      for (const crown of crownsOf(PARK_TREES)) {
        expect(
          clearance(crown, runtime.exit),
          `${runtime.apparatus.id} / ${crown.id}`,
        ).toBeGreaterThan(SIGHT_MARGIN_M);
      }
    }
  });

  it("would have caught the old place of the north-east tree, south of the slide's foot", () => {
    const slide = life.apparatus.get("slide");
    if (!slide) throw new Error("no slide");
    const old = crownsOf([{ id: "north-east (old)", x: -81.5, z: 67, scale: 1 }]);
    expect(Math.min(...old.map((crown) => clearance(crown, slide.exit)))).toBeLessThan(
      SIGHT_MARGIN_M,
    );
  });
});
