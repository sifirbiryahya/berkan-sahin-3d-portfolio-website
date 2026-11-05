import { describe, expect, it } from "vitest";

import { clampInPlace, clampToViewport, ndcToScreen, writeScreen } from "./projectLabel";

describe("ndcToScreen", () => {
  const view = { width: 1000, height: 500 };

  it("maps the centre of clip space to the centre of the view", () => {
    expect(ndcToScreen({ x: 0, y: 0 }, view)).toEqual({ x: 500, y: 250 });
  });

  it("flips y: up in clip space is the top of the screen", () => {
    expect(ndcToScreen({ x: 1, y: 1 }, view)).toEqual({ x: 1000, y: 0 });
    expect(ndcToScreen({ x: -1, y: -1 }, view)).toEqual({ x: 0, y: 500 });
  });
});

describe("clampToViewport", () => {
  const view = { width: 1000, height: 500 };

  it("leaves a point that is well inside", () => {
    expect(clampToViewport({ x: 400, y: 200 }, view, 12)).toEqual({ x: 400, y: 200 });
  });

  it("pulls a point back to the margin on every side", () => {
    expect(clampToViewport({ x: -50, y: 200 }, view, 12).x).toBe(12);
    expect(clampToViewport({ x: 1500, y: 200 }, view, 12).x).toBe(988);
    expect(clampToViewport({ x: 400, y: -9 }, view, 12).y).toBe(12);
    expect(clampToViewport({ x: 400, y: 900 }, view, 12).y).toBe(488);
  });

  it("falls back to the centre when the view is smaller than the margins", () => {
    expect(clampToViewport({ x: 3, y: 3 }, { width: 10, height: 10 }, 12)).toEqual({ x: 5, y: 5 });
  });
});

describe("the in-place variants (no allocation per frame)", () => {
  const view = { width: 1000, height: 500 };

  it("writeScreen gives what ndcToScreen gives", () => {
    const out = { x: 0, y: 0 };
    writeScreen({ x: 0.5, y: -0.25 }, view, out);
    expect(out).toEqual(ndcToScreen({ x: 0.5, y: -0.25 }, view));
  });

  it("clampInPlace gives what clampToViewport gives", () => {
    for (const point of [
      { x: -50, y: 900 },
      { x: 400, y: 200 },
      { x: 1500, y: -9 },
    ]) {
      const copy = { ...point };
      clampInPlace(copy, view, 12);
      expect(copy).toEqual(clampToViewport(point, view, 12));
    }
  });
});
