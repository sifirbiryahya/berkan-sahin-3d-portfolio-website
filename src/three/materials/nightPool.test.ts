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
    updateNightPool(material, 1, 0, true);
    expect(material.visible).toBe(true);
    updateNightPool(material, 0, 0, true);
    expect(material.visible).toBe(false);
    updateNightPool(material, NIGHT_POOLS.visibleFrom, 0, true);
    expect(material.visible).toBe(false);
  });

  it("fades in with the night (dusk is dimmer than night)", () => {
    const material = createNightPoolMaterial();
    updateNightPool(material, 0.7, 0, true);
    expect(material.visible).toBe(true);
    expect(uniform(material, "uStrength")).toBeCloseTo(0.7);
    updateNightPool(material, 1, 0, true);
    expect(uniform(material, "uStrength")).toBeCloseTo(1);
  });

  it("flickers a little, and not at all under reduced motion", () => {
    const material = createNightPoolMaterial();
    updateNightPool(material, 1, 3, true);
    expect(uniform(material, "uFlicker")).toBe(NIGHT_POOLS.flicker.amplitude);
    expect(uniform(material, "uTime")).toBe(3);
    updateNightPool(material, 1, 3, false);
    expect(uniform(material, "uFlicker")).toBe(0);
  });

  it("wraps the flicker's clock after one turn of its sine, so it stays small and precise", () => {
    const material = createNightPoolMaterial();
    const period = (Math.PI * 2) / NIGHT_POOLS.flicker.speedRadS;
    const hours = 3600 * 5;
    updateNightPool(material, 1, hours, true);
    const wrapped = uniform(material, "uTime");
    expect(wrapped).toBeGreaterThanOrEqual(0);
    expect(wrapped).toBeLessThan(period);
    // The same point of the sine as the unwrapped clock.
    const speed = NIGHT_POOLS.flicker.speedRadS;
    expect(Math.sin(wrapped * speed)).toBeCloseTo(Math.sin(hours * speed), 3);
  });

  it("takes the pools' phase from the config, not from numbers in the shader", () => {
    const material = createNightPoolMaterial();
    expect(uniform(material, "uPhaseX")).toBe(NIGHT_POOLS.flicker.phasePerMetre.x);
    expect(uniform(material, "uPhaseZ")).toBe(NIGHT_POOLS.flicker.phasePerMetre.z);
    expect(material.vertexShader).not.toMatch(/0.7|1.3/);
  });
});
