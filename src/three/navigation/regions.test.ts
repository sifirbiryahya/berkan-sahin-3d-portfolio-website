import { describe, expect, it } from "vitest";

import { isFree } from "./grid";
import { gridFromMap } from "./gridFixtures";
import { keepLargestRegion } from "./regions";

describe("keepLargestRegion", () => {
  it("blocks pockets and keeps the biggest region", () => {
    const grid = gridFromMap(["..#.#.", "..#.#.", "..#.#.", "######", "......"]);
    // Regions: top-left 2x3 (6), top-middle column (3), top-right column (3), bottom row (6).
    expect(keepLargestRegion(grid)).toBe(6 + 3 + 3);
    const freeCells = grid.blocked.filter((flag) => flag === 0).length;
    expect(freeCells).toBe(6);
  });

  it("does nothing to a single region or an empty grid", () => {
    const one = gridFromMap(["..", ".."]);
    expect(keepLargestRegion(one)).toBe(0);
    expect(isFree(one, 1, 1)).toBe(true);
    expect(keepLargestRegion(gridFromMap(["#"]))).toBe(0);
  });
});
