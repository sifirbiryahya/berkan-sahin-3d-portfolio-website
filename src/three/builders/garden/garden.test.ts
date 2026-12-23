import { Mesh } from "three";
import { describe, expect, it } from "vitest";

import { benchModelStretchX } from "@/config/benchModel";
import { budgetDrawCalls, budgetTriangles } from "@/config/budget";
import { DISTRICTS, mainGate, type GroundBox } from "@/config/districts";
import { FLOWER_SPECIES_IDS, type FlowerSpeciesId } from "@/config/flowers";
import { DISTRICT_MODEL_IDS, DISTRICT_MODELS } from "@/config/models";
import { modelSize } from "@/config/roomModels";
import {
  BIRD_BATH,
  FIRE_PIT,
  FIRE_PIT_BENCH_RING_M,
  GARDEN_DECK,
  GARDEN_FLOWER_BEDS,
  GARDEN_PLANTERS,
  GARDEN_BENCH,
  GARDEN_BENCHES,
  gardenBenchSeatId,
  GARDEN_BOUNDS,
  GARDEN_EDGE_MARGIN_M,
  GARDEN_HUB,
  GARDEN_LAMPS,
  GARDEN_PATHS,
  GARDEN_PERGOLA,
  GARDEN_POND,
  GARDEN_BRIDGE,
  GARDEN_STREAM,
  POND_LANDING_POINT,
  ROSE_ARCH,
  ROSE_BEDS,
  TOOL_CORNER,
  ROSE_HEDGE,
  bridgeBox,
  gardenObstacles,
  planterSize,
  roseBedCenters,
  type Oval,
} from "@/config/garden";
import { NAV } from "@/config/navigation";
import { NIGHT_POOL_NAMES } from "@/config/nightPools";
import { CLUTTER } from "@/config/props";
import { SEATING } from "@/config/squareLife";
import { SPAWN_POINT } from "@/config/world";

import { isWalkable } from "@/three/navigation/grid";
import { planRoute } from "@/three/navigation/planner";
import { getWorldGrid } from "@/three/navigation/worldGrid";
import { degToRad } from "@/lib/geometry";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { loadModelSetFromDisk } from "@/three/models/testing";

import { createSquareLife } from "../../life/squareLife";
import { countStats } from "../stats";
import { planBedClumps } from "./bedPlan";
import { createGarden, createGardenBuild } from "./createGarden";

const grid = getWorldGrid();
const mats = createFlatMaterialSet();
// The real baked models (public/models), as the browser loads them, for each tier's files.
const models = await loadModelSetFromDisk(DISTRICT_MODEL_IDS);
const lowModels = await loadModelSetFromDisk(DISTRICT_MODEL_IDS, "low");

/** Resolution of the overlap check (metres). */
const CELL_M = 0.2;
const HALF = 1 / 2;
/** The quality tiers' foliage scale on the low tier (config/quality.ts: low 0.5, medium and high 1). */
const LOW_TIER_SCALE = 0.5;
/** The garden alone takes at most this share of a view's draw calls, and of its triangles. */
const GARDEN_SHARE_MAX = 0.1;
const GARDEN_SHARE_MAX_TRIANGLES = 0.3;

type Group = "bed" | "path" | "water" | "structure";

interface Shape {
  id: string;
  group: Group;
  box: GroundBox;
  contains: (x: number, z: number) => boolean;
}

const rectShape = (id: string, group: Group, box: GroundBox): Shape => ({
  id,
  group,
  box,
  contains: (x, z) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ,
});

const around = (center: { x: number; z: number }, width: number, depth: number): GroundBox => ({
  minX: center.x - width / 2,
  maxX: center.x + width / 2,
  minZ: center.z - depth / 2,
  maxZ: center.z + depth / 2,
});

function ovalShape(id: string, oval: Oval, grow: number): Shape {
  const rx = oval.radiusX + grow;
  const rz = oval.radiusZ + grow;
  return {
    id,
    group: "water",
    box: around(oval.center, rx * 2, rz * 2),
    contains: (x, z) => ((x - oval.center.x) / rx) ** 2 + ((z - oval.center.z) / rz) ** 2 <= 1,
  };
}

/** The obstacles of the fire-pit corner, the tool corner and the plants (stage 15E'). */
const CAMP_OBSTACLE =
  /^garden:(fire-pit|picnic-table|planter:|tool-wall|workbench|bucket|conifer:|topiary:|lamp:)/;

