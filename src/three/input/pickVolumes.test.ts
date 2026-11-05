import { describe, expect, it } from "vitest";

import {
  CLICK_VOLUMES,
  deriveClickVolumes,
  NAV_SOURCE,
  type ClickVolume,
} from "@/config/navigation";
import { FOUNTAIN, WORLD_HOUSE_LIST } from "@/config/world";

import { enterVolume, pickGroundTarget } from "./pickVolumes";

const box: ClickVolume = {
  kind: "box",
  heightM: 6,
  rect: {
    kind: "rect",
    id: "house:t",
    center: { x: 0, y: 0, z: 0 },
    yawDeg: 0,
    width: 8,
    depth: 4,
  },
};
const cylinder: ClickVolume = {
  kind: "cylinder",
  heightM: 3,
  circle: { kind: "circle", id: "fountain", center: { x: 10, y: 0, z: 0 }, radius: 2 },
};

describe("enterVolume: boxes", () => {
  it("enters the front wall of a house when the ray comes from the south", () => {
    // z runs 18 m to the wall at z = 2; the ray has fallen 3.6 m by then, still above the floor.
    const t = enterVolume({ x: 0, y: 4, z: 20 }, { x: 0, y: -0.2, z: -1 }, box);
    expect(t).toBeCloseTo(18);
  });

  it("enters through the top when the ray comes down steeply over the roof line", () => {
    const origin = { x: 0, y: 20, z: 2.5 };
    const direction = { x: 0, y: -1, z: -0.1 };
    const t = enterVolume(origin, direction, box);
    expect(t).not.toBeNull();
    expect(origin.y + direction.y * (t ?? 0)).toBeCloseTo(6);
  });

  it("misses beside, above and behind the box", () => {
    expect(enterVolume({ x: 20, y: 4, z: 20 }, { x: 0, y: -0.1, z: -1 }, box)).toBeNull();
    expect(enterVolume({ x: 0, y: 4, z: 20 }, { x: 0, y: 0.5, z: -1 }, box)).toBeNull();
    expect(enterVolume({ x: 0, y: 4, z: -20 }, { x: 0, y: -0.1, z: -1 }, box)).toBeNull();
  });

  it("handles a level ray (parallel to the floor) inside and outside the slab", () => {
    expect(enterVolume({ x: 0, y: 3, z: 20 }, { x: 0, y: 0, z: -1 }, box)).toBeCloseTo(18);
    expect(enterVolume({ x: 0, y: 9, z: 20 }, { x: 0, y: 0, z: -1 }, box)).toBeNull();
  });

  it("follows the box's turn", () => {
    const turned: ClickVolume = { ...box, rect: { ...box.rect, yawDeg: 90 } };
    // Turned a quarter: 4 wide along x, 8 deep along z -> its front is at z = +4.
    expect(enterVolume({ x: 0, y: 3, z: 20 }, { x: 0, y: 0, z: -1 }, turned)).toBeCloseTo(16);
  });
});

describe("enterVolume: cylinders", () => {
  it("enters the side, and the top from above", () => {
    expect(enterVolume({ x: 10, y: 1, z: 20 }, { x: 0, y: 0, z: -1 }, cylinder)).toBeCloseTo(18);
    const t = enterVolume({ x: 10, y: 10, z: 1 }, { x: 0, y: -1, z: 0 }, cylinder);
    expect(t).toBeCloseTo(7);
  });

  it("misses over the top, beside and from a ray looking away", () => {
    expect(enterVolume({ x: 10, y: 5, z: 20 }, { x: 0, y: 0, z: -1 }, cylinder)).toBeNull();
    expect(enterVolume({ x: 14, y: 1, z: 20 }, { x: 0, y: 0, z: -1 }, cylinder)).toBeNull();
    expect(enterVolume({ x: 10, y: 1, z: 20 }, { x: 0, y: 0, z: 1 }, cylinder)).toBeNull();
    expect(enterVolume({ x: 20, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, cylinder)).toBeNull();
  });
});

describe("pickGroundTarget", () => {
  const origin = { x: 0, y: 8, z: 30 };

  it("is the ground point when nothing stands in the way", () => {
    const point = pickGroundTarget(origin, { x: 0, y: -1, z: -1 }, 0, 300, [box, cylinder]);
    expect(point?.x).toBeCloseTo(0);
    expect(point?.z).toBeCloseTo(22);
  });

  it("is the point on the building's wall when the ray hits the house first", () => {
    // Along this ray the ground meets z = -2... behind the house; the house front is z = +2.
    const direction = { x: 0, y: -0.2, z: -1 };
    const point = pickGroundTarget(origin, direction, 0, 300, [box]);
    const ground = pickGroundTarget(origin, direction, 0, 300, []);
    expect(ground?.z).toBeCloseTo(-10);
    expect(point?.z).toBeCloseTo(2);
  });

  it("returns the volume hit even when the ray never reaches the ground within range", () => {
    const point = pickGroundTarget({ x: 0, y: 4, z: 20 }, { x: 0, y: 0, z: -1 }, 0, 300, [box]);
    expect(point?.z).toBeCloseTo(2);
  });

  it("is null when there is neither ground nor volume", () => {
    expect(pickGroundTarget(origin, { x: 0, y: 0.2, z: -1 }, 0, 300, [box])).toBeNull();
  });

  it("ignores volumes behind the ground hit", () => {
    const point = pickGroundTarget(origin, { x: 0, y: -1, z: -1 }, 0, 300, [
      { ...box, rect: { ...box.rect, center: { x: 0, y: 0, z: 10 } } },
    ]);
    expect(point?.z).toBeCloseTo(22);
  });
});

describe("the real click volumes", () => {
  it("come from the houses and the fountain of the layout", () => {
    expect(CLICK_VOLUMES).toHaveLength(WORLD_HOUSE_LIST.length + 1);
    const boxes = CLICK_VOLUMES.filter((volume) => volume.kind === "box");
    expect(boxes.map((volume) => volume.rect.center)).toEqual(
      WORLD_HOUSE_LIST.map((house) => house.position),
    );
    const fountain = CLICK_VOLUMES.find((volume) => volume.kind === "cylinder");
    expect(fountain?.circle.center).toEqual(FOUNTAIN.position);
    expect(fountain?.circle.radius).toBe(FOUNTAIN.basinRadius);
  });

  it("ignores everything that is not a house or the fountain", () => {
    expect(deriveClickVolumes({ ...NAV_SOURCE, base: [] })).toEqual([]);
  });
});
