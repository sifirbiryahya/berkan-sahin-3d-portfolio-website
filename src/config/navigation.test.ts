import { describe, expect, it } from "vitest";

import { groundDistance } from "@/lib/geometry";

import {
  NAV,
  NAV_OBSTACLES,
  NAV_SOURCE,
  WALK_AREA,
  WALK_BOUNDS,
  deriveNavObstacles,
  deriveWalkArea,
  walkBounds,
  type NavSource,
} from "./navigation";
import {
  ALL_LANTERNS,
  ALL_PLANTERS,
  BARRELS,
  BENCHES,
  BUSHES,
  CRATE_STACKS,
  CRATES,
  FLOWER_BEDS,
  FLOWER_BUSHES,
  SACKS,
  STALLS,
  TREE,
  TREES,
  WELLS,
} from "./props";
import { PIER } from "./scenery";
import { COAST_X, FOUNTAIN, PLAZA, WORLD_HOUSE_LIST } from "./world";

function find(id: string) {
  return NAV_OBSTACLES.find((obstacle) => obstacle.id === id);
}

describe("walk area", () => {
  it("is a disc around the plaza, cut off short of the quay", () => {
    expect(WALK_AREA.center).toEqual(PLAZA.center);
    expect(WALK_AREA.radius).toBe(PLAZA.radius + NAV.walkMarginM);
    expect(WALK_AREA.maxX).toBe(COAST_X - NAV.shoreMarginM);
  });

  it("follows the layout it is derived from", () => {
    const area = deriveWalkArea({ center: { x: 3, y: 0, z: -4 }, radius: 10 }, 50, {
      walkMarginM: 1,
      shoreMarginM: 5,
    });
    expect(area).toEqual({ center: { x: 3, y: 0, z: -4 }, radius: 11, maxX: 45 });
  });

  it("has bounds that hold the disc, with the sea side cut at maxX", () => {
    expect(WALK_BOUNDS).toEqual({
      minX: -WALK_AREA.radius,
      maxX: WALK_AREA.maxX,
      minZ: -WALK_AREA.radius,
      maxZ: WALK_AREA.radius,
    });
    const inland = walkBounds({ center: { x: 0, y: 0, z: 0 }, radius: 5, maxX: 100 });
    expect(inland.maxX).toBe(5);
  });
});

describe("obstacles derived from the world layout", () => {
  it("has one rectangle per house with the house's own placement and footprint", () => {
    for (const house of WORLD_HOUSE_LIST) {
      expect(find(`house:${house.id}`)).toEqual({
        kind: "rect",
        id: `house:${house.id}`,
        center: house.position,
        yawDeg: house.yawDeg,
        width: house.footprint.width,
        depth: house.footprint.depth,
      });
    }
  });

  it("has the fountain with its keep-out radius", () => {
    expect(find("fountain")).toMatchObject({
      kind: "circle",
      center: FOUNTAIN.position,
      radius: FOUNTAIN.keepOutRadius,
    });
  });

  it("has the pier deck covering the pier's own extent", () => {
    expect(find("pier")).toEqual({
      kind: "rect",
      id: "pier",
      center: { x: (PIER.startX + PIER.endX) / 2, y: 0, z: PIER.z },
      yawDeg: 0,
      width: PIER.endX - PIER.startX,
      depth: PIER.width,
    });
    // The pier starts on land, a little before the walk area ends.
    expect(PIER.startX).toBeLessThan(WALK_AREA.maxX + NAV.shoreMarginM);
  });

  it("has a circle for every tree trunk, bush, planter, lantern, crate, crate stack, barrel, bench, stall, well, flower bed and sack, scaled with the tree", () => {
    const spots =
      TREES.round.length +
      TREES.cypress.length +
      TREES.pine.length +
      ALL_PLANTERS.length +
      ALL_LANTERNS.length +
      BUSHES.length +
      FLOWER_BUSHES.length +
      BARRELS.length +
      CRATES.length +
      BENCHES.length +
      STALLS.length +
      CRATE_STACKS.length +
      WELLS.length +
      FLOWER_BEDS.length +
      SACKS.length;
    const circles = NAV_OBSTACLES.filter((obstacle) => obstacle.kind === "circle");
    expect(circles).toHaveLength(spots + 1); // + the fountain
    const bigTree = TREES.round.find((spot) => (spot.scale ?? 1) > 1);
    const index = TREES.round.findIndex((spot) => spot === bigTree);
    expect(find(`tree-round:${index}`)).toMatchObject({
      radius: TREE.trunk.radiusBottom * (bigTree?.scale ?? 1),
    });
  });

  it("follows a moved house, a moved prop and a changed pier (nothing is typed in)", () => {
    const [house] = NAV_SOURCE.base.filter((obstacle) => obstacle.id === "house:cv");
    if (house?.kind !== "rect") throw new Error("expected the cv house to be a rectangle");
    const moved: NavSource = {
      base: NAV_SOURCE.base.map((obstacle) =>
        obstacle.id === "house:cv"
          ? { ...house, center: { ...house.center, x: -9, z: 4 } }
          : obstacle,
      ),
      pier: { ...PIER, z: 12 },
      props: [{ kind: "rock", spots: [{ x: 1, z: 2, scale: 3 }], radiusM: 0.5, scaled: true }],
    };
    const derived = deriveNavObstacles(moved);
    expect(derived.find((obstacle) => obstacle.id === "house:cv")?.center).toEqual({
      x: -9,
      y: 0,
      z: 4,
    });
    expect(derived.find((obstacle) => obstacle.id === "pier")?.center.z).toBe(12);
    expect(derived.find((obstacle) => obstacle.id === "rock:0")).toMatchObject({
      center: { x: 1, z: 2 },
      radius: 1.5,
    });
    expect(derived.some((obstacle) => obstacle.id === "tree-round:0")).toBe(false);
  });

  it("keeps every house inside the walk area and the fountain at the centre", () => {
    for (const house of WORLD_HOUSE_LIST) {
      expect(groundDistance(house.position, WALK_AREA.center)).toBeLessThan(WALK_AREA.radius);
    }
  });
});
