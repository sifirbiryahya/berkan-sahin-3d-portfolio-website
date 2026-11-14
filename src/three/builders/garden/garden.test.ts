import { describe, expect, it } from "vitest";

import { DISTRICTS, mainGate, type GroundBox } from "@/config/districts";
import { FLOWER_SPECIES_IDS, type FlowerSpeciesId } from "@/config/flowers";
import {
  BIRD_BATH,
  GARDEN_FLOWER_BEDS,
  GARDEN_BENCH,
  GARDEN_BENCHES,
  GARDEN_BOUNDS,
  GARDEN_EDGE_MARGIN_M,
  GARDEN_HUB,
  GARDEN_PATHS,
  GARDEN_PERGOLA,
  GARDEN_POND,
  GARDEN_BRIDGE,
  GARDEN_STREAM,
  POND_LANDING_POINT,
  ROSE_ARCH,
  ROSE_BEDS,
  ROSE_HEDGE,
  bridgeBox,
  gardenObstacles,
  roseBedCenters,
  type Oval,
} from "@/config/garden";
import { NAV } from "@/config/navigation";
import { CLUTTER } from "@/config/props";
import { SPAWN_POINT } from "@/config/world";

import { isWalkable } from "@/three/navigation/grid";
import { planRoute } from "@/three/navigation/planner";
import { getWorldGrid } from "@/three/navigation/worldGrid";
import { degToRad } from "@/lib/geometry";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { countStats } from "../stats";
import { planBedClumps } from "./bedPlan";
import { createGarden, createGardenBuild } from "./createGarden";

const grid = getWorldGrid();
const mats = createFlatMaterialSet();

/** Resolution of the overlap check (metres). */
const CELL_M = 0.2;
const HALF = 1 / 2;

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
  it("collects geometry in many small steps and makes the six meshes only in the last four", () => {
    const build = createGardenBuild(mats);
    const group = build.finish();
    const merging = 4;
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
      "garden:canopy",
      "garden:leaves",
      "garden:petals",
    ]);
  });

  it("keeps within 25 draw calls and 45 000 triangles, fewer on the low tier", () => {
    const full = countStats(createGarden(mats, 1));
    const { budget } = DISTRICTS.garden;
    expect(full.meshes).toBeLessThanOrEqual(budget.drawCalls);
    expect(full.triangles).toBeLessThanOrEqual(budget.triangles);
    const thin = countStats(createGarden(mats, 0.5));
    expect(thin.meshes).toBe(full.meshes);
    expect(thin.triangles).toBeLessThan(full.triangles);
  });

  it("builds the same garden for the same call", () => {
    expect(countStats(createGarden(mats, 1))).toEqual(countStats(createGarden(mats, 1)));
  });
});
