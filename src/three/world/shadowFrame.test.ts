import { describe, expect, it } from "vitest";

import { DISTRICTS, mainGate } from "@/config/districts";
import { LIGHTING } from "@/config/lighting";
import { SPAWN_POINT } from "@/config/world";

import { shadowFrameOf, shadowRegionAt } from "./shadowFrame";

describe("the region the static shadow is drawn over (docs/adr/0019)", () => {
  it("is the square on the square and an open district inside it", () => {
    expect(shadowRegionAt(SPAWN_POINT, "park")).toBe("plaza");
    expect(shadowRegionAt(mainGate(DISTRICTS.park).approach, "plaza")).toBe("park");
  });

  it("keeps the last region on a path between them", () => {
    const onPromenade = { x: -50, z: 44 };
    expect(shadowRegionAt(onPromenade, "plaza")).toBe("plaza");
    expect(shadowRegionAt(onPromenade, "park")).toBe("park");
  });

  it("ignores a reserved district", () => {
    expect(shadowRegionAt(mainGate(DISTRICTS.lunapark).approach, "plaza")).toBe("plaza");
  });

  it("frames the square as before and a district round its middle", () => {
    expect(shadowFrameOf("plaza")).toEqual({
      center: { x: 0, z: 0 },
      extent: LIGHTING.shadow.extent,
    });
    const { minX, maxX, minZ, maxZ } = DISTRICTS.park.bounds;
    const park = shadowFrameOf("park");
    expect(park.center).toEqual({ x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 });
    expect(park.extent).toBeGreaterThan(Math.max(maxX - minX, maxZ - minZ) / 2);
  });
});
