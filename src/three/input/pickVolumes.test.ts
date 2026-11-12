import { describe, expect, it } from "vitest";

import { HOUSE } from "@/config/builders";
import {
  CLICK_VOLUMES,
  deriveClickVolumes,
  houseClickHeightM,
  NAV_SOURCE,
  type ClickVolume,
} from "@/config/navigation";
import { FOUNTAIN, WORLD_HOUSE_LIST } from "@/config/world";

import { enterVolume, pickTarget, type PickResult } from "./pickVolumes";

const box: ClickVolume = {
  kind: "box",
  houseId: "cv",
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

describe("pickTarget", () => {
  const origin = { x: 0, y: 8, z: 30 };
  const ground = (result: PickResult | null) =>
    result?.kind === "ground" ? result.point : undefined;

  it("is the ground point when nothing stands in the way", () => {
    const point = ground(pickTarget(origin, { x: 0, y: -1, z: -1 }, 0, 300, [box, cylinder]));
    expect(point?.x).toBeCloseTo(0);
    expect(point?.z).toBeCloseTo(22);
  });

  it("names the house when the ray hits it before the ground (wall)", () => {
    const direction = { x: 0, y: -0.2, z: -1 };
    expect(pickTarget(origin, direction, 0, 300, [box])).toEqual({ kind: "house", houseId: "cv" });
    // Without the house the same ray meets the ground behind it.
    expect(ground(pickTarget(origin, direction, 0, 300, []))?.z).toBeCloseTo(-10);
  });

  it("names the house when the click is on the roof (a steep ray over the top)", () => {
    // Enters the top face (y = 6) well inside the footprint.
    const result = pickTarget({ x: 0, y: 30, z: 2.5 }, { x: 0, y: -1, z: -0.05 }, 0, 300, [box]);
    expect(result).toEqual({ kind: "house", houseId: "cv" });
  });

  it("names the house even when the ray never reaches the ground within range", () => {
    const result = pickTarget({ x: 0, y: 4, z: 20 }, { x: 0, y: 0, z: -1 }, 0, 300, [box]);
    expect(result).toEqual({ kind: "house", houseId: "cv" });
  });

  it("is null when there is neither ground nor volume", () => {
    expect(pickTarget(origin, { x: 0, y: 0.2, z: -1 }, 0, 300, [box])).toBeNull();
  });

  it("ignores volumes behind the ground hit", () => {
    const behind: ClickVolume = { ...box, rect: { ...box.rect, center: { x: 0, y: 0, z: 10 } } };
    const point = ground(pickTarget(origin, { x: 0, y: -1, z: -1 }, 0, 300, [behind]));
    expect(point?.z).toBeCloseTo(22);
  });

  it("puts a click on the fountain's top on the side that faces the camera", () => {
    // From the south (+z) straight over the top: the entry is on the top disc, 1 m behind the
    // centre line; the camera-facing side of the basin is the south edge, z = 2.
    const result = pickTarget({ x: 10, y: 12, z: 6 }, { x: 0, y: -1, z: -0.5 }, 0, 300, [cylinder]);
    const point = ground(result);
    expect(point?.x).toBeCloseTo(10);
    expect(point?.z).toBeCloseTo(2);
  });

  it("leaves a click on the fountain's side where it is", () => {
    const result = pickTarget({ x: 10, y: 1.5, z: 20 }, { x: 0, y: 0, z: -1 }, 0, 300, [cylinder]);
    const point = ground(result);
    expect(point?.x).toBeCloseTo(10);
    expect(point?.z).toBeCloseTo(2);
  });

  it("keeps the entry point for a ray that runs straight down (no ground track)", () => {
    const result = pickTarget({ x: 10.5, y: 12, z: 0.5 }, { x: 0, y: -1, z: 0 }, 0, 300, [
      cylinder,
    ]);
    const point = ground(result);
    expect(point?.x).toBeCloseTo(10.5);
    expect(point?.z).toBeCloseTo(0.5);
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

  it("carry the house id and are as tall as the house's walls plus its roof", () => {
    for (const volume of CLICK_VOLUMES) {
      if (volume.kind !== "box") continue;
      expect(volume.rect.id).toBe(`house:${volume.houseId}`);
      expect(volume.heightM).toBe(houseClickHeightM(volume.houseId));
      // At least the walls of one storey plus a roof; the old fixed 9 m was far above most houses.
      expect(volume.heightM).toBeGreaterThan(HOUSE.storeyHeight);
    }
    // A one-storey house is lower than a two-storey one.
    expect(houseClickHeightM("contact")).toBeLessThan(houseClickHeightM("cv"));
  });

  it("ignores everything that is not a house or the fountain", () => {
    expect(deriveClickVolumes({ ...NAV_SOURCE, base: [] })).toEqual([]);
  });
});

describe("pickTarget: seats and animals (stage 11)", () => {
  const swing: ClickVolume = {
    kind: "cylinder",
    heightM: 2,
    circle: { kind: "circle", id: "swing:0", center: { x: 0, y: 0, z: 0 }, radius: 0.5 },
    target: { kind: "seat", seatId: "swing:0" },
  };

  it("names the target when the ray meets its volume, with the ground point on the camera side", () => {
    const result = pickTarget({ x: 0, y: 1, z: 10 }, { x: 0, y: 0, z: -1 }, 0, 300, [swing]);
    expect(result?.kind).toBe("target");
    if (result?.kind !== "target") return;
    expect(result.target).toEqual({ kind: "seat", seatId: "swing:0" });
    expect(result.point.z).toBeGreaterThan(0);
  });

  it("a cylinder without a target (the fountain) still means the ground", () => {
    const result = pickTarget({ x: 10, y: 1, z: 10 }, { x: 0, y: 0, z: -1 }, 0, 300, [cylinder]);
    expect(result?.kind).toBe("ground");
  });
});
