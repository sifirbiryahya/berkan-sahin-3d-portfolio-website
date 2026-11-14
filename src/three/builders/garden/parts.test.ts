import type { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";

import { GARDEN_POND } from "@/config/garden";

import { disc } from "../flowers/parts";
import { flatQuad, ovalEdge, ovalSheet, spreadOrder, stoneBlock } from "./parts";

/** The up component of every triangle's geometric normal (negative: it would face down). */
function upFacing(geometry: BufferGeometry): number[] {
  const position = geometry.getAttribute("position");
  const ups: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const ax = position.getX(i + 1) - position.getX(i);
    const az = position.getZ(i + 1) - position.getZ(i);
    const bx = position.getX(i + 2) - position.getX(i);
    const bz = position.getZ(i + 2) - position.getZ(i);
    ups.push(az * bx - ax * bz);
  }
  return ups;
}

describe("the flat sheets of the garden", () => {
  it("face up (they are drawn one-sided)", () => {
    const sheets = [
      flatQuad({ minX: 0, maxX: 3, minZ: 0, maxZ: 2 }, 0.03, "#dfcb9d"),
      disc(1, 7, 0.03, "#4f8f3f"),
      ovalSheet(GARDEN_POND.oval, 0.04, "#6cb8c9"),
    ];
    for (const sheet of sheets) {
      const normals = sheet.getAttribute("normal");
      for (let i = 0; i < normals.count; i += 1) expect(normals.getY(i)).toBeGreaterThan(0.99);
      for (const up of upFacing(sheet)) expect(up).toBeGreaterThan(0);
    }
  });

  it("lie at the height asked for", () => {
    const sheet = flatQuad({ minX: 0, maxX: 1, minZ: 0, maxZ: 1 }, 0.03, "#ffffff");
    const position = sheet.getAttribute("position");
    for (let i = 0; i < position.count; i += 1) expect(position.getY(i)).toBeCloseTo(0.03, 6);
  });
});

describe("the stone and the ordering helpers", () => {
  it("rings an oval with as many blocks as asked, less the ones skipped", () => {
    const { oval, edge } = GARDEN_POND;
    const all = ovalEdge(oval, edge);
    expect(all).toHaveLength(edge.count);
    const some = ovalEdge(oval, edge, (point) => point.x > oval.center.x);
    expect(some.length).toBeLessThan(all.length);
    expect(some.length).toBeGreaterThan(0);
  });

  it("stands a stone block on the ground, turned by its yaw", () => {
    const block = stoneBlock(
      { x: 2, y: 0.1, z: 0.5 },
      { x: 5, z: 7 },
      Math.PI / 2,
      "#c9bda3",
      0.03,
    );
    block.computeBoundingBox();
    const box = block.boundingBox;
    expect(box?.min.y).toBeCloseTo(0.03, 6);
    expect(box?.max.y).toBeCloseTo(0.13, 6);
    // Turned a quarter, its length lies along z.
    expect((box?.max.z ?? 0) - (box?.min.z ?? 0)).toBeCloseTo(2, 6);
    expect((box?.max.x ?? 0) - (box?.min.x ?? 0)).toBeCloseTo(0.5, 6);
  });

  it("keeps every item and spreads the start of the order over the whole list", () => {
    const items = Array.from({ length: 20 }, (_, index) => index);
    const ordered = spreadOrder(items);
    expect([...ordered].sort((a, b) => a - b)).toEqual(items);
    const firstHalf = ordered.slice(0, 10);
    // Both ends of the list are represented in the first half.
    expect(Math.min(...firstHalf)).toBeLessThan(3);
    expect(Math.max(...firstHalf)).toBeGreaterThan(16);
  });
});
