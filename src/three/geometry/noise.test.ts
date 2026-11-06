import { describe, expect, it } from "vitest";

import { fbm2D, hash2, valueNoise2D } from "./noise";

const SAMPLES = 400;
const STEP = 0.37;

describe("hash2", () => {
  it("is repeatable and stays in [0, 1)", () => {
    for (let i = -20; i < 20; i += 1) {
      const value = hash2(7, i, i * 3);
      expect(value).toBe(hash2(7, i, i * 3));
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("depends on the seed and on both integers", () => {
    expect(hash2(1, 2, 3)).not.toBe(hash2(2, 2, 3));
    expect(hash2(1, 2, 3)).not.toBe(hash2(1, 3, 3));
    expect(hash2(1, 2, 3)).not.toBe(hash2(1, 2, 4));
  });
});

describe("valueNoise2D / fbm2D", () => {
  it("is continuous: a small step changes the value a little", () => {
    for (let i = 0; i < SAMPLES; i += 1) {
      const x = i * STEP;
      expect(Math.abs(valueNoise2D(3, x, 1.5) - valueNoise2D(3, x + 0.01, 1.5))).toBeLessThan(0.05);
    }
  });

  it("hits the corner values on the integer grid", () => {
    expect(valueNoise2D(5, 2, 3)).toBeCloseTo(hash2(5, 2, 3));
  });

  it("fbm stays in [0, 1] and is repeatable", () => {
    for (let i = 0; i < SAMPLES; i += 1) {
      const value = fbm2D(9, i * STEP, i * STEP * 0.5, 4, 0.5);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
      expect(value).toBe(fbm2D(9, i * STEP, i * STEP * 0.5, 4, 0.5));
    }
  });

  it("fbm without octaves is zero", () => {
    expect(fbm2D(1, 2, 3, 0, 0.5)).toBe(0);
  });
});
