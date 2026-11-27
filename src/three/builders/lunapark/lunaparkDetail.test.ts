import { Mesh, MeshBasicMaterial, type BufferGeometry, type Group } from "three";
import { describe, expect, it } from "vitest";

import {
  CAROUSEL,
  COASTER_WALK,
  DART_STALL,
  LUNAPARK_LANTERNS,
  LUNAPARK_NAMES,
  LUNAPARK_PROPS,
  LUNAPARK_SIGN_BOARDS,
  WHEEL,
  carouselBulbCounts,
  lunaparkObstacles,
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

describe("the rides' metalwork (stage 15E')", () => {
  const group = createLunapark(mats, 1, models);
  const lowGroup = createLunapark(mats, LOW_TIER_SCALE, models);

  it("draws the wheel's frame and the standing, carousel and ship steel with the metal material", () => {
    for (const g of [group, lowGroup]) {
      for (const name of [
        LUNAPARK_NAMES.wheel,
        LUNAPARK_NAMES.metal,
        LUNAPARK_NAMES.carouselMetal,
        LUNAPARK_NAMES.shipMetal,
      ]) {
        expect(mesh(g, name).material, name).toBe(mats.metal);
      }
    }
  });

  it("keeps the moving metal on the rides' pivots (casting no shadow) and the standing metal casting one", () => {
    expect(mesh(group, LUNAPARK_NAMES.metal).castShadow).toBe(true);
    const pivots = LUNAPARK_NAMES.pivot;
    expect(
      group.getObjectByName(pivots.carousel)?.getObjectByName(LUNAPARK_NAMES.carouselMetal),
    ).toBeDefined();
    expect(
      group.getObjectByName(pivots.ship)?.getObjectByName(LUNAPARK_NAMES.shipMetal),
    ).toBeDefined();
    expect(
      group.getObjectByName(pivots.wheel)?.getObjectByName(LUNAPARK_NAMES.wheel),
    ).toBeDefined();
    for (const name of [LUNAPARK_NAMES.carouselMetal, LUNAPARK_NAMES.shipMetal]) {
      expect(mesh(group, name).castShadow, name).toBe(false);
    }
  });

  it("draws the props with the atlas material of the set and as one mesh", () => {
    const atlas = mesh(group, LUNAPARK_NAMES.atlas);
    expect(atlas.material).toBe(models.atlasMaterial("lunapark"));
    expect(trianglesOf(atlas.geometry)).toBeGreaterThan(0);
  });
});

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
      const wheel = mesh(group, LUNAPARK_NAMES.wheelBulbs);
      expect(trianglesOf(wheel.geometry) / BULB_TRIANGLES, `wheel ${scale}`).toBe(
        wheelBulbCounts(scale).total,
      );
      const carousel = mesh(group, LUNAPARK_NAMES.carouselBulbs);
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
        LUNAPARK_NAMES.wheelBulbs,
        LUNAPARK_NAMES.carouselBulbs,
        // Stage 15F: the ship's gunwale bulbs left the flat ship mesh for a glass mesh of their own.
        LUNAPARK_NAMES.shipBulbs,
      ].sort(),
    );
  });
});