/** The tool wall as drawn: its planks, posts and cap board. */
function toolWallBox(): GroundBox {
  const { wall } = TOOL_CORNER;
  return around(
    wall.center,
    wall.width + wall.cap.overhang * 2,
    wall.thickness + wall.postSize + wall.cap.overhang * 2,
  );
}

/** A circle or rectangle obstacle as a shape (a rectangle may be turned). */
function obstacleShape(obstacle: ReturnType<typeof gardenObstacles>[number]): Shape {
  const id = `structure:${obstacle.id}`;
  if (obstacle.kind === "circle") {
    const { center, radius } = obstacle;
    return {
      id,
      group: "structure",
      box: around(center, radius * 2, radius * 2),
      contains: (x, z) => Math.hypot(x - center.x, z - center.z) <= radius,
    };
  }
  const { center, width, depth } = obstacle;
  const yaw = degToRad(obstacle.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const reachX = Math.abs(cos) * width * HALF + Math.abs(sin) * depth * HALF;
  const reachZ = Math.abs(sin) * width * HALF + Math.abs(cos) * depth * HALF;
  return {
    id,
    group: "structure",
    box: around(center, reachX * 2, reachZ * 2),
    contains: (x, z) => {
      const dx = x - center.x;
      const dz = z - center.z;
      return (
        Math.abs(dx * cos - dz * sin) <= width * HALF &&
        Math.abs(dx * sin + dz * cos) <= depth * HALF
      );
    },
  };
}

/** Everything the garden puts on the ground, as shapes (the edges of water include their stones). */
function shapes(): Shape[] {
  const list: Shape[] = [];
  for (const strip of GARDEN_PATHS.strips) list.push(rectShape(`path:${strip.id}`, "path", strip));
  for (const round of GARDEN_PATHS.discs) {
    list.push({
      id: `path:${round.id}`,
      group: "path",
      box: around(round.center, round.radius * 2, round.radius * 2),
      contains: (x, z) => Math.hypot(x - round.center.x, z - round.center.z) <= round.radius,
    });
  }
  list.push(rectShape("path:bridge", "path", bridgeBox()));
  for (const bed of GARDEN_FLOWER_BEDS) {
    list.push(rectShape(`bed:${bed.id}`, "bed", around(bed.center, bed.width, bed.depth)));
  }
  roseBedCenters().forEach((center, index) => {
    list.push(
      rectShape(
        `bed:rose-${index}`,
        "bed",
        around(center, ROSE_BEDS.width + ROSE_HEDGE.size, ROSE_BEDS.depth + ROSE_HEDGE.size),
      ),
    );
  });
  const ring = (edge: { offset: number; width: number }) => edge.offset + edge.width / 2;
  list.push(ovalShape("water:pond", GARDEN_POND.oval, ring(GARDEN_POND.edge)));
  list.push(ovalShape("water:basin", GARDEN_STREAM.basin.oval, ring(GARDEN_STREAM.basin.edge)));
  const deck = bridgeBox();
  const { z, width, fromX, toX, bank } = GARDEN_STREAM;
  const reach = width / 2 + bank.offset + bank.width;
  list.push(
    rectShape("water:stream-west", "water", {
      minX: fromX,
      maxX: deck.minX,
      minZ: z - reach,
      maxZ: z + reach,
    }),
    rectShape("water:stream-east", "water", {
      minX: deck.maxX,
      maxX: toX,
      minZ: z - reach,
      maxZ: z + reach,
    }),
  );
  list.push(
    rectShape(
      "structure:pergola",
      "structure",
      around(GARDEN_PERGOLA.center, GARDEN_PERGOLA.length, GARDEN_PERGOLA.depth),
    ),
  );
  for (const bench of GARDEN_BENCHES) {
    const turned = Math.abs(Math.sin(degToRad(bench.yawDeg))) > HALF;
    const [w, d] = turned
      ? [GARDEN_BENCH.depth, GARDEN_BENCH.length]
      : [GARDEN_BENCH.length, GARDEN_BENCH.depth];
    list.push(rectShape(`structure:bench-${bench.id}`, "structure", around(bench, w, d)));
  }
  list.push({
    id: "structure:bird-bath",
    group: "structure",
    box: around(GARDEN_HUB, BIRD_BATH.bowl.radiusTop * 2, BIRD_BATH.bowl.radiusTop * 2),
    contains: (x, z) => Math.hypot(x - GARDEN_HUB.x, z - GARDEN_HUB.z) <= BIRD_BATH.bowl.radiusTop,
  });
  // The fire-pit corner and the tool corner (stage 15E'): the deck is ground, the rest stands on it.
  list.push(rectShape("path:deck", "path", GARDEN_DECK.box));
  // The tool wall's obstacle reaches back to the rosemary block (nobody walks behind it): the
  // thing that must not touch a bed is the wall as drawn.
  for (const obstacle of gardenObstacles()) {
    if (!CAMP_OBSTACLE.test(obstacle.id) || obstacle.id === "garden:tool-wall") continue;
    list.push(obstacleShape(obstacle));
  }
  list.push(rectShape("structure:tool-wall-drawn", "structure", toolWallBox()));
  const archHalf = ROSE_ARCH.gapWidth / 2 + ROSE_ARCH.postSize / 2;
  for (const side of [-1, 1]) {
    list.push(
      rectShape(
        `structure:arch-${side}`,
        "structure",
        around(
          { x: ROSE_ARCH.x + side * archHalf, z: ROSE_ARCH.z },
          ROSE_ARCH.postSize,
          ROSE_ARCH.depth + ROSE_ARCH.postSize,
        ),
      ),
    );
  }
  return list;
}

function boxesTouch(a: GroundBox, b: GroundBox): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

/** Does any of a grid of points over the (small) first shape lie in both? */
function touches(small: Shape, other: Shape): boolean {
  const { box } = small;
  for (let x = box.minX; x <= box.maxX; x += CELL_M * HALF) {
    for (let z = box.minZ; z <= box.maxZ; z += CELL_M * HALF) {
      if (small.contains(x, z) && other.contains(x, z)) return true;
    }
  }
  return false;
}

/** Pairs that may share ground: structures stand on paths, the pergola over its benches. */
function mayOverlap(a: Shape, b: Shape): boolean {
  // The rose beds stand on the gravel of the plaza.
  const ids = [a.id, b.id];
  if (ids.includes("path:plaza") && ids.some((id) => id.startsWith("bed:rose-"))) return true;
  if (a.group === b.group && a.group !== "bed" && a.group !== "structure") return true;
  if (a.group === "structure" && b.group === "structure") {
    return a.id.includes("pergola") || b.id.includes("pergola");
  }
  const groups = [a.group, b.group].sort().join("+");
  return groups === "path+structure";
}

describe("the garden's layout (docs/adr/0019, 12B addendum)", () => {
  const list = shapes();

  it("keeps the beds, the water and the pergola inside the fence, with room to spare", () => {
    const inner: GroundBox = {
      minX: GARDEN_BOUNDS.minX + GARDEN_EDGE_MARGIN_M,
      maxX: GARDEN_BOUNDS.maxX - GARDEN_EDGE_MARGIN_M,
      minZ: GARDEN_BOUNDS.minZ + GARDEN_EDGE_MARGIN_M,
      maxZ: GARDEN_BOUNDS.maxZ - GARDEN_EDGE_MARGIN_M,
    };
    for (const shape of list.filter((entry) => entry.group !== "path")) {
      expect(shape.box.minX, shape.id).toBeGreaterThanOrEqual(inner.minX);
      expect(shape.box.maxX, shape.id).toBeLessThanOrEqual(inner.maxX);
      expect(shape.box.minZ, shape.id).toBeGreaterThanOrEqual(inner.minZ);
      expect(shape.box.maxZ, shape.id).toBeLessThanOrEqual(inner.maxZ);
    }
    for (const strip of GARDEN_PATHS.strips) {
      expect(strip.minX, strip.id).toBeGreaterThanOrEqual(GARDEN_BOUNDS.minX);
      expect(strip.maxX, strip.id).toBeLessThanOrEqual(GARDEN_BOUNDS.maxX);
      expect(strip.minZ, strip.id).toBeGreaterThanOrEqual(GARDEN_BOUNDS.minZ);
      expect(strip.maxZ, strip.id).toBeLessThanOrEqual(GARDEN_BOUNDS.maxZ);
    }
  });

  it("lets no bed reach a path, the water, a structure or another bed", () => {
    const owners = new Map<string, Shape[]>();
    for (const shape of list) {
      const { box } = shape;
      for (let x = Math.floor(box.minX / CELL_M) * CELL_M; x <= box.maxX; x += CELL_M) {
        for (let z = Math.floor(box.minZ / CELL_M) * CELL_M; z <= box.maxZ; z += CELL_M) {
          if (!shape.contains(x + CELL_M * HALF, z + CELL_M * HALF)) continue;
          const key = `${Math.round(x / CELL_M)},${Math.round(z / CELL_M)}`;
          owners.set(key, [...(owners.get(key) ?? []), shape]);
        }
      }
    }
    const clashes: string[] = [];
    for (const [key, shapesHere] of owners) {
      for (const [i, a] of shapesHere.entries()) {
        for (const b of shapesHere.slice(i + 1)) {
          if (!mayOverlap(a, b)) clashes.push(`${a.id} / ${b.id} at ${key}`);
        }
      }
    }
    expect(clashes.slice(0, 5)).toEqual([]);
  });

  it("stands every lamp post beside the paths, clear of all else", () => {
    for (const lamp of list.filter((entry) => entry.id.startsWith("structure:garden:lamp:"))) {
      for (const other of list) {
        if (other === lamp) continue;
        expect(
          boxesTouch(lamp.box, other.box) && touches(lamp, other),
          `${lamp.id} / ${other.id}`,
        ).toBe(false);
      }
    }
  });

  it("keeps the bridge as wide as the path it carries and nearly level with the ground", () => {
    const northSouth = GARDEN_PATHS.strips.find((strip) => strip.id === "north-south");
    if (!northSouth) throw new Error("no north-south path");
    expect(GARDEN_BRIDGE.width).toBeGreaterThanOrEqual(northSouth.maxX - northSouth.minX);
    expect(GARDEN_BRIDGE.deckHeight).toBeLessThan(NAV.agent.radiusM);
    expect(GARDEN_BRIDGE.length).toBeGreaterThan(GARDEN_STREAM.width);
  });

  it("gives the benches a footprint at least as big as the bench of the square", () => {
    expect(GARDEN_BENCH.length).toBeGreaterThanOrEqual(CLUTTER.bench.length);
    expect(GARDEN_BENCH.depth).toBeGreaterThanOrEqual(CLUTTER.bench.seatDepth);
  });

  it("plants every species in at least one bed", () => {
    const planted = new Set<FlowerSpeciesId>(
      GARDEN_FLOWER_BEDS.flatMap((bed) => bed.mix.map((entry) => entry.species)),
    );
    for (const id of FLOWER_SPECIES_IDS) expect(planted.has(id), id).toBe(true);
    // The eighth species, the rose, has its own beds.
    expect(roseBedCenters()).toHaveLength(4);
  });

  it("plants clumps only inside their bed, and thins every bed on the low tier", () => {
    const all = planBedClumps(1);
    for (const clump of all) {
      const bed = GARDEN_FLOWER_BEDS.find((entry) => entry.id === clump.bedId);
      if (!bed) throw new Error(`no bed ${clump.bedId}`);
      expect(Math.abs(clump.x - bed.center.x), clump.bedId).toBeLessThanOrEqual(bed.width / 2);
      expect(Math.abs(clump.z - bed.center.z), clump.bedId).toBeLessThanOrEqual(bed.depth / 2);
    }
    const thin = planBedClumps(0.5);
    expect(thin.length).toBeLessThan(all.length);
    expect(thin.length).toBeGreaterThanOrEqual(Math.floor(all.length / 2));
    for (const bed of GARDEN_FLOWER_BEDS) {
      expect(
        thin.some((clump) => clump.bedId === bed.id),
        bed.id,
      ).toBe(true);
    }
    // The same call twice gives the same garden.
    expect(planBedClumps(1)).toEqual(all);
  });
});

describe("the garden on the navigation grid", () => {
  const garden = DISTRICTS.garden;
  const east = mainGate(garden).approach;
  const south = (() => {
    const gate = garden.gates.find((entry) => entry.id === "south");
    if (!gate) throw new Error("no south gate");
    return { x: gate.at, z: GARDEN_BOUNDS.maxZ - 3 };
  })();
  const bridgeNorth = { x: GARDEN_BRIDGE.x, z: GARDEN_STREAM.z - GARDEN_BRIDGE.length / 2 - 1 };
  const bridgeSouth = { x: GARDEN_BRIDGE.x, z: GARDEN_STREAM.z + GARDEN_BRIDGE.length / 2 + 1 };
  const underPergola = { ...GARDEN_PERGOLA.center };
  const pondEdge = { ...POND_LANDING_POINT };

  it("joins the two gates, the arrival point, both ends of the bridge, the pergola and the pond", () => {
    const points = {
      east,
      south,
      arrival: garden.arrival,
      bridgeNorth,
      bridgeSouth,
      underPergola,
      pondEdge,
      plaza: { x: GARDEN_HUB.x + ROSE_BEDS.inset, z: GARDEN_HUB.z },
    };
    for (const [name, point] of Object.entries(points)) {
      expect(isWalkable(grid, point), name).toBe(true);
      expect(planRoute(grid, SPAWN_POINT, point)?.exact, name).toBe(true);
      expect(planRoute(grid, garden.arrival, point)?.exact, name).toBe(true);
    }
  });

  it("keeps the arrival point north of the rose arch, on the south path", () => {
    expect(garden.arrival.z).toBeLessThan(ROSE_ARCH.z);
    expect(Math.abs(garden.arrival.x - ROSE_ARCH.x)).toBeLessThan(ROSE_ARCH.gapWidth / 2);
  });

  it("walks through the rose arch and over the bridge", () => {
    expect(isWalkable(grid, { x: ROSE_ARCH.x, z: ROSE_ARCH.z })).toBe(true);
    expect(isWalkable(grid, { x: GARDEN_BRIDGE.x, z: GARDEN_STREAM.z })).toBe(true);
    const route = planRoute(grid, bridgeSouth, bridgeNorth);
    expect(route?.exact).toBe(true);
    // Crossing the stream's line, the route is on the deck.
    const deck = bridgeBox();
    const crossing = (route?.waypoints ?? []).filter(
      (point) => Math.abs(point.z - GARDEN_STREAM.z) < GARDEN_STREAM.width,
    );
    for (const point of crossing) {
      expect(point.x).toBeGreaterThanOrEqual(deck.minX);
      expect(point.x).toBeLessThanOrEqual(deck.maxX);
    }
  });

  it("does not let the character cross the stream anywhere but on the bridge", () => {
    const deck = bridgeBox();
    const { z, fromX, toX } = GARDEN_STREAM;
    const step = NAV.cellSizeM;
    // The body keeps its radius off the water: the deck's edges are blocked too.
    const clearance = NAV.agent.radiusM + NAV.agent.skinM + step;
    for (let x = fromX + step; x < toX - step; x += step) {
      if (x > deck.minX + clearance && x < deck.maxX - clearance) {
        expect(isWalkable(grid, { x, z }), `x = ${x.toFixed(1)}`).toBe(true);
      } else if (x < deck.minX || x > deck.maxX) {
        expect(isWalkable(grid, { x, z }), `x = ${x.toFixed(1)}`).toBe(false);
      }
    }
  });

  it("keeps the pond, the beds and the bird bath out of reach", () => {
    expect(isWalkable(grid, GARDEN_POND.oval.center)).toBe(false);
    expect(isWalkable(grid, GARDEN_STREAM.basin.oval.center)).toBe(false);
    expect(isWalkable(grid, GARDEN_HUB)).toBe(false);
    for (const bed of GARDEN_FLOWER_BEDS) {
      expect(isWalkable(grid, bed.center), bed.id).toBe(false);
    }
    for (const center of roseBedCenters()) expect(isWalkable(grid, center)).toBe(false);
  });

  it("builds obstacles from the data (one per bed, at least)", () => {
    const ids = gardenObstacles().map((obstacle) => obstacle.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const bed of GARDEN_FLOWER_BEDS) expect(ids).toContain(`garden:bed:${bed.id}`);
  });
});

describe("the garden's build (docs/adr/0019, 12B addendum)", () => {
  it("collects geometry in many small steps and makes the eight meshes only in the last five", () => {
    const build = createGardenBuild(mats);
    const group = build.finish();
    // The four merging steps and the one that makes the fire pit's night light pool.
    const merging = 5;
    expect(build.steps.length).toBeGreaterThan(30);
    expect(group.children).toHaveLength(0);
    build.steps.forEach((step, index) => {
      step();
      // No mesh exists before the merging steps: the others only add parts to the batches.
      if (index < build.steps.length - merging)
        expect(group.children, `step ${index}`).toHaveLength(0);
    });
    expect(group.children.map((child) => child.name)).toEqual([
      "garden:flat",
      "garden:stone",
      "garden:timber",
      "garden:glass",
      "garden:canopy",
      "garden:leaves",
      "garden:petals",
      NIGHT_POOL_NAMES.garden,
    ]);
  });

  it("adds one mesh, the atlas of the Poly Haven models, when the models are loaded", () => {
    const names: string[] = [];
    createGarden(mats, 1, models).traverse((object) => {
      if (object instanceof Mesh) names.push(object.name);
    });
    expect(names).toEqual([
      "garden:flat",
      "garden:stone",
      "garden:timber",
      "garden:glass",
      "garden:canopy",
      "garden:atlas",
      "garden:leaves",
      "garden:petals",
      NIGHT_POOL_NAMES.garden,
    ]);
  });

  it("keeps within 25 draw calls and 45 000 triangles on every tier, fewer on the low tier", () => {
    const { budget } = DISTRICTS.garden;
    const plain = countStats(createGarden(mats, 1));
    const full = countStats(createGarden(mats, 1, models));
    const thin = countStats(createGarden(mats, LOW_TIER_SCALE, lowModels));
    for (const stats of [plain, full, thin]) {
      expect(stats.meshes).toBeLessThanOrEqual(budget.drawCalls);
      expect(stats.triangles).toBeLessThanOrEqual(budget.triangles);
    }
    expect(thin.meshes).toBe(full.meshes);
    expect(thin.triangles).toBeLessThan(full.triangles);
    // The garden alone is a small part of what a view may draw on each tier.
    expect(thin.meshes).toBeLessThanOrEqual(budgetDrawCalls("low") * GARDEN_SHARE_MAX);
    expect(full.meshes).toBeLessThanOrEqual(budgetDrawCalls("medium") * GARDEN_SHARE_MAX);
    expect(thin.triangles).toBeLessThanOrEqual(budgetTriangles("low") * GARDEN_SHARE_MAX_TRIANGLES);
    expect(full.triangles).toBeLessThanOrEqual(
      budgetTriangles("medium") * GARDEN_SHARE_MAX_TRIANGLES,
    );
  });

  it("builds the same garden for the same call", () => {
    expect(countStats(createGarden(mats, 1, models))).toEqual(
      countStats(createGarden(mats, 1, models)),
    );
  });
});

describe("the fire-pit corner and the tool corner (stage 15E')", () => {
  const life = createSquareLife();
  const garden = DISTRICTS.garden;

  it("makes every garden bench a seat at the square's seat height, with an approach on the grid", () => {
    for (const bench of GARDEN_BENCHES) {
      const seat = life.seats.find((candidate) => candidate.id === gardenBenchSeatId(bench.id));
      expect(seat, bench.id).toBeDefined();
      expect(seat?.kind, bench.id).toBe("bench");
      expect(seat?.seatHeightM, bench.id).toBeCloseTo(CLUTTER.bench.seatHeight, 9);
      // The walk may stop a little short where the grid is blocked, but never farther than the arrival distance.
      const route = planRoute(grid, SPAWN_POINT, seat?.approach ?? SPAWN_POINT);
      const stop = route?.target ?? { x: Infinity, z: Infinity };
      const approach = seat?.approach ?? SPAWN_POINT;
      expect(Math.hypot(stop.x - approach.x, stop.z - approach.z), bench.id).toBeLessThanOrEqual(
        SEATING.arriveM,
      );
    }
  });

  it("seats four benches round the pit, each facing it", () => {
    const round = GARDEN_BENCHES.filter((bench) => bench.id.startsWith("firepit-"));
    expect(round).toHaveLength(4);
    for (const bench of round) {
      expect(Math.hypot(bench.x - FIRE_PIT.at.x, bench.z - FIRE_PIT.at.z)).toBeCloseTo(
        FIRE_PIT_BENCH_RING_M,
        9,
      );
      const yaw = degToRad(bench.yawDeg);
      // A sitter faces (sin yaw, cos yaw): towards the pit.
      const toPit = {
        x: (FIRE_PIT.at.x - bench.x) / FIRE_PIT_BENCH_RING_M,
        z: (FIRE_PIT.at.z - bench.z) / FIRE_PIT_BENCH_RING_M,
      };
      expect(Math.sin(yaw), bench.id).toBeCloseTo(toPit.x, 6);
      expect(Math.cos(yaw), bench.id).toBeCloseTo(toPit.z, 6);
    }
  });

  it("blocks the grid at the pit, the table, the planters, the tool wall and the workbench", () => {
    const ids = gardenObstacles().map((obstacle) => obstacle.id);
    for (const id of [
      "garden:fire-pit",
      "garden:picnic-table",
      "garden:tool-wall",
      "garden:workbench",
      "garden:bucket",
    ]) {
      expect(ids, id).toContain(id);
    }
    expect(ids.filter((id) => id.startsWith("garden:planter:"))).toHaveLength(3);
    expect(isWalkable(grid, FIRE_PIT.at)).toBe(false);
  });

  it("keeps the arrival view clear: nothing new on the south path between the arrival and the arch", () => {
    // The follow camera stands south of the arrival looking north through the arch.
    const corridor = ROSE_ARCH.gapWidth / 2 + 1.2;
    for (const obstacle of gardenObstacles()) {
      if (
        !/^garden:(conifer|topiary|picnic|planter|fire-pit|workbench|bucket|tool)/.test(obstacle.id)
      )
        continue;
      const { x, z } = obstacle.center;
      const inCorridor =
        Math.abs(x - ROSE_ARCH.x) < corridor && z > garden.arrival.z && z < GARDEN_BOUNDS.maxZ;
      expect(inCorridor, obstacle.id).toBe(false);
    }
  });

  it("stretches the bench model to the square bench's footprint (its seat is as high)", () => {
    const bench = modelSize(DISTRICT_MODELS.garden.bench);
    expect(bench.width * benchModelStretchX(DISTRICT_MODELS.garden.bench)).toBeCloseTo(
      CLUTTER.bench.length,
      6,
    );
    expect(bench.depth).toBeLessThanOrEqual(CLUTTER.bench.seatDepth + 0.1);
  });

  it("keeps every new thing inside the fence with room to spare", () => {
    for (const obstacle of gardenObstacles()) {
      if (!CAMP_OBSTACLE.test(obstacle.id)) continue;
      const shape = obstacleShape(obstacle);
      expect(shape.box.minX, obstacle.id).toBeGreaterThanOrEqual(GARDEN_BOUNDS.minX);
      expect(shape.box.maxX, obstacle.id).toBeLessThanOrEqual(GARDEN_BOUNDS.maxX);
      expect(shape.box.minZ, obstacle.id).toBeGreaterThanOrEqual(GARDEN_BOUNDS.minZ);
      expect(shape.box.maxZ, obstacle.id).toBeLessThanOrEqual(GARDEN_BOUNDS.maxZ);
    }
  });
});

describe("the tool corner and the fire-pit deck on foot (stage 15 QA)", () => {
  const garden = DISTRICTS.garden;
  const { wall, workbench, items } = TOOL_CORNER;
  const rosemary = GARDEN_FLOWER_BEDS.filter((bed) => bed.id.startsWith("rosemary-"));
  /** A point this far in front of the workbench, and how near to it a walk must end. */
  const FRONT_OF_BENCH_M = 0.8;
  const WALK_UP_TOLERANCE_M = 0.5;
  /** The tool corner keeps at least this far from every bed (clear ground between them and the plants). */
  const CLEARANCE_M = 0.75;

  function gap(a: GroundBox, b: GroundBox): number {
    const dx = Math.max(a.minX - b.maxX, b.minX - a.maxX, 0);
    const dz = Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ, 0);
    return Math.hypot(dx, dz);
  }

  it("stands clear of every flower bed: wall, workbench, bucket and planter", () => {
    const planter = GARDEN_PLANTERS.find((entry) => entry.id === "tool-corner");
    if (!planter) throw new Error("no tool-corner planter");
    const size = planterSize(planter);
    const things: Record<string, GroundBox> = {
      wall: toolWallBox(),
      workbench: around(workbench.at, workbench.width, workbench.depth),
      bucket: around(items.bucket, TOOL_CORNER.bucketRadius * 2, TOOL_CORNER.bucketRadius * 2),
      // The planter is turned a quarter: its width runs along z.
      planter: around(planter, size.depth, size.width),
    };
    for (const [name, box] of Object.entries(things)) {
      for (const bed of GARDEN_FLOWER_BEDS) {
        expect(
          gap(box, around(bed.center, bed.width, bed.depth)),
          `${name} / ${bed.id}`,
        ).toBeGreaterThanOrEqual(name === "planter" ? 0 : CLEARANCE_M);
      }
    }
  });

  it("cannot be walked behind: the ground between the wall and the rosemary, the lane between the rows and the strip to the fence are blocked", () => {
    const frontOfRows = Math.max(...rosemary.map((bed) => bed.center.z + bed.depth / 2));
    const lane = (rosemary[0]!.center.z + rosemary[1]!.center.z) / 2;
    const behindWall = (frontOfRows + (wall.center.z - wall.thickness / 2)) / 2;
    const stripBehind =
      (GARDEN_BOUNDS.minZ + Math.min(...rosemary.map((bed) => bed.center.z - bed.depth / 2))) / 2;
    for (const x of [
      wall.center.x - wall.width / 2,
      wall.center.x,
      wall.center.x + wall.width / 2,
    ]) {
      for (const [name, z] of Object.entries({ behindWall, lane, stripBehind })) {
        expect(isWalkable(grid, { x, z }), `${name} at x ${x}`).toBe(false);
      }
    }
  });

  it("keeps the tool wall's footprint closed from the rows to its front, with no walkable gap", () => {
    const frontOfRows = Math.max(...rosemary.map((bed) => bed.center.z + bed.depth / 2));
    const front = wall.center.z + wall.obstacleDepth / 2;
    for (let z = frontOfRows + CELL_M; z < front; z += CELL_M) {
      expect(isWalkable(grid, { x: wall.center.x, z }), `z ${z.toFixed(1)}`).toBe(false);
    }
  });

  it("can be walked up to: the way in from the east gate is open to the front of the workbench", () => {
    const inFront = {
      x: workbench.at.x,
      z: workbench.at.z + workbench.depth / 2 + FRONT_OF_BENCH_M,
    };
    const route = planRoute(grid, garden.arrival, inFront);
    const stop = route?.target ?? { x: Infinity, z: Infinity };
    expect(Math.hypot(stop.x - inFront.x, stop.z - inFront.z)).toBeLessThanOrEqual(
      WALK_UP_TOLERANCE_M,
    );
  });

  it("lets the character walk onto the fire-pit deck from the arrival point", () => {
    const { box } = GARDEN_DECK;
    const walkable: { x: number; z: number }[] = [];
    for (let x = box.minX; x <= box.maxX; x += 0.5) {
      for (let z = box.minZ; z <= box.maxZ; z += 0.5) {
        if (isWalkable(grid, { x, z })) walkable.push({ x, z });
      }
    }
    // Most of the deck is open ground round the pit, the table and the planters.
    expect(walkable.length).toBeGreaterThan(40);
    for (const point of walkable) {
      expect(planRoute(grid, garden.arrival, point)?.exact, `${point.x}, ${point.z}`).toBe(true);
    }
    // And from the garden\'s paths: the plaza and the east gate.
    const east = mainGate(garden).approach;
    const near = walkable.reduce((best, point) =>
      Math.hypot(point.x - east.x, point.z - east.z) < Math.hypot(best.x - east.x, best.z - east.z)
        ? point
        : best,
    );
    expect(planRoute(grid, east, near)?.exact).toBe(true);
  });
});

