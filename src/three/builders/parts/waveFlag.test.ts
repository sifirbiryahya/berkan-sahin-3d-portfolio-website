import { describe, expect, it } from "vitest";

import { FLAG_WAVE } from "@/config/flora";

import { MeshBatch } from "@/three/geometry/batch";
import { createFlatMaterialSet } from "@/three/materials/createMaterialSet";

import { flagClothParts, flagOffset, prepareFlagWave, updateFlagWave } from "./waveFlag";

const CLOTH = {
  width: 3,
  height: 1.8,
  segments: FLAG_WAVE.segments,
  color: "#d62828",
  amplitude: 0.5,
  phase: 0.7,
  at: { x: 1, y: 10, z: -2 },
};
const SAMPLE_TIMES = [0, 0.4, 1.3, 2.9];

const mats = createFlatMaterialSet();

function mergedFlag() {
  const batch = new MeshBatch();
  for (const part of flagClothParts(CLOTH)) batch.add(part);
  const mesh = batch.toMesh("flags", mats.flat);
  return mesh.geometry;
}

describe("flagOffset", () => {
  it("is zero at the pole and bounded by the amplitude", () => {
    for (const time of SAMPLE_TIMES) {
      expect(Math.abs(flagOffset(CLOTH.amplitude, 0, CLOTH.phase, time))).toBe(0);
      for (let u = 0; u <= 1; u += 0.1) {
        expect(Math.abs(flagOffset(CLOTH.amplitude, u, CLOTH.phase, time))).toBeLessThanOrEqual(
          CLOTH.amplitude * u + 1e-9,
        );
      }
    }
  });

  it("moves with time and differs between phases", () => {
    expect(flagOffset(1, 0.8, 0, 0)).not.toBe(flagOffset(1, 0.8, 0, 1));
    expect(flagOffset(1, 0.8, 0, 0)).not.toBe(flagOffset(1, 0.8, 1, 0));
  });
});

describe("flagClothParts", () => {
  it("returns a front and a back with the same positions, placed at `at`", () => {
    const [front, back] = flagClothParts(CLOTH);
    expect(front).toBeDefined();
    expect(back).toBeDefined();
    const position = front?.getAttribute("position");
    expect(position?.count).toBe(back?.getAttribute("position").count);
    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < (position?.count ?? 0); i += 1) {
      minX = Math.min(minX, position?.getX(i) ?? 0);
      maxX = Math.max(maxX, position?.getX(i) ?? 0);
      maxY = Math.max(maxY, position?.getY(i) ?? 0);
    }
    expect(minX).toBeCloseTo(CLOTH.at.x);
    expect(maxX).toBeCloseTo(CLOTH.at.x + CLOTH.width);
    expect(maxY).toBeCloseTo(CLOTH.at.y);
  });

  it("keeps the distance from the pole in the UV (u) and the phase (v)", () => {
    const [front] = flagClothParts(CLOTH);
    const uv = front?.getAttribute("uv");
    for (let i = 0; i < (uv?.count ?? 0); i += 1) {
      expect(uv?.getX(i)).toBeGreaterThanOrEqual(0);
      expect(uv?.getX(i)).toBeLessThanOrEqual(1);
      expect(uv?.getY(i)).toBeCloseTo(CLOTH.phase);
    }
  });
});

describe("updateFlagWave", () => {
  it("re-evaluates the wave of a prepared merged flag and keeps x and y fixed", () => {
    const geometry = mergedFlag();
    prepareFlagWave(geometry, CLOTH.amplitude);
    const position = geometry.getAttribute("position");
    const before = Array.from(position.array);
    updateFlagWave(geometry, CLOTH.amplitude, 1.3);
    let moved = 0;
    for (let i = 0; i < position.count; i += 1) {
      expect(position.getX(i)).toBeCloseTo(before[i * 3] ?? 0);
      expect(position.getY(i)).toBeCloseTo(before[i * 3 + 1] ?? 0);
      if (Math.abs(position.getZ(i) - (before[i * 3 + 2] ?? 0)) > 1e-6) moved += 1;
    }
    expect(moved).toBeGreaterThan(0);
  });

  it("returns to the built shape at time 0 and ignores a geometry that was not prepared", () => {
    const geometry = mergedFlag();
    prepareFlagWave(geometry, CLOTH.amplitude);
    const position = geometry.getAttribute("position");
    const before = Array.from(position.array);
    updateFlagWave(geometry, CLOTH.amplitude, 2.9);
    updateFlagWave(geometry, CLOTH.amplitude, 0);
    for (let i = 0; i < position.count; i += 1) {
      expect(position.getZ(i)).toBeCloseTo(before[i * 3 + 2] ?? 0, 5);
    }
    const other = mergedFlag();
    const untouched = Array.from(other.getAttribute("position").array);
    updateFlagWave(other, CLOTH.amplitude, 1);
    expect(Array.from(other.getAttribute("position").array)).toEqual(untouched);
  });
});
