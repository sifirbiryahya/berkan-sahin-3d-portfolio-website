import { describe, expect, it } from "vitest";

import { keepPlaqueOnScreen } from "./labelLayout";

describe("keepPlaqueOnScreen", () => {
  it("leaves a plaque that fits where the house is", () => {
    expect(keepPlaqueOnScreen(500, 120, 1000, 12)).toBe(500);
  });

  it("pulls it in so its whole width is inside the margins, on both sides", () => {
    expect(keepPlaqueOnScreen(-30, 120, 1000, 12)).toBe(72);
    expect(keepPlaqueOnScreen(1100, 120, 1000, 12)).toBe(928);
  });

  it("centres a plaque in a view that is too narrow for it", () => {
    expect(keepPlaqueOnScreen(10, 120, 100, 12)).toBe(50);
  });
});
