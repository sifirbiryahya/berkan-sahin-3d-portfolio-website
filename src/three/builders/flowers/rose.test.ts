import { Color, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";

import { ROSE, ROSE_BUSH_SHAPE } from "@/config/flowers";

import { PART_ATTRIBUTES } from "@/three/geometry/attributes";

import { roseBloom, roseBloomTriangles, roseBushParts, roseLeaf, smallFlower } from "./rose";

const triangles = (geometry: BufferGeometry) => geometry.getAttribute("position").count / 3;

function allFinite(geometry: BufferGeometry): boolean {
  return PART_ATTRIBUTES.every((name) =>
    Array.from(geometry.getAttribute(name).array as ArrayLike<number>).every(Number.isFinite),
  );
}

describe("roseBloom", () => {
  it.each(["square", "room"] as const)(
    "%s: mergeable, finite, as many triangles as said",
    (detail) => {
      const bloom = roseBloom({ radius: 0.07, color: "#b3122e", detail });

      expect(bloom.index).toBeNull();
      for (const name of PART_ATTRIBUTES) expect(bloom.hasAttribute(name)).toBe(true);
      expect(allFinite(bloom)).toBe(true);
      expect(triangles(bloom)).toBeLessThanOrEqual(roseBloomTriangles(detail));
      expect(triangles(bloom)).toBeGreaterThan(roseBloomTriangles(detail) / 2);
    },
  );

  it("is finer in a room than on the square, and a bud is smaller than a bloom", () => {
    expect(roseBloomTriangles("room")).toBeGreaterThan(roseBloomTriangles("square"));
    expect(roseBloomTriangles("square", true)).toBeLessThan(roseBloomTriangles("square"));
  });

  it("opens upwards from its foot, within about its radius", () => {
    const radius = 0.07;
    const bloom = roseBloom({ radius, color: "#ffffff", detail: "room" });
    bloom.computeBoundingBox();
    const box = bloom.boundingBox;
    if (box === null) throw new Error("no box");

    expect(box.min.y).toBeGreaterThanOrEqual(-1e-6);
    expect(box.max.y).toBeGreaterThan(radius * 0.4);
    expect(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z)).toBeLessThan(radius * 1.6);
  });

  it("deepens its colour towards the heart", () => {
    const bloom = roseBloom({ radius: 0.07, color: "#ffffff", detail: "room" });
    const position = bloom.getAttribute("position");
    const color = bloom.getAttribute("color");
    let nearest = { d: Infinity, l: 0 };
    let farthest = { d: -Infinity, l: 0 };
    for (let i = 0; i < position.count; i += 1) {
      const d = Math.hypot(position.getX(i), position.getZ(i));
      const l = color.getX(i);
      if (d < nearest.d) nearest = { d, l };
      if (d > farthest.d) farthest = { d, l };
    }

    expect(nearest.l).toBeLessThan(farthest.l);
  });

  it("has smooth normals: neighbouring triangles of a petal share them", () => {
    const bloom = roseBloom({ radius: 0.07, color: "#ffffff", detail: "room" });
    const normal = bloom.getAttribute("normal");
    // A flat-shaded mesh repeats one normal per triangle; a smooth one varies inside a triangle.
    let varies = 0;
    for (let t = 0; t < normal.count; t += 3) {
      const a = normal.getX(t) - normal.getX(t + 1);
      const b = normal.getY(t) - normal.getY(t + 2);
      if (Math.abs(a) + Math.abs(b) > 1e-4) varies += 1;
    }

    expect(varies).toBeGreaterThan(triangles(bloom) / 2);
  });
});

describe("roseLeaf", () => {
  it("is a single leaflet on the square and a compound leaf in a room", () => {
    expect(triangles(roseLeaf(1, "room"))).toBeGreaterThan(triangles(roseLeaf(1, "square")) * 2);
    expect(allFinite(roseLeaf(1, "room"))).toBe(true);
  });
});

describe("roseBushParts", () => {
  it("gives a bloom or bud per stem, green leaves, the bloom's colour on the petals", () => {
    const { leaves, blossoms } = roseBushParts(3, "#b3122e", "square");

    expect(blossoms).toHaveLength(ROSE_BUSH_SHAPE.stems.square);
    expect(leaves.length).toBeGreaterThan(blossoms.length);
    const red = new Color("#b3122e");
    const color = blossoms[0]?.getAttribute("color");
    if (color === undefined) throw new Error("no colour");
    // Shaded red: the green and blue channels stay below the red one.
    expect(color.getX(0)).toBeGreaterThan(color.getY(0));
    expect(color.getX(0)).toBeLessThanOrEqual(red.r + 1e-6);
    for (const part of [...leaves, ...blossoms]) expect(allFinite(part)).toBe(true);
  });

  it("is the same for the same seed and stands on the ground", () => {
    const a = roseBushParts(5, "#ffffff", "room");
    const b = roseBushParts(5, "#ffffff", "room");

    expect(a.blossoms.map(triangles)).toEqual(b.blossoms.map(triangles));
    for (const part of [...a.leaves, ...a.blossoms]) {
      part.computeBoundingBox();
      expect(part.boundingBox?.min.y ?? -1).toBeGreaterThan(-0.05);
      expect(part.boundingBox?.max.y ?? 9).toBeLessThan(ROSE_BUSH_SHAPE.height.max + 0.2);
    }
  });
});

describe("smallFlower", () => {
  it("has its petals and a heart, finite and mergeable", () => {
    const flower = smallFlower(0.1, "#ffffff");

    expect(flower.index).toBeNull();
    expect(allFinite(flower)).toBe(true);
    expect(triangles(flower)).toBeGreaterThan(ROSE.rings.length);
  });
});
