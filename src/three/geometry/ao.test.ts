import { describe, expect, it } from "vitest";

import { contactAo, distanceToCircle, distanceToRect, falloffLevels } from "./ao";
import { clamp01, smoothstep } from "./math";

describe("clamp01 / smoothstep", () => {
  it("clamps into [0, 1]", () => {
    expect(clamp01(-3)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(9)).toBe(1);
  });

  it("is 0 before, 1 after and 0.5 in the middle of the edge", () => {
    expect(smoothstep(2, 4, 1)).toBe(0);
    expect(smoothstep(2, 4, 5)).toBe(1);
    expect(smoothstep(2, 4, 3)).toBeCloseTo(0.5);
  });
});

describe("contactAo", () => {
  it("is darkest at the crease, open beyond the radius, and never brightens towards it", () => {
    expect(contactAo(0, 2, 0.4)).toBeCloseTo(0.6);
    expect(contactAo(2, 2, 0.4)).toBe(1);
    expect(contactAo(9, 2, 0.4)).toBe(1);
    let previous = contactAo(0, 2, 0.4);
    for (let distance = 0.1; distance <= 2; distance += 0.1) {
      const factor = contactAo(distance, 2, 0.4);
      expect(factor).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = factor;
    }
  });

  it("treats a negative distance as 0 and a zero radius as no occlusion", () => {
    expect(contactAo(-1, 2, 0.5)).toBeCloseTo(0.5);
    expect(contactAo(0, 0, 0.5)).toBe(1);
  });

  it("scales with the strength", () => {
    expect(contactAo(0, 1, 0)).toBe(1);
    expect(contactAo(0, 1, 1)).toBeCloseTo(0);
  });
});

describe("distance helpers", () => {
  const rect = { x: 10, z: 5, yaw: 0, halfWidth: 4, halfDepth: 3 };

  it("distanceToRect is 0 inside and measures to the edge or corner outside", () => {
    expect(distanceToRect(10, 5, rect)).toBe(0);
    expect(distanceToRect(14, 5, rect)).toBe(0);
    expect(distanceToRect(17, 5, rect)).toBeCloseTo(3);
    expect(distanceToRect(18, 11, rect)).toBeCloseTo(5);
  });

  it("distanceToRect follows the yaw like the houses do", () => {
    const turned = { ...rect, yaw: Math.PI / 2 };
    // Turned a quarter, the width (4) runs along world z and the depth (3) along world x.
    expect(distanceToRect(10, 5 - 4, turned)).toBe(0);
    expect(distanceToRect(10 + 3, 5, turned)).toBeCloseTo(0);
    expect(distanceToRect(10 + 5, 5, turned)).toBeCloseTo(2);
    expect(distanceToRect(10, 5 + 6, turned)).toBeCloseTo(2);
  });

  it("distanceToCircle is 0 inside and measures to the rim", () => {
    expect(distanceToCircle(1, 1, 0, 0, 3)).toBe(0);
    expect(distanceToCircle(5, 0, 0, 0, 3)).toBeCloseTo(2);
  });

  it("falloffLevels steps away from the crease in the given direction", () => {
    expect(falloffLevels(0, 2, [0.25, 0.5], 1)).toEqual([0.5, 1]);
    expect(falloffLevels(3, 2, [0.5], -1)).toEqual([2]);
  });
});
