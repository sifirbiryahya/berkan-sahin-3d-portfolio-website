import { describe, expect, it } from "vitest";

import { BED_STYLE, GARDEN_FLOWER_BEDS } from "@/config/garden";

import { PART_ATTRIBUTES } from "@/three/geometry/attributes";

import { bedMound } from "./mound";

/** A mound is a few hundred triangles at most. */
const MOUND_TRIANGLE_CAP = 400;
const GROUND = BED_STYLE.kerb.height + BED_STYLE.soil.thickness;
const TOLERANCE = 1e-6;
const PRECISION = 6;

describe.each(GARDEN_FLOWER_BEDS)("the mound of the bed $id", (bed) => {
  const mound = bedMound(bed);
  const { geometry } = mound;
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");

  it("is mergeable geometry, small, facing up", () => {
    for (const name of PART_ATTRIBUTES) expect(geometry.hasAttribute(name)).toBe(true);
    expect(geometry.index).toBeNull();
    expect(position.count / 3).toBeLessThanOrEqual(MOUND_TRIANGLE_CAP);
    for (let i = 0; i < normal.count; i += 3) expect(normal.getY(i)).toBeGreaterThan(0);
  });

  it("lies on the bed's soil and stays low", () => {
    const halfX = bed.width / 2 - BED_STYLE.soil.inset;
    const halfZ = bed.depth / 2 - BED_STYLE.soil.inset;
    for (let i = 0; i < position.count; i += 1) {
      expect(Math.abs(position.getX(i) - bed.center.x)).toBeLessThanOrEqual(halfX + TOLERANCE);
      expect(Math.abs(position.getZ(i) - bed.center.z)).toBeLessThanOrEqual(halfZ + TOLERANCE);
      expect(position.getY(i)).toBeGreaterThanOrEqual(GROUND);
      expect(position.getY(i)).toBeLessThanOrEqual(GROUND + BED_STYLE.mound.height.max + TOLERANCE);
    }
  });

  it("tells its height between its edge's and its top's everywhere on the bed", () => {
    for (const fx of [-0.5, -0.2, 0, 0.3, 0.5]) {
      for (const fz of [-0.5, -0.1, 0.2, 0.5]) {
        const height = mound.heightAt(bed.center.x + fx * bed.width, bed.center.z + fz * bed.depth);
        expect(height).toBeGreaterThanOrEqual(BED_STYLE.mound.edgeHeight - TOLERANCE);
        expect(height).toBeLessThanOrEqual(BED_STYLE.mound.height.max + TOLERANCE);
      }
    }
  });

  it("gives flat faces: one colour a triangle", () => {
    const color = geometry.getAttribute("color");
    for (let i = 0; i < color.count; i += 3) {
      expect(color.getX(i)).toBeCloseTo(color.getX(i + 1), PRECISION);
      expect(color.getY(i)).toBeCloseTo(color.getY(i + 2), PRECISION);
    }
  });

  it("is the same for the same bed", () => {
    expect(Array.from(bedMound(bed).geometry.getAttribute("position").array)).toEqual(
      Array.from(position.array),
    );
  });
});
