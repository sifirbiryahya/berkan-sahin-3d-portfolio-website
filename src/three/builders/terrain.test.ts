import { Color } from "three";
import { describe, expect, it } from "vitest";

import { CAMERA } from "@/config/camera";
import { DISTRICTS } from "@/config/districts";
import { LAND_HILLS } from "@/config/flora";
import { BEACH, GROUND, LAND_RADIUS } from "@/config/scenery";
import { COAST_X, GROUND_Y, PLAZA } from "@/config/world";

import {
  axisStops,
  farLandGeometry,
  forestAmount,
  landColor,
  landHeight,
  pathAmount,
} from "./terrain";

const RING_STEPS = 72;
const COLOUR_SAMPLES = 400;
const FAR = 300;
const SCAN_POINTS = 6000;
const FLAT_DIGITS = 9;

function ring(radius: number, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
  });
}

describe("landHeight", () => {
  it("keeps the plaza and the whole near land exactly flat", () => {
    for (let r = 0; r <= LAND_HILLS.startRadius; r += 3) {
      for (const { x, z } of ring(r, RING_STEPS)) {
        if (x > COAST_X) continue;
        expect(landHeight(x, z)).toBeCloseTo(GROUND_Y, FLAT_DIGITS);
      }
    }
    expect(LAND_HILLS.startRadius).toBeGreaterThan(LAND_RADIUS);
    expect(LAND_HILLS.startRadius).toBeGreaterThan(PLAZA.radius);
  });

  it("keeps the strip along the coast level", () => {
    for (let z = -250; z <= 100; z += 10) expect(landHeight(COAST_X, z)).toBe(0);
  });

  it("rises into hills far from the plaza, never below 0 or above the far amplitude", () => {
    let highest = 0;
    for (const { x, z } of ring(FAR, RING_STEPS)) {
      if (x > COAST_X) continue;
      const height = landHeight(x, z);
      expect(height).toBeGreaterThanOrEqual(0);
      expect(height).toBeLessThanOrEqual(LAND_HILLS.amplitude.far);
      highest = Math.max(highest, height);
    }
    expect(highest).toBeGreaterThan(LAND_HILLS.amplitude.near);
  });

  it("is repeatable", () => {
    expect(landHeight(-200, -150)).toBe(landHeight(-200, -150));
  });
});

describe("land colour", () => {
  it("amounts stay in [0, 1] and the colour is finite", () => {
    const out = new Color();
    for (let i = 0; i < COLOUR_SAMPLES; i += 1) {
      const x = -400 + i * 2;
      const z = -300 + i;
      for (const amount of [pathAmount(x, z), forestAmount(x, z)]) {
        expect(amount).toBeGreaterThanOrEqual(0);
        expect(amount).toBeLessThanOrEqual(1);
      }
      landColor(x, z, landHeight(x, z), out);
      for (const channel of [out.r, out.g, out.b]) expect(Number.isFinite(channel)).toBe(true);
    }
  });

  it("has all three kinds of ground on the far land: forest, path and plain meadow", () => {
    const points = Array.from({ length: SCAN_POINTS }, (_, i) => ({
      x: -((i * 37) % 500) - 60,
      z: -((i * 53) % 480) - 40,
    }));
    expect(points.some(({ x, z }) => forestAmount(x, z) > 0.9)).toBe(true);
    expect(points.some(({ x, z }) => pathAmount(x, z) > 0.5)).toBe(true);
    expect(points.some(({ x, z }) => forestAmount(x, z) < 0.05 && pathAmount(x, z) < 0.05)).toBe(
      true,
    );
  });
});

describe("axisStops", () => {
  it("runs from min to max through 0 with growing cells", () => {
    const stops = axisStops(-500, 24, 5, 1.07);
    expect(stops[0]).toBe(-500);
    expect(stops.at(-1)).toBe(24);
    expect(stops).toContain(0);
    for (let i = 1; i < stops.length; i += 1) {
      expect(stops[i] ?? 0).toBeGreaterThan(stops[i - 1] ?? 0);
    }
    const origin = stops.indexOf(0);
    const near = (stops[origin + 2] ?? 0) - (stops[origin + 1] ?? 0);
    const far = (stops[1] ?? 0) - (stops[0] ?? 0);
    expect(far).toBeGreaterThan(near);
  });
});

describe("farLandGeometry", () => {
  const geometry = farLandGeometry();
  const position = geometry.getAttribute("position");

  it("is a modest, upward facing, painted mesh", () => {
    expect(position.count % 3).toBe(0);
    expect(position.count / 3).toBeLessThan(10_000);
    expect(geometry.getAttribute("color").count).toBe(position.count);
    const normal = geometry.getAttribute("normal");
    let down = 0;
    for (let i = 0; i < normal.count; i += 3) if (normal.getY(i) <= 0) down += 1;
    expect(down).toBe(0);
  });

  it("reaches the camera's furthest back-off behind the fun fair's south edge (no gap under the screen)", () => {
    expect(GROUND.far.maxZ).toBeGreaterThanOrEqual(
      DISTRICTS.lunapark.bounds.maxZ + CAMERA.distance.max,
    );
    expect(BEACH.endZ).toBe(GROUND.far.maxZ);
  });

  it("stays flat, just below the cobbles, on the near land", () => {
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const z = position.getZ(i);
      if (Math.hypot(x, z) <= LAND_HILLS.startRadius) {
        expect(position.getY(i)).toBeCloseTo(GROUND.far.y);
      }
    }
  });
});
