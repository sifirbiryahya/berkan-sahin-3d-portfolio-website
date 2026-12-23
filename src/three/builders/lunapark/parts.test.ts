import { describe, expect, it } from "vitest";

import { boardBulb, bulb, signBulbs } from "./parts";

const AT = { x: 2, y: 3, z: 4 };
const RADIUS_M = 0.1;
const COLOR = "#ffcc66";
/** The octahedron has eight faces, the half that sticks out of a board four. */
const WHOLE = 8;
const HALF = 4;

const triangles = (geometry: ReturnType<typeof bulb>) =>
  (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;

describe("the bulbs on a board (stage 18)", () => {
  it("are only the half in front of the board, to the side it is read from", () => {
    expect(triangles(bulb(AT, RADIUS_M, COLOR))).toBe(WHOLE);
    for (const way of [1, -1] as const) {
      const half = boardBulb(AT, RADIUS_M, COLOR, way);
      expect(triangles(half)).toBe(HALF);
      half.computeBoundingBox();
      const { min, max } = half.boundingBox ?? { min: AT, max: AT };
      expect(way === 1 ? min.z : max.z).toBeCloseTo(AT.z, 6);
      expect(way === 1 ? max.z : min.z).toBeCloseTo(AT.z + way * RADIUS_M, 6);
    }
  });

  it("write a text that faces its reader", () => {
    const sign = { text: "I", dotSpacingM: 0.2, dotRadiusM: 0.05, color: COLOR };
    const south = signBulbs(sign, AT, "south");
    const north = signBulbs(sign, AT, "north");
    expect(south.length).toBeGreaterThan(0);
    expect(north).toHaveLength(south.length);
    for (const dot of north) {
      dot.computeBoundingBox();
      expect(dot.boundingBox?.max.z).toBeCloseTo(AT.z, 6);
    }
  });
});
