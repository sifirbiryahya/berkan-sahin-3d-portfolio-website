import { Color } from "three";
import { describe, expect, it } from "vitest";

import { MATERIAL_GAIN } from "@/config/builders";

import { createFlatMaterialSet } from "../materials/createMaterialSet";
import { applyNightSurfaces, nightSurfaceColor } from "./nightSurfaces";

const WHITE = 0xffffff;
const HALF = 0.5;

describe("the night colour of the sand and the planks", () => {
  it("is the day colour by day", () => {
    const sand = nightSurfaceColor("sand", 0, new Color());
    expect([sand.r, sand.g, sand.b]).toEqual([1, 1, 1]);
    const planks = nightSurfaceColor("planks", 0, new Color());
    expect(planks.r).toBeCloseTo(MATERIAL_GAIN.planks);
    expect(planks.g).toBeCloseTo(MATERIAL_GAIN.planks);
  });

  it("makes the sand cooler and its blue brighter at night: blue ahead of red", () => {
    const sand = nightSurfaceColor("sand", 1, new Color());
    expect(sand.b).toBeGreaterThan(sand.r);
    expect(sand.b).toBeGreaterThan(1);
  });

  it("makes the planks brighter and warm at night: red ahead of blue", () => {
    const planks = nightSurfaceColor("planks", 1, new Color());
    expect(planks.r).toBeGreaterThan(planks.b);
    expect(planks.r).toBeGreaterThan(MATERIAL_GAIN.planks);
  });

  it("blends with the night (dusk lies between day and night)", () => {
    const day = nightSurfaceColor("planks", 0, new Color());
    const dusk = nightSurfaceColor("planks", HALF, new Color());
    const night = nightSurfaceColor("planks", 1, new Color());
    expect(dusk.r).toBeGreaterThan(day.r);
    expect(dusk.r).toBeLessThan(night.r);
  });

  it("writes the shared materials and puts them back by day", () => {
    const set = createFlatMaterialSet();
    applyNightSurfaces(set, 1);
    expect(set.sand.color.b).toBeGreaterThan(1);
    // The plain material of the character, the animals, the trees and the water is left alone.
    expect(set.flat.color.getHex()).toBe(WHITE);
    applyNightSurfaces(set, 0);
    expect(set.sand.color.getHex()).toBe(WHITE);
    expect(set.planks.color.r).toBeCloseTo(MATERIAL_GAIN.planks);
  });
});
