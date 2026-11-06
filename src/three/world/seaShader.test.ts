import { describe, expect, it } from "vitest";

import { SEA_VARIANT_BY_TIER, type SeaVariant } from "@/config/lighting";
import { QUALITY_TIERS } from "@/config/quality";

import { SEA_VERTEX, seaFragment } from "./seaShader";

/** The water itself: every variant must keep it, or the low tier would look like a different sea. */
const WATER_PARTS = [
  "uWaves", // wave normals
  "uDeep", // palette
  "uShallow",
  "uFresnelPower", // sky reflection
  "uGlintPower", // sun glint
  "uHorizon", // horizon darkening
  "#include <fog_fragment>",
] as const;

/** What makes the full foam expensive: noise, a loop over the rocks, crest foam. */
const FULL_FOAM_PARTS = ["valueNoise", "shoreDistance", "uSpots", "uCrest", "hash21"] as const;

describe("sea variants by tier", () => {
  it("gives every tier a variant, and only the low tier the cheap one", () => {
    expect(QUALITY_TIERS.filter((tier) => SEA_VARIANT_BY_TIER[tier] === "cheap")).toEqual(["low"]);
    expect(QUALITY_TIERS.filter((tier) => SEA_VARIANT_BY_TIER[tier] === "full")).toEqual([
      "medium",
      "high",
    ]);
  });
});

describe("seaFragment", () => {
  const variants: SeaVariant[] = ["full", "cheap"];

  it.each(variants)("the %s variant keeps the water", (variant) => {
    const source = seaFragment(variant);
    for (const part of WATER_PARTS) expect(source).toContain(part);
    expect(source).toContain("void main()");
    expect(source).toContain("gl_FragColor");
  });

  it("the full variant has the noise foam", () => {
    const source = seaFragment("full");
    for (const part of FULL_FOAM_PARTS) expect(source).toContain(part);
  });

  it("the cheap variant has no noise, no rock loop and no crest foam, but still a surf band", () => {
    const source = seaFragment("cheap");
    for (const part of FULL_FOAM_PARTS) expect(source).not.toContain(part);
    expect(source).toContain("quayDistance");
    // Only the four-wave loop is left.
    expect(source.match(/for \(int/g)).toHaveLength(1);
  });

  it("is a different, shorter shader", () => {
    expect(seaFragment("cheap")).not.toBe(seaFragment("full"));
    expect(seaFragment("cheap").length).toBeLessThan(seaFragment("full").length);
  });

  it("shares the vertex shader", () => {
    expect(SEA_VERTEX).toContain("vWorld");
  });
});
