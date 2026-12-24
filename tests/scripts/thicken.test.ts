import { describe, expect, it } from "vitest";

import { thickenPositions } from "../../scripts/lib/modelBake.mjs";

describe("thickenPositions", () => {
  it("moves every vertex out along its normal", () => {
    const moved = thickenPositions([1, 0, 0, -1, 0, 0], [1, 0, 0, -1, 0, 0], 0.5);
    expect([...moved]).toEqual([1.5, 0, 0, -1.5, 0, 0]);
  });

  it("moves the corners at one point together, so that no gap opens between faces", () => {
    // Two faces of a box meet in one point, each with its own normal.
    const moved = thickenPositions([1, 0, 1, 1, 0, 1], [1, 0, 0, 0, 0, 1], Math.SQRT2);
    expect([...moved].map((value) => Number(value.toFixed(6)))).toEqual([2, 0, 2, 2, 0, 2]);
  });
});
