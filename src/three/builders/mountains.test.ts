import { type Mesh } from "three";
import { describe, expect, it } from "vitest";

import { MOUNTAINS } from "@/config/scenery";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { createMountains } from "./createMountains";
import {
  fbm1D,
  hash01,
  ridgeHeight,
  snowAmount,
  valueNoise1D,
  vertexNoise,
  type RidgeShape,
} from "./mountainShape";
import { countStats } from "./stats";
import { meshesOf, nonFiniteCount, positionHash } from "./testing";

const mats = createFlatMaterialSet();
const MOUNTAIN_TRIANGLE_CAP = 20000;
const SAMPLES = 400;
const SHAPE: RidgeShape = { seed: 3, frequency: 8, minHeight: 20, maxHeight: 80 };

describe("noise", () => {
  it("hash01 is deterministic, in [0, 1) and depends on every input", () => {
    expect(hash01(1, 2, 3)).toBe(hash01(1, 2, 3));
    expect(hash01(1, 2, 3)).not.toBe(hash01(2, 2, 3));
    expect(hash01(1, 2, 3)).not.toBe(hash01(1, 3, 3));
    expect(hash01(1, 2, 3)).not.toBe(hash01(1, 2, 4));
    for (let i = 0; i < 50; i += 1) {
      const value = hash01(7, i);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("valueNoise1D hits the lattice values and is continuous in between", () => {
    expect(valueNoise1D(5, 3)).toBeCloseTo(hash01(5, 3));
    expect(valueNoise1D(5, 3.5)).toBeGreaterThanOrEqual(Math.min(hash01(5, 3), hash01(5, 4)));
    expect(valueNoise1D(5, 3.5)).toBeLessThanOrEqual(Math.max(hash01(5, 3), hash01(5, 4)));
    expect(Math.abs(valueNoise1D(5, 3.001) - valueNoise1D(5, 3))).toBeLessThan(0.01);
    // Negative positions work too (the floor, not a truncation).
    expect(valueNoise1D(5, -0.5)).toBeGreaterThanOrEqual(0);
  });

  it("fbm1D stays in [0, 1], with and without folded peaks", () => {
    for (const ridge of [0, 1]) {
      for (let i = 0; i < SAMPLES; i += 1) {
        const value = fbm1D(9, i * 0.137, { ...MOUNTAINS.noise, ridge });
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
    expect(fbm1D(9, 1, { ...MOUNTAINS.noise, octaves: 0 })).toBe(0);
  });

  it("vertexNoise is in [-1, 1) and per channel", () => {
    for (let i = 0; i < 30; i += 1) {
      const value = vertexNoise(1, i, i + 1, 1);
      expect(value).toBeGreaterThanOrEqual(-1);
      expect(value).toBeLessThan(1);
    }
    expect(vertexNoise(1, 2, 3, 1)).not.toBe(vertexNoise(1, 2, 3, 2));
  });
});

describe("ridgeHeight", () => {
  const heights = Array.from({ length: SAMPLES + 1 }, (_, i) => ridgeHeight(SHAPE, i / SAMPLES));

  it("is pure and seeded", () => {
    expect(ridgeHeight(SHAPE, 0.37)).toBe(ridgeHeight(SHAPE, 0.37));
    expect(ridgeHeight({ ...SHAPE, seed: 4 }, 0.37)).not.toBe(ridgeHeight(SHAPE, 0.37));
  });

  it("stays between the minimum and the maximum height", () => {
    for (const height of heights) {
      expect(height).toBeGreaterThanOrEqual(SHAPE.minHeight);
      expect(height).toBeLessThanOrEqual(SHAPE.maxHeight);
    }
  });

  it("has real peaks and real saddles, not a flat line", () => {
    const range = SHAPE.maxHeight - SHAPE.minHeight;
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(range * 0.5);
  });

  it("has no cliffs: neighbouring samples differ by a small step", () => {
    for (let i = 1; i < heights.length; i += 1) {
      expect(Math.abs((heights[i] ?? 0) - (heights[i - 1] ?? 0))).toBeLessThan(
        (SHAPE.maxHeight - SHAPE.minHeight) * 0.35,
      );
    }
  });
});

describe("snowAmount", () => {
  const snow = { line: 0.8, soft: 0.1, slopeBias: 0.2 };

  it("is 0 below the line, 1 well above it and grows with the height", () => {
    expect(snowAmount(0.3, 0, snow)).toBe(0);
    expect(snowAmount(1.2, 0, snow)).toBe(1);
    expect(snowAmount(0.86, 0, snow)).toBeGreaterThan(snowAmount(0.82, 0, snow));
  });

  it("covers flat slopes lower down than steep ones", () => {
    expect(snowAmount(0.7, 1, snow)).toBeGreaterThan(snowAmount(0.7, 0, snow));
    // A downward-facing normal counts as steep, not as negative snow.
    expect(snowAmount(0.7, -1, snow)).toBe(snowAmount(0.7, 0, snow));
  });
});

describe("the low tier's mountains", () => {
  it("have at most half the triangles and the same ridges at the columns they share", () => {
    const full = createMountains(mats);
    const low = createMountains(mats, "low");
    expect(countStats(low).triangles).toBeLessThanOrEqual(countStats(full).triangles / 2);
    const top = (group: typeof low) => {
      const position = meshesOf(group)[0]!.geometry.getAttribute("position");
      let highest = -Infinity;
      for (let i = 0; i < position.count; i += 1) highest = Math.max(highest, position.getY(i));
      return highest;
    };
    expect(Math.abs(top(low) - top(full))).toBeLessThan(2);
  });
});

describe("createMountains", () => {
  const group = createMountains(mats);

  it("is one merged mesh on the shared unlit backdrop material, no shadows", () => {
    const meshes = meshesOf(group);
    expect(meshes).toHaveLength(1);
    const [mesh] = meshes as [Mesh];
    expect(mesh.name).toBe("mountains");
    expect(mesh.material).toBe(mats.backdrop);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.receiveShadow).toBe(false);
  });

  it("stays within the triangle cap and has one grid of cells per layer", () => {
    const { triangles } = countStats(group);
    const cells = MOUNTAINS.columns * (MOUNTAINS.rows.length - 1) * MOUNTAINS.ridges.length;
    expect(triangles).toBe(cells * 2);
    expect(triangles).toBeLessThanOrEqual(MOUNTAIN_TRIANGLE_CAP);
  });

  it("is deterministic", () => {
    expect(positionHash(createMountains(mats))).toBe(positionHash(group));
  });

  it("covers the arc: first and last columns sit at the configured angles", () => {
    const mesh = meshesOf(group)[0] as Mesh;
    const position = mesh.geometry.getAttribute("position");
    let minAngle = Infinity;
    let maxAngle = -Infinity;
    for (let i = 0; i < position.count; i += 1) {
      let angle = (Math.atan2(-position.getZ(i), position.getX(i)) * 180) / Math.PI;
      // The arc runs past 180 degrees: unwrap the atan2 result into it.
      if (angle < MOUNTAINS.arc.startDeg - 10) angle += 360;
      minAngle = Math.min(minAngle, angle);
      maxAngle = Math.max(maxAngle, angle);
    }
    expect(minAngle).toBeLessThan(MOUNTAINS.arc.startDeg + 3);
    expect(maxAngle).toBeGreaterThan(MOUNTAINS.arc.endDeg - 3);
  });

  it("keeps every layer between the bottom and its top, behind the plaza", () => {
    const mesh = meshesOf(group)[0] as Mesh;
    const position = mesh.geometry.getAttribute("position");
    const highest = Math.max(...MOUNTAINS.ridges.map((ridge) => ridge.maxHeight));
    const nearest = Math.min(...MOUNTAINS.ridges.map((ridge) => ridge.radius));
    let minY = Infinity;
    let maxY = -Infinity;
    let minRadius = Infinity;
    for (let i = 0; i < position.count; i += 1) {
      minY = Math.min(minY, position.getY(i));
      maxY = Math.max(maxY, position.getY(i));
      minRadius = Math.min(minRadius, Math.hypot(position.getX(i), position.getZ(i)));
    }
    expect(minY).toBeGreaterThanOrEqual(MOUNTAINS.bottom - 1e-6);
    expect(maxY).toBeLessThanOrEqual(highest * (1 + MOUNTAINS.crag.vertical) + 1e-6);
    expect(minRadius).toBeGreaterThan(nearest - MOUNTAINS.crag.radial - MOUNTAINS.crag.tangential);
  });

  it("paints snow caps and hazy rock: bright peaks, bluish layers, finite colours", () => {
    const mesh = meshesOf(group)[0] as Mesh;
    const color = mesh.geometry.getAttribute("color");
    let brightest = 0;
    expect(nonFiniteCount(color.array)).toBe(0);
    for (let i = 0; i < color.count; i += 1) {
      brightest = Math.max(brightest, Math.min(color.getX(i), color.getY(i), color.getZ(i)));
    }
    // Snow: all three channels are high on some vertex (rock and haze are never that white).
    expect(brightest).toBeGreaterThan(0.6);
  });
});
