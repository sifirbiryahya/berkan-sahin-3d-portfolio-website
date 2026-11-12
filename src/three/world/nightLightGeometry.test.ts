import { describe, expect, it } from "vitest";

import { ALL_LANTERNS } from "@/config/props";
import { NIGHT_LIGHTS } from "@/config/timeOfDay";
import { PLAZA } from "@/config/world";

import { fireflyGeometry, fireflyPlacements, lanternPoolGeometry } from "./nightLightGeometry";

/** Two triangles, not indexed. */
const VERTICES_PER_QUAD = 6;

describe("lanternPoolGeometry", () => {
  it("is one flat quad per lantern, on the ground", () => {
    const geometry = lanternPoolGeometry();
    const position = geometry.getAttribute("position");
    expect(position.count).toBe(ALL_LANTERNS.length * VERTICES_PER_QUAD);
    for (let i = 0; i < position.count; i += 1) {
      expect(position.getY(i)).toBeCloseTo(NIGHT_LIGHTS.pool.lift);
    }
    expect(geometry.getAttribute("uv")).toBeDefined();
  });
});

describe("fireflyPlacements", () => {
  it("is repeatable from its seed and gives as many as asked", () => {
    const a = fireflyPlacements(NIGHT_LIGHTS.fireflies.count);
    const b = fireflyPlacements(NIGHT_LIGHTS.fireflies.count);
    expect(a).toHaveLength(NIGHT_LIGHTS.fireflies.count);
    expect(a).toEqual(b);
  });

  it("hovers between the configured heights, near the square", () => {
    const { height, spreadM } = NIGHT_LIGHTS.fireflies;
    for (const firefly of fireflyPlacements(NIGHT_LIGHTS.fireflies.count)) {
      expect(firefly.y).toBeGreaterThanOrEqual(height.min);
      expect(firefly.y).toBeLessThanOrEqual(height.max);
      // The plants stand round the rim; the frame trees a little further out.
      expect(Math.hypot(firefly.x, firefly.z)).toBeLessThan(PLAZA.radius * 2 + spreadM);
    }
  });

  it("builds a point cloud with one phase per firefly", () => {
    const fireflies = fireflyPlacements(NIGHT_LIGHTS.fireflies.lowCount);
    const geometry = fireflyGeometry(fireflies);
    expect(geometry.getAttribute("position").count).toBe(fireflies.length);
    expect(geometry.getAttribute("aPhase").count).toBe(fireflies.length);
  });
});
