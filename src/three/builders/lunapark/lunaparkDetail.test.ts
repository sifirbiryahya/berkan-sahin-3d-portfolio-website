import { Mesh, MeshBasicMaterial, type BufferGeometry, type Group } from "three";
import { describe, expect, it } from "vitest";

import {
  CAROUSEL,
  FAIR_PLACES,
  LUNAPARK_BINS,
  LUNAPARK_LANTERNS,
  LUNAPARK_NAMES,
  WHEEL,
  carouselBulbCounts,
  lunaparkObstacles,
  rideMeshName,
  shipBulbSpots,
  wheelBulbCounts,
  type LunaparkObstacle,
} from "@/config/lunapark";
import { DISTRICT_MODEL_IDS } from "@/config/models";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";
import { emptyModelSet } from "@/three/models/modelSet";
import { loadModelSetFromDisk } from "@/three/models/testing";

import { createLunapark } from "./createLunapark";

const mats = createFlatMaterialSet();
const models = await loadModelSetFromDisk(DISTRICT_MODEL_IDS);

const HALF = 1 / 2;
const LOW_TIER_SCALE = 0.5;
/** A bulb is an octahedron: eight triangles. */
const BULB_TRIANGLES = 8;
/** What the wheel and the carousel carried before stage 15E' (97 and 32 bulbs): the new rows must be well denser. */
const OLD_WHEEL_BULBS = 97;
const OLD_CAROUSEL_BULBS = 32;
const DENSITY_FACTOR = 2;
/** How far a drawn vertex may be from the edge of the obstacle it stands for (metres). */
const REACH_TOLERANCE_M = 0.05;

function trianglesOf(geometry: BufferGeometry): number {
  return (geometry.index ? geometry.index.count : geometry.getAttribute("position").count) / 3;
}

function mesh(group: Group, name: string): Mesh {
  const found = group.getObjectByName(name);
  if (!(found instanceof Mesh)) throw new Error(`no mesh ${name}`);
  return found;
}

/** The positions of every vertex of the standing meshes (the group stands at the origin). */
function standingVertices(group: Group): { x: number; y: number; z: number }[] {
  const points: { x: number; y: number; z: number }[] = [];
  for (const name of [
    LUNAPARK_NAMES.flat,
    LUNAPARK_NAMES.metal,
    LUNAPARK_NAMES.atlas,
    LUNAPARK_NAMES.bulbs,
  ]) {
    const found = group.getObjectByName(name);
    if (!(found instanceof Mesh)) continue;
    const position = found.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i += 1) {
      points.push({ x: position.getX(i), y: position.getY(i), z: position.getZ(i) });
    }
  }
  return points;
}

/** Is some drawn vertex over the obstacle (inside its shape, a hair outside is fine)? */
function isDrawnOn(points: { x: number; y: number; z: number }[], obstacle: LunaparkObstacle) {
  if (obstacle.kind === "circle") {
    const { center, radius } = obstacle;
    return points.some(
      (p) => Math.hypot(p.x - center.x, p.z - center.z) <= radius + REACH_TOLERANCE_M,
    );
  }
  const { center, width, depth } = obstacle;
  const yaw = (obstacle.yawDeg * Math.PI) / 180;
  return points.some((p) => {
    const dx = p.x - center.x;
    const dz = p.z - center.z;
    const along = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const across = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    return (
      Math.abs(along) <= width * HALF + REACH_TOLERANCE_M &&
      Math.abs(across) <= depth * HALF + REACH_TOLERANCE_M
    );
  });
}

