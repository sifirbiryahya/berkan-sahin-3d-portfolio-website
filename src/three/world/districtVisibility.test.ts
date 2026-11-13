import { describe, expect, it } from "vitest";

import { distanceToBox } from "@/config/districts";

import { districtVisible } from "./districtVisibility";

const BOX = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };
const VIEW = { hideBeyondM: 100, hysteresisM: 10 };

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

describe("updateDistrictVisibility", () => {
  it("reports a district that came back into view (the static shadow is drawn again)", async () => {
    const { Group } = await import("three");
    const { DISTRICTS } = await import("@/config/districts");
    const { updateDistrictVisibility } = await import("./districtVisibility");
    const park = new Group();
    const groups = new Map([["park" as const, park]]);
    const { minX, minZ } = DISTRICTS.park.bounds;
    expect(updateDistrictVisibility(groups, minX, minZ - 500, VIEW)).toBe(false);
    expect(park.visible).toBe(false);
    expect(updateDistrictVisibility(groups, minX, minZ, VIEW)).toBe(true);
    expect(park.visible).toBe(true);
    expect(updateDistrictVisibility(groups, minX, minZ, VIEW)).toBe(false);
  });
});