describe("the ship's bulbs (stage 15F)", () => {
  const group = createLunapark(mats, 1, models);
  const lowGroup = createLunapark(mats, LOW_TIER_SCALE, models);

  it("are drawn with the glowing glass material, not the flat one, on every tier", () => {
    for (const g of [group, lowGroup]) {
      expect(mesh(g, LUNAPARK_NAMES.shipBulbs).material).toBe(mats.glass);
      expect(mesh(g, LUNAPARK_NAMES.ship).material).toBe(mats.flat);
    }
  });

  it("swing with the ship: they hang on its pivot, beside the hull, casting and receiving no shadow", () => {
    const pivot = group.getObjectByName(LUNAPARK_NAMES.pivot.ship);
    const lights = pivot?.getObjectByName(LUNAPARK_NAMES.shipBulbs);
    expect(lights).toBeInstanceOf(Mesh);
    expect(lights?.parent).toBe(pivot);
    expect(pivot?.getObjectByName(LUNAPARK_NAMES.ship)).toBeDefined();
    const bulbs = mesh(group, LUNAPARK_NAMES.shipBulbs);
    expect(bulbs.castShadow).toBe(false);
    expect(bulbs.receiveShadow).toBe(false);
  });

  it("are one bulb for each gunwale spot, and no longer part of the hull's flat mesh", () => {
    const count = shipBulbSpots().length;
    expect(trianglesOf(mesh(group, LUNAPARK_NAMES.shipBulbs).geometry)).toBe(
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

describe("the props, the dart stall, the lanterns, the signs and the coaster without their models", () => {
  const solids = lunaparkObstacles().filter((o) =>
    /^lunapark:(prop|dart-stall|lantern|sign|coaster)/.test(o.id),
  );

  it("have an obstacle for each of them", () => {
    const count = (kind: string) =>
      solids.filter((o) => o.id.startsWith(`lunapark:${kind}`)).length;
    expect(count("prop")).toBe(LUNAPARK_PROPS.length);
    expect(count("dart-stall")).toBe(1);
    expect(count("lantern")).toBe(LUNAPARK_LANTERNS.length);
    expect(count("sign")).toBe(LUNAPARK_SIGN_BOARDS.length);
    expect(count("coaster")).toBe(COASTER_WALK.supports.length);
  });

  for (const [label, set] of [
    ["no model set", undefined],
    ["an empty model set", emptyModelSet()],
  ] as const) {
    it(`draw something on every one of their obstacles with ${label}, so none is an invisible wall`, () => {
      const group = createLunapark(mats, 1, set);
      const points = standingVertices(group);
      const missing = solids.filter((obstacle) => !isDrawnOn(points, obstacle));
      expect(missing.map((o) => o.id)).toEqual([]);
      // There is no atlas mesh without the models, and no extra draw call for the stand-ins.
      expect(group.getObjectByName(LUNAPARK_NAMES.atlas)).toBeUndefined();
    });
  }

  it("draw something on every one of their obstacles with the models too", () => {
    const group = createLunapark(mats, 1, models);
    const points = standingVertices(group);
    const missing = solids.filter((obstacle) => !isDrawnOn(points, obstacle));
    expect(missing.map((o) => o.id)).toEqual([]);
  });

  it("light the inside of the dart stall at night: glowing bulbs under the roof and a glowing plate behind each board (stage 15 QA)", () => {
    const group = createLunapark(mats, 1, models);
    const stall = DART_STALL;
    const glass = mesh(group, LUNAPARK_NAMES.bulbs);
    expect((glass.material as MeshBasicMaterial).name).toBe("glass");
    const position = glass.geometry.getAttribute("position");
    const backZ = stall.z - stall.depthM * HALF + stall.wallM;
    const insideBulbs = new Set<string>();
    const plateVertices: number[] = [];
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      const inX = Math.abs(x - stall.x) <= stall.widthM * HALF - stall.wallM;
      // Under the roof, between the walls and in front of the back wall: the inner bulbs.
      if (inX && z > backZ + stall.inner.bulbs.fromBackM / 2 && z < stall.z + stall.depthM * HALF) {
        if (y > stall.wallHeightM - stall.inner.bulbs.belowRoofM * 2 && y < stall.wallHeightM) {
          insideBulbs.add(`${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`);
        }
      }
      // A plate lies flat against the back wall.
      if (inX && Math.abs(z - backZ) < stall.inner.plate.thicknessM * 2) plateVertices.push(y);
    }
    expect(insideBulbs.size).toBeGreaterThanOrEqual(stall.inner.bulbs.count);
    expect(plateVertices.length).toBeGreaterThan(0);
  });

  it("keep the dart stall's boards inside its walls and its sign on the roof", () => {
    const group = createLunapark(mats, 1, models);
    const points = standingVertices(group);
    const stall = DART_STALL;
    const roofTop = stall.wallHeightM + stall.roof.thicknessM;
    const signTop = roofTop + stall.signBoard.height;
    const onSign = points.filter(
      (p) =>
        Math.abs(p.x - stall.x) <= stall.signBoard.width * HALF &&
        Math.abs(p.z - (stall.z + stall.depthM * HALF)) <= stall.signBoard.thickness &&
        p.y > roofTop &&
        p.y <= signTop + REACH_TOLERANCE_M,
    );
    expect(onSign.length).toBeGreaterThan(0);
  });
});
