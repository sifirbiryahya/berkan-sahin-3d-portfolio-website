import { describe, expect, it } from "vitest";

import { boardBulb, bulb, signBars, signBulbs, tierSign } from "./parts";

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

  it("are solid bars on the low tier: the same letters in the same place, for fewer triangles", () => {
    const sign = { text: "TREN", dotSpacingM: 0.2, dotRadiusM: 0.05, color: COLOR };
    const total = (parts: ReturnType<typeof signBars>) =>
      parts.reduce((sum, part) => sum + triangles(part), 0);
    const spanX = (parts: ReturnType<typeof signBars>) => {
      const xs = parts.flatMap((part) => {
        part.computeBoundingBox();
        return [part.boundingBox?.min.x ?? NaN, part.boundingBox?.max.x ?? NaN];
      });
      return [Math.min(...xs), Math.max(...xs)];
    };
    for (const [facing, way] of [
      ["south", 1],
      ["north", -1],
    ] as const) {
      const bars = signBars(sign, AT, facing);
      const bulbs = signBulbs(sign, AT, facing);
      expect(total(bars)).toBeLessThan(total(bulbs) / 2);
      // A bar reaches half a cell past the middle of its last bulb, a bulb its own radius.
      const reach = sign.dotSpacingM / 2 - sign.dotRadiusM;
      const [left = NaN, right = NaN] = spanX(bulbs);
      expect(spanX(bars)[0]).toBeCloseTo(left - reach, 5);
      expect(spanX(bars)[1]).toBeCloseTo(right + reach, 5);
      expect(bars[0]?.getAttribute("normal").getZ(0)).toBeCloseTo(way, 5);
    }
    expect(tierSign(sign, AT, 0.5)).toHaveLength(signBars(sign, AT).length);
    expect(tierSign(sign, AT, 1)).toHaveLength(signBulbs(sign, AT).length);
  });
});
