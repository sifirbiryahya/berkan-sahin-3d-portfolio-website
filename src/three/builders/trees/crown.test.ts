import { Vector3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";

import { CROWN } from "@/config/props";

import { PART_ATTRIBUTES } from "@/three/geometry/attributes";
import { mulberry32 } from "@/three/geometry/rng";

import { crownLeaves, pineSkirt, smoothBlob } from "./crown";

const COLORS = { dark: "#224422", light: "#88cc66", low: 0, high: 4 };

function finite(geometry: BufferGeometry): boolean {
  return PART_ATTRIBUTES.every((name) =>
    Array.from(geometry.getAttribute(name).array as ArrayLike<number>).every(Number.isFinite),
  );
}

describe("smoothBlob", () => {
  const center = new Vector3(0, 2, 0);
  const blob = smoothBlob(1, CROWN.detail.full, mulberry32(1), COLORS, center);

  it("is mergeable and finite", () => {
    expect(blob.index).toBeNull();
    for (const name of PART_ATTRIBUTES) expect(blob.hasAttribute(name)).toBe(true);
    expect(finite(blob)).toBe(true);
  });

  it("stays near its radius round its centre, lumpy but not torn", () => {
    const position = blob.getAttribute("position");
    const point = new Vector3();
    let min = Infinity;
    let max = 0;
    for (let i = 0; i < position.count; i += 1) {
      const d = point.fromBufferAttribute(position, i).distanceTo(center);
      min = Math.min(min, d);
      max = Math.max(max, d);
    }
    expect(min).toBeGreaterThan(1 - CROWN.noise.amount * 2);
    expect(max).toBeLessThan(1 + CROWN.noise.amount * 2);
    expect(max - min).toBeGreaterThan(0.01);
  });

  it("is smooth: the corners of a triangle have different normals", () => {
    const normal = blob.getAttribute("normal");
    let smooth = 0;
    for (let t = 0; t < normal.count; t += 3) {
      if (Math.abs(normal.getX(t) - normal.getX(t + 1)) > 1e-4) smooth += 1;
    }
    expect(smooth).toBeGreaterThan(normal.count / 3 / 2);
  });

  it("is taller when stretched", () => {
    const tall = smoothBlob(1, CROWN.detail.light, mulberry32(1), COLORS, center, 2);
    tall.computeBoundingBox();
    const box = tall.boundingBox;
    if (box === null) throw new Error("no box");
    expect(box.max.y - box.min.y).toBeGreaterThan((box.max.x - box.min.x) * 1.5);
  });
});

describe("crownLeaves", () => {
  it("places the leaves on and around the blobs", () => {
    const blobs = [{ center: new Vector3(0, 3, 0), radius: 1.5 }];
    const leaves = crownLeaves(blobs, 20, CROWN.leafScale, mulberry32(2));
    leaves.computeBoundingBox();
    const box = leaves.boundingBox;
    if (box === null) throw new Error("no box");

    expect(finite(leaves)).toBe(true);
    expect(box.min.y).toBeGreaterThan(0.5);
    expect(box.max.y).toBeLessThan(5.5);
  });
});

describe("pineSkirt", () => {
  it("is a cone from its tip down to a sagging rim, finite", () => {
    const skirt = pineSkirt(2, 2.5, 1, CROWN.pine.segments.full, mulberry32(3), COLORS);
    skirt.computeBoundingBox();
    const box = skirt.boundingBox;
    if (box === null) throw new Error("no box");

    expect(finite(skirt)).toBe(true);
    expect(box.max.y).toBeCloseTo(3.5, 5);
    expect(box.min.y).toBeLessThan(1);
    expect(skirt.getAttribute("position").count / 3).toBe(CROWN.pine.segments.full);
  });
});
