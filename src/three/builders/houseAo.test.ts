import { type Group, type Mesh } from "three";
import { describe, expect, it } from "vitest";

import { AO, HOUSE, HOUSE_VARIANTS } from "@/config/builders";
import { FOUNTAIN, PLAZA, WORLD_HOUSE_LIST } from "@/config/world";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { createGround, groundAo } from "./createGround";
import { createHouse } from "./createHouse";
import { houseAoLevels, houseFootAo, houseWallAo, type HouseAoSpec } from "./parts/houseAo";

const mats = createFlatMaterialSet();
const STOREY = HOUSE.storeyHeight;
const FRONT = { x: 0, y: 0, z: 1 };
const SIDE = { x: 1, y: 0, z: 0 };

const gableSpec: HouseAoSpec = {
  wallTop: STOREY * 2,
  storeyHeight: STOREY,
  depth: 6,
  overhang: 0.35,
  roofKind: "gable",
  ridgeAxis: "z",
};

describe("houseWallAo", () => {
  it("is darkest at the foot and open from about a metre up", () => {
    const flat = { ...gableSpec, overhang: 0 };
    const foot = houseWallAo({ x: 0, y: 0, z: 3 }, FRONT, flat);
    const half = houseWallAo({ x: 0, y: AO.house.foot.radius / 2, z: 3 }, FRONT, flat);
    const open = houseWallAo({ x: 0, y: AO.house.foot.radius + 0.3, z: 3 }, FRONT, flat);
    expect(foot).toBeCloseTo(1 - AO.house.foot.strength);
    expect(half).toBeGreaterThan(foot);
    expect(half).toBeLessThan(open);
    expect(open).toBe(1);
  });

  it("darkens the side walls under the eaves of a gable roof, not its gable end", () => {
    const top = gableSpec.wallTop;
    expect(houseWallAo({ x: 2, y: top, z: 0 }, SIDE, gableSpec)).toBeCloseTo(
      1 - AO.house.eave.strength,
    );
    expect(houseWallAo({ x: 2, y: top - 2, z: 0 }, SIDE, gableSpec)).toBe(1);
    expect(houseWallAo({ x: 0, y: top, z: 3 }, FRONT, gableSpec)).toBe(1);
    // A side-gable roof (ridge along x) is the other way round.
    const sideGable = { ...gableSpec, ridgeAxis: "x" } as const;
    expect(houseWallAo({ x: 0, y: top, z: 3 }, FRONT, sideGable)).toBeCloseTo(
      1 - AO.house.eave.strength,
    );
    expect(houseWallAo({ x: 2, y: top, z: 0 }, SIDE, sideGable)).toBe(1);
  });

  it("darkens every wall of a hip roof under its eaves, and nothing above the wall top", () => {
    const hip = { ...gableSpec, roofKind: "hip", ridgeAxis: "x" } as const;
    for (const normal of [FRONT, SIDE]) {
      expect(houseWallAo({ x: 1, y: hip.wallTop, z: 1 }, normal, hip)).toBeLessThan(1);
    }
    expect(houseWallAo({ x: 1, y: hip.wallTop + 1, z: 1 }, FRONT, hip)).toBe(1);
  });

  it("darkens the ground floor front under an overhanging upper floor, only when there is one", () => {
    const under = { x: 0, y: STOREY, z: gableSpec.depth / 2 };
    expect(houseWallAo(under, FRONT, gableSpec)).toBeCloseTo(1 - AO.house.jetty.strength);
    expect(houseWallAo(under, FRONT, { ...gableSpec, overhang: 0 })).toBe(1);
    // The upper wall leans out past the front plane: it is not under the overhang.
    const upper = { ...under, z: gableSpec.depth / 2 + gableSpec.overhang };
    expect(houseWallAo(upper, FRONT, gableSpec)).toBe(1);
  });

  it("houseFootAo only cares about the height", () => {
    expect(houseFootAo({ x: 9, y: 0, z: 9 })).toBeCloseTo(1 - AO.house.foot.strength);
    expect(houseFootAo({ x: 0, y: 5, z: 0 })).toBe(1);
  });

  it("asks for cut planes at the foot, under the eaves and (with a jetty) under the upper floor", () => {
    const steps = AO.house.sliceSteps.length;
    expect(houseAoLevels({ ...gableSpec, overhang: 0 })).toHaveLength(steps * 2);
    const levels = houseAoLevels(gableSpec);
    expect(levels).toHaveLength(steps * 3);
    expect(levels.every((level) => level > 0 && level < gableSpec.wallTop)).toBe(true);
  });
});

describe("houses with baked occlusion", () => {
  for (const house of WORLD_HOUSE_LIST) {
    it(`${house.id}: the foot of the plaster walls is darker than higher up`, () => {
      const group: Group = createHouse(
        { id: house.id, footprint: house.footprint, ...HOUSE_VARIANTS[house.id] },
        mats,
      );
      const walls = group.getObjectByName("walls") as Mesh;
      const position = walls.geometry.getAttribute("position");
      const color = walls.geometry.getAttribute("color");
      let foot = Infinity;
      let higher = 0;
      for (let i = 0; i < position.count; i += 1) {
        const y = position.getY(i);
        if (Math.abs(y) < 1e-6) foot = Math.min(foot, color.getX(i));
        if (y > AO.house.foot.radius && y < STOREY) higher = Math.max(higher, color.getX(i));
      }
      expect(foot).toBeLessThan(Infinity);
      expect(foot).toBeLessThan(higher);
    });
  }
});

describe("groundAo", () => {
  it("is 1 far from anything and outside the cobbled disc", () => {
    expect(groundAo(PLAZA.radius + 5, 0)).toBe(1);
    expect(groundAo(-100, -100)).toBe(1);
  });

  it("darkens the ground around the fountain basin and fades with distance", () => {
    const basin = FOUNTAIN.basinRadius + 0.5;
    const near = groundAo(basin + 0.2, 0);
    const further = groundAo(basin + AO.ground.fountain.radius * 0.6, 0);
    expect(near).toBeLessThan(further);
    expect(near).toBeLessThan(1 - AO.ground.fountain.strength / 2);
  });

  it("darkens the ground next to every house", () => {
    for (const house of WORLD_HOUSE_LIST) {
      const { x, z } = house.doorApproachPoint;
      expect(groundAo(x, z)).toBeLessThan(1);
      expect(groundAo(house.position.x, house.position.z)).toBeLessThan(0.7);
    }
  });

  it("the ground mesh carries it into its vertex colours", () => {
    const ground = createGround(mats);
    const plaza = ground.getObjectByName("plaza") as Mesh;
    const position = plaza.geometry.getAttribute("position");
    const color = plaza.geometry.getAttribute("color");
    // Near the fountain the vertices are darker than a free spot of the plaza.
    let nearFountain = Infinity;
    let free = 0;
    for (let i = 0; i < position.count; i += 1) {
      const radius = Math.hypot(position.getX(i), position.getZ(i));
      if (radius > 3 && radius < 3.6) nearFountain = Math.min(nearFountain, color.getX(i));
      if (radius > 9 && radius < 10 && position.getZ(i) > 4) free = Math.max(free, color.getX(i));
    }
    expect(nearFountain).toBeLessThan(free);
  });
});
