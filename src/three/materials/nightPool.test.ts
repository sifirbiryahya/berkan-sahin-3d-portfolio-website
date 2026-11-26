import { describe, expect, it } from "vitest";

import { NIGHT_POOLS } from "@/config/nightPools";

import { createNightPoolMaterial, updateNightPool } from "./nightPool";

function uniform(material: ReturnType<typeof createNightPoolMaterial>, name: string): number {
  const value: unknown = material.uniforms[name]?.value;
  if (typeof value !== "number") throw new Error(`the uniform ${name} is not a number`);
  return value;
}

describe("the night pool material", () => {
  it("is additive, writes no depth and starts hidden (nothing is drawn before the night)", () => {
    const material = createNightPoolMaterial();
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.visible).toBe(false);
    expect(material.fog).toBe(false);
  });

  it("is hidden by day, so three skips every pool mesh", () => {
    const material = createNightPoolMaterial();
    updateNightPool(material, { night: 1, time: 0, flicker: true });
    expect(material.visible).toBe(true);
    updateNightPool(material, { night: 0, time: 0, flicker: true });
    expect(material.visible).toBe(false);
    updateNightPool(material, { night: NIGHT_POOLS.visibleFrom, time: 0, flicker: true });
    expect(material.visible).toBe(false);
  });

  it("fades in with the night (dusk is dimmer than night)", () => {
    const material = createNightPoolMaterial();
    updateNightPool(material, { night: 0.7, time: 0, flicker: true });
    expect(material.visible).toBe(true);
    expect(uniform(material, "uStrength")).toBeCloseTo(0.7);
    updateNightPool(material, { night: 1, time: 0, flicker: true });
    expect(uniform(material, "uStrength")).toBeCloseTo(1);
  });

  it("flickers a little, and not at all under reduced motion", () => {
    const material = createNightPoolMaterial();
    updateNightPool(material, { night: 1, time: 3, flicker: true });
    expect(uniform(material, "uFlicker")).toBe(NIGHT_POOLS.flicker.amplitude);
    expect(uniform(material, "uTime")).toBe(3);
    updateNightPool(material, { night: 1, time: 3, flicker: false });
    expect(uniform(material, "uFlicker")).toBe(0);
  });
});
