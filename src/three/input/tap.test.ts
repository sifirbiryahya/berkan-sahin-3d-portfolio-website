import { describe, expect, it } from "vitest";

import { isTap, isTouchLike } from "./tap";

const limits = { maxDurationMs: 400, maxMovePx: 12 };
const down = { x: 100, y: 100, timeMs: 1000 };

describe("isTap", () => {
  it("is a short contact that stays put", () => {
    expect(isTap(down, { x: 103, y: 98, timeMs: 1150 }, limits)).toBe(true);
  });

  it("is not a long press", () => {
    expect(isTap(down, { x: 100, y: 100, timeMs: 1401 }, limits)).toBe(false);
    expect(isTap(down, { x: 100, y: 100, timeMs: 1400 }, limits)).toBe(true);
  });

  it("is not a drag or a scroll", () => {
    expect(isTap(down, { x: 100, y: 130, timeMs: 1100 }, limits)).toBe(false);
    expect(isTap(down, { x: 112, y: 100, timeMs: 1100 }, limits)).toBe(true);
    expect(isTap(down, { x: 113, y: 100, timeMs: 1100 }, limits)).toBe(false);
  });

  it("uses the configured limits by default", () => {
    expect(isTap(down, { x: 100, y: 100, timeMs: 1050 })).toBe(true);
  });
});

describe("isTouchLike", () => {
  it("is true for fingers and pens, false for the mouse", () => {
    expect(isTouchLike("touch")).toBe(true);
    expect(isTouchLike("pen")).toBe(true);
    expect(isTouchLike("mouse")).toBe(false);
  });
});
