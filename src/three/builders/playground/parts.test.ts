import { Vector3 } from "three";
import { describe, expect, it } from "vitest";

import type { Vec3 } from "@/lib/geometry";

import { bar } from "./parts";

const SIZE = 0.1;
const PRECISION = 6;

/** The range of the bar's vertices along the line from `from` to `to`, and how far off the line they get. */
function extent(from: Vec3, to: Vec3) {
  const geometry = bar(from, to, SIZE, "#ffffff", false);
  const position = geometry.getAttribute("position");
  const start = new Vector3(from.x, from.y, from.z);
  const axis = new Vector3(to.x, to.y, to.z).sub(start);
  const length = axis.length();
  axis.normalize();
  let low = Infinity;
  let high = -Infinity;
  let off = 0;
  const point = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i).sub(start);
    const along = point.dot(axis);
    low = Math.min(low, along);
    high = Math.max(high, along);
    off = Math.max(off, point.addScaledVector(axis, -along).length());
  }
  return { low, high, length, off };
}

describe("bar", () => {
  it.each([
    ["rising along x", { x: 0, y: 0, z: 0 }, { x: 1, y: 0.2, z: 0 }],
    ["falling along x", { x: 0, y: 0, z: 0 }, { x: 1, y: -0.2, z: 0 }],
    ["falling along z", { x: 0, y: 1, z: 0 }, { x: 0, y: 0.8, z: -1 }],
    ["vertical", { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }],
    ["vertical, downwards", { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }],
  ])("spans exactly its two ends: %s", (_name, from, to) => {
    const { low, high, length, off } = extent(from, to);
    expect(low).toBeCloseTo(0, PRECISION);
    expect(high).toBeCloseTo(length, PRECISION);
    // The cross-section is a square of side SIZE: its corners are SIZE / sqrt(2) off the axis.
    expect(off).toBeCloseTo(SIZE / Math.SQRT2, PRECISION);
  });
});
