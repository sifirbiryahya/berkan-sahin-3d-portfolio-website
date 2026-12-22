import { describe, expect, it } from "vitest";

import { distanceToBox } from "@/config/districts";

import { districtViewFor, districtVisible } from "./districtVisibility";

const BOX = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };
const VIEW = { hideBeyondM: 100, hysteresisM: 10, detailBeyondM: 50 };

/** The fine detail's limits seen from the reference camera at (x, z). */
const detailAt = (x: number, z: number) => ({
  eye: { x, z },
  beyondM: VIEW.detailBeyondM,
  hysteresisM: VIEW.hysteresisM,
});

describe("district visibility (docs/adr/0019)", () => {
  it("measures the distance to the box's edge, 0 inside", () => {
    expect(distanceToBox(BOX, 5, 5)).toBe(0);
    expect(distanceToBox(BOX, 13, 14)).toBe(5);
  });

  it("hides a district beyond the limit and shows it again only well inside it", () => {
    expect(districtVisible(BOX, 5, 105, true, VIEW)).toBe(true);
    expect(districtVisible(BOX, 5, 111, true, VIEW)).toBe(false);
    expect(districtVisible(BOX, 5, 105, false, VIEW)).toBe(false);
    expect(districtVisible(BOX, 5, 99, false, VIEW)).toBe(true);
  });
});

describe("districtViewFor", () => {
  it("grows every limit with the screen's fit scale", () => {
    const view = { hideBeyondM: 140, hysteresisM: 10 };
    const out = { hideBeyondM: 0, hysteresisM: 0 };
    expect(districtViewFor(1, out, view)).toEqual(view);
    expect(districtViewFor(4, out, view)).toEqual({
      hideBeyondM: 560,
      hysteresisM: 40,
    });
  });
});

describe("updateDistrictVisibility", () => {
  it("reports a district that came back into view (the static shadow is drawn again)", async () => {
    const { Group } = await import("three");
    const { DISTRICTS } = await import("@/config/districts");
    const { updateDistrictVisibility } = await import("./districtVisibility");
    const park = new Group();
    const groups = new Map([["park" as const, park]]);
    const { minX, minZ } = DISTRICTS.park.bounds;
    expect(
      updateDistrictVisibility(groups, minX, minZ - 500, VIEW, detailAt(minX, minZ - 500)),
    ).toBe(false);
    expect(park.visible).toBe(false);
    expect(updateDistrictVisibility(groups, minX, minZ, VIEW, detailAt(minX, minZ))).toBe(true);
    expect(park.visible).toBe(true);
    expect(updateDistrictVisibility(groups, minX, minZ, VIEW, detailAt(minX, minZ))).toBe(false);
  });

  it("hides a district's fine detail from nearer than the district, without a shadow redraw", async () => {
    const { Group, Mesh } = await import("three");
    const { DISTRICTS } = await import("@/config/districts");
    const { DISTRICT_DETAIL_FLAG } = await import("@/three/builders/contract");
    const { updateDistrictVisibility } = await import("./districtVisibility");
    const garden = new Group();
    const petals = new Mesh();
    petals.userData[DISTRICT_DETAIL_FLAG] = true;
    const paths = new Mesh();
    garden.add(petals, paths);
    const groups = new Map([["garden" as const, garden]]);
    const { minX, minZ } = DISTRICTS.garden.bounds;
    // Between the two limits: the district is drawn, its flowers are not.
    expect(updateDistrictVisibility(groups, minX - 70, minZ, VIEW, detailAt(minX - 70, minZ))).toBe(
      false,
    );
    expect(garden.visible).toBe(true);
    expect(petals.visible).toBe(false);
    expect(paths.visible).toBe(true);
    // A phone's camera is as far away, but the reference camera is near: the flowers are drawn.
    updateDistrictVisibility(groups, minX - 70, minZ, VIEW, detailAt(minX - 10, minZ));
    expect(petals.visible).toBe(true);
    updateDistrictVisibility(groups, minX - 70, minZ, VIEW, detailAt(minX - 70, minZ));
    // Back near: the flowers again, and no shadow redraw asked for them.
    expect(updateDistrictVisibility(groups, minX - 30, minZ, VIEW, detailAt(minX - 30, minZ))).toBe(
      false,
    );
    expect(petals.visible).toBe(true);
  });
});