describe("the fire pit's embers at night (stage 15 QA)", () => {
  /** An ember is an octahedron: eight triangles. */
  const EMBER_TRIANGLES = 8;
  /** A lamp head is a box: twelve. */
  const LAMP_HEAD_TRIANGLES = 12;
  const CORNERS = 3;
  const MIDDLE = 2;

  it("are glowing glass lumps lying in the pit, with or without the models, on every tier", () => {
    for (const [scale, set] of [
      [1, undefined],
      [1, models],
      [LOW_TIER_SCALE, lowModels],
    ] as const) {
      const group = createGarden(mats, scale, set);
      const glass = group.getObjectByName("garden:glass");
      expect(glass).toBeInstanceOf(Mesh);
      const mesh = glass as Mesh;
      expect(mesh.material).toBe(mats.glass);
      const position = mesh.geometry.getAttribute("position");
      // The glass also holds the lamp heads: an ember's corners are the ones inside the pit's ring.
      let corners = 0;
      for (let i = 0; i < position.count; i += 1) {
        const distance = Math.hypot(
          position.getX(i) - FIRE_PIT.at.x,
          position.getZ(i) - FIRE_PIT.at.z,
        );
        if (distance > FIRE_PIT.solidRadius) continue;
        corners += 1;
        expect(distance).toBeLessThanOrEqual(FIRE_PIT.embers.radius + FIRE_PIT.embers.sizeM);
        expect(position.getY(i)).toBeLessThan(FIRE_PIT.logs.height + FIRE_PIT.logs.radius * MIDDLE);
      }
      const embers = FIRE_PIT.embers.count * EMBER_TRIANGLES;
      const heads = GARDEN_LAMPS.length * LAMP_HEAD_TRIANGLES;
      expect(corners).toBe(embers * CORNERS);
      expect(countStats(mesh).triangles).toBe(embers + heads);
    }
  });

  it("have a warm night pool under them on the deck (one call, none by day)", () => {
    const pools = createGarden(mats, 1).getObjectByName(NIGHT_POOL_NAMES.garden);
    expect(pools).toBeInstanceOf(Mesh);
    expect((pools as Mesh).material).toBe(mats.nightPool);
    expect(mats.nightPool.visible).toBe(false);
  });
});
