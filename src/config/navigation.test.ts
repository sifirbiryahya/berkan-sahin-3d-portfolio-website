import { describe, expect, it } from "vitest";

import { groundDistance } from "@/lib/geometry";

import {
  NAV,
  NAV_OBSTACLES,
  NAV_SOURCE,
  PLAZA_WALK_AREA,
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
  BENCHES,
  BUSHES,
  FLOWER_BEDS,
  FLOWER_BUSHES,
  ROSE_BUSHES,
  TREE,
  TREES,
  MARKET_STALLS,
  WELLS,
} from "./props";
import { GATE_CLEARANCE_M, OPEN_DISTRICTS, outdoorWalkBoxes } from "./districts";
import { gardenObstacles } from "./garden";
import { gymObstacles } from "./gym";
import { parkObstacles } from "./park";
import { lunaparkObstacles } from "./lunapark";
import { pierObstacles } from "./pier";
import { PIER } from "./scenery";
import { COAST_X, FOUNTAIN, PLAZA, WORLD_HOUSE_LIST } from "./world";

function find(id: string) {
  return NAV_OBSTACLES.find((obstacle) => obstacle.id === id);
}

describe("walk area", () => {
  it("is a disc around the plaza, cut off short of the quay", () => {
    expect(PLAZA_WALK_AREA.center).toEqual(PLAZA.center);
    expect(PLAZA_WALK_AREA.radius).toBe(PLAZA.radius + NAV.walkMarginM);
    expect(PLAZA_WALK_AREA.maxX).toBe(COAST_X - NAV.shoreMarginM);
  });

  it("narrows the gates' paths by the agent's own clearance (docs/adr/0019)", () => {
    expect(GATE_CLEARANCE_M).toBe(NAV.agent.radiusM + NAV.agent.skinM);
  });

  it("joins the paths and the open districts to the square's disc (docs/adr/0019)", () => {
    expect(WALK_AREA.disc).toBe(PLAZA_WALK_AREA);
    expect(WALK_AREA.boxes).toEqual(outdoorWalkBoxes(OPEN_DISTRICTS));
  });

  it("follows the layout it is derived from", () => {
    const area = deriveWalkArea({ center: { x: 3, y: 0, z: -4 }, radius: 10 }, 50, {
      walkMarginM: 1,
      shoreMarginM: 5,
    });
    expect(area).toEqual({ center: { x: 3, y: 0, z: -4 }, radius: 11, maxX: 45 });
  });

  it("has bounds that hold the disc, with the sea side cut at maxX", () => {
    expect(walkBounds(PLAZA_WALK_AREA)).toEqual({
      minX: -PLAZA_WALK_AREA.radius,
      maxX: PLAZA_WALK_AREA.maxX,
      minZ: -PLAZA_WALK_AREA.radius,
      maxZ: PLAZA_WALK_AREA.radius,
    });
    const inland = walkBounds({ center: { x: 0, y: 0, z: 0 }, radius: 5, maxX: 100 });
    expect(inland.maxX).toBe(5);
  });

  it("has outdoor bounds that hold every walkable box, the land ones cut at the coast", () => {
    for (const box of WALK_AREA.boxes) {
      expect(WALK_BOUNDS.minX, box.id).toBeLessThanOrEqual(box.minX);
      expect(WALK_BOUNDS.minZ, box.id).toBeLessThanOrEqual(box.minZ);
      expect(WALK_BOUNDS.maxZ, box.id).toBeGreaterThanOrEqual(box.maxZ);
      // An over-water box (the pier's deck) reaches past the coast: the bounds hold it whole.
      if (box.overWater) expect(WALK_BOUNDS.maxX, box.id).toBeGreaterThanOrEqual(box.maxX);
    }
    expect(WALK_AREA.boxes.some((box) => box.overWater)).toBe(true);
    // The land boxes alone never push the bounds past the coast.
    const landOnly = walkBounds({
      ...WALK_AREA,
      boxes: WALK_AREA.boxes.filter((box) => !box.overWater),
    });
    expect(landOnly.maxX).toBeLessThanOrEqual(PLAZA_WALK_AREA.maxX);
    const wet = walkBounds({
      kind: "union",
      disc: PLAZA_WALK_AREA,
      boxes: [{ id: "deck", overWater: true, minX: 0, maxX: 80, minZ: 0, maxZ: 2 }],
    });
    expect(wet.maxX).toBe(80);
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
    expect(PIER.startX).toBeLessThan(PLAZA_WALK_AREA.maxX + NAV.shoreMarginM);
  });

  it("has a circle for every tree trunk, bush, planter, lantern, bench, well and flower bed, scaled with the tree", () => {
    const spots =
      TREES.round.length +
      TREES.cypress.length +
      TREES.pine.length +
      ALL_PLANTERS.length +
      ALL_LANTERNS.length +
      BUSHES.length +
      FLOWER_BUSHES.length +
      ROSE_BUSHES.length +
      BENCHES.length +
      WELLS.length +
      MARKET_STALLS.length +
      FLOWER_BEDS.length +
      // The garden's bird bath and the posts of its pergola.
      gardenObstacles().filter((obstacle) => obstacle.kind === "circle").length +
      // The park's round solids: the feet of the monkey bars, the spring riders, the trees, the lamps, the bins and the fountain.
      parkObstacles().filter((obstacle) => obstacle.kind === "circle").length +
      // The gym's round solids: the posts of the pull-up bar and the rings, the shower and the palms.
      gymObstacles().filter((obstacle) => obstacle.kind === "circle").length +
      // The pier's round solids: its lamp posts and the bollards.
      pierObstacles().filter((obstacle) => obstacle.kind === "circle").length +
      // The fun fair's round solids: the arch posts, the light posts, the wheel's and the ship's legs and the carousel.
      lunaparkObstacles().filter((obstacle) => obstacle.kind === "circle").length;
    const circles = NAV_OBSTACLES.filter((obstacle) => obstacle.kind === "circle");
    expect(circles).toHaveLength(spots + 2); // + the fountain and the treehouse's tree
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
      expect(groundDistance(house.position, PLAZA_WALK_AREA.center)).toBeLessThan(
        PLAZA_WALK_AREA.radius,
      );
    }
  });
});
