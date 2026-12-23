import { MeshStandardMaterial, Texture } from "three";
import { afterEach, describe, expect, it } from "vitest";

import { NIGHT_GLOW } from "@/config/lighting";

import { applyNightGlow, glowAtNight } from "./nightGlow";

afterEach(() => applyNightGlow(0));

describe("the pictures that glow at night (stage 18)", () => {
  it("gives off a share of its own picture, none by day", () => {
    const material = new MeshStandardMaterial({ map: new Texture() });
    glowAtNight(material);
    expect(material.emissiveMap).toBe(material.map);
    expect(material.emissiveIntensity).toBe(0);
    applyNightGlow(1);
    expect(material.emissiveIntensity).toBe(NIGHT_GLOW.picture);
    applyNightGlow(0);
    expect(material.emissiveIntensity).toBe(0);
    material.dispose();
  });

  it("lets a material go when it is disposed", () => {
    const material = new MeshStandardMaterial({ map: new Texture() });
    glowAtNight(material);
    material.dispose();
    applyNightGlow(1);
    expect(material.emissiveIntensity).toBe(0);
  });
});