describe("the bulbs of the wheel and the carousel (stage 15E')", () => {
  const full = createLunapark(mats, 1, models);
  const low = createLunapark(mats, LOW_TIER_SCALE, models);

  it("are at least twice as many as before, on the full tiers", () => {
    expect(wheelBulbCounts(1).total).toBeGreaterThanOrEqual(OLD_WHEEL_BULBS * DENSITY_FACTOR);
    expect(carouselBulbCounts(1).total).toBeGreaterThanOrEqual(OLD_CAROUSEL_BULBS * DENSITY_FACTOR);
  });

  it("are exactly the counted number, all in the one bulb mesh of each ride", () => {
    for (const [group, scale] of [
      [full, 1],
      [low, LOW_TIER_SCALE],
    ] as const) {
      const wheel = mesh(group, rideMeshName("wheel", "bulbs"));
      expect(trianglesOf(wheel.geometry) / BULB_TRIANGLES, `wheel ${scale}`).toBe(
        wheelBulbCounts(scale).total,
      );
      const carousel = mesh(group, rideMeshName("carousel", "bulbs"));
      expect(trianglesOf(carousel.geometry) / BULB_TRIANGLES, `carousel ${scale}`).toBe(
        carouselBulbCounts(scale).total,
      );
      for (const bulbs of [wheel, carousel]) {
        expect(bulbs.material).toBeInstanceOf(MeshBasicMaterial);
        expect((bulbs.material as MeshBasicMaterial).name).toBe("glass");
      }
    }
  });

  it("are thinned on the low tier but never to nothing", () => {
    expect(wheelBulbCounts(LOW_TIER_SCALE).total).toBeLessThan(wheelBulbCounts(1).total);
    expect(carouselBulbCounts(LOW_TIER_SCALE).total).toBeLessThan(carouselBulbCounts(1).total);
    expect(wheelBulbCounts(LOW_TIER_SCALE).rimPerSide).toBeGreaterThanOrEqual(WHEEL.cabinCount);
    expect(carouselBulbCounts(LOW_TIER_SCALE).rim).toBeGreaterThanOrEqual(CAROUSEL.horseCount);
  });

  it("are one glass mesh each (the ship's too, one more call since stage 15F)", () => {
    const names: string[] = [];
    full.traverse((object) => {
      if (object instanceof Mesh && object.name.endsWith("bulbs")) names.push(object.name);
    });
    expect(names.sort()).toEqual(
      [
        LUNAPARK_NAMES.bulbs,
        rideMeshName("wheel", "bulbs"),
        rideMeshName("carousel", "bulbs"),
        rideMeshName("ship", "bulbs"),
      ].sort(),
    );
  });
});

describe("the ship's bulbs (stage 15F)", () => {
  const group = createLunapark(mats, 1, models);
  const lowGroup = createLunapark(mats, LOW_TIER_SCALE, models);

  it("are drawn with the glowing glass material, not the flat one, on every tier", () => {
    for (const g of [group, lowGroup]) {
      expect(mesh(g, rideMeshName("ship", "bulbs")).material).toBe(mats.glass);
      expect(mesh(g, rideMeshName("ship", "metal")).material).toBe(mats.metal);
    }
  });

  it("swing with the ship: they hang on its pivot, beside the hull, casting and receiving no shadow", () => {
    const pivot = group.getObjectByName(LUNAPARK_NAMES.pivot.ship);
    const lights = pivot?.getObjectByName(rideMeshName("ship", "bulbs"));
    expect(lights).toBeInstanceOf(Mesh);
    expect(lights?.parent).toBe(pivot);
    expect(pivot?.getObjectByName(rideMeshName("ship", "atlas"))).toBeDefined();
    const bulbs = mesh(group, rideMeshName("ship", "bulbs"));
    expect(bulbs.castShadow).toBe(false);
    expect(bulbs.receiveShadow).toBe(false);
  });

  it("are one bulb for each spot down its arms", () => {
    const count = shipBulbSpots().length;
    expect(trianglesOf(mesh(group, rideMeshName("ship", "bulbs")).geometry)).toBe(
      count * BULB_TRIANGLES,
    );
  });

  it("add one draw call, and the fun fair stays within its 25 with the shell", () => {
    const SHELL_CALLS = 2;
    const calls = [group, lowGroup].map((g) => {
      let meshes = 0;
      g.traverse((object) => {
        if (object instanceof Mesh) meshes += 1;
      });
      return meshes + SHELL_CALLS;
    });
    for (const total of calls) expect(total).toBeLessThanOrEqual(25);
  });
});

describe("the fun fair's solids", () => {
  // The wheel's lower part is closed because its cabins pass there: nothing stands on it.
  const solids = lunaparkObstacles().filter((o) => o.id !== "lunapark:wheel:lower");

  it("have one for each thing that stands on the ground", () => {
    const count = (kind: string) =>
      solids.filter((o) => o.id.startsWith(`lunapark:${kind}`)).length;
    expect(count("place")).toBe(FAIR_PLACES.length);
    expect(count("lantern")).toBe(LUNAPARK_LANTERNS.length);
    expect(count("bin")).toBe(LUNAPARK_BINS.length);
    // The ground under the track, the station and the two posts of its sign.
    expect(count("coaster")).toBe(4);
  });

  for (const [label, set] of [
    ["no model set", undefined],
    ["an empty model set", emptyModelSet()],
    ["the models", models],
  ] as const) {
    it(`have something drawn on every one of them with ${label}, so none is an invisible wall`, () => {
      const group = createLunapark(mats, 1, set);
      const points = standingVertices(group);
      const missing = solids.filter(
        // The hull and the carousel's platform are moving parts: they hang on their pivots.
        (o) => !/ship:hull|:carousel$/.test(o.id) && !isDrawnOn(points, o),
      );
      expect(missing.map((o) => o.id)).toEqual([]);
      if (set !== models) expect(group.getObjectByName(LUNAPARK_NAMES.atlas)).toBeUndefined();
    });
  }
});
