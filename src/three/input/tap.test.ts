import { describe, expect, it } from "vitest";

import { INTERACTION } from "@/config/interaction";

import { TapTracker, classifyContact, isTap, isTouchLike } from "./tap";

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

describe("classifyContact", () => {
  const contactLimits = { maxDurationMs: 400, longPressMaxMs: 700, maxMovePx: 12 };

  it("is a tap when quick and still", () => {
    expect(classifyContact(down, { x: 101, y: 100, timeMs: 1200 }, contactLimits)).toBe("tap");
  });

  it("is a long press when held still for longer, up to the long-press limit", () => {
    expect(classifyContact(down, { x: 100, y: 100, timeMs: 1500 }, contactLimits)).toBe(
      "longPress",
    );
    expect(classifyContact(down, { x: 105, y: 100, timeMs: 1700 }, contactLimits)).toBe(
      "longPress",
    );
    expect(classifyContact(down, { x: 100, y: 100, timeMs: 1701 }, contactLimits)).toBeNull();
  });

  it("is nothing when the finger moved, however long or short", () => {
    expect(classifyContact(down, { x: 130, y: 100, timeMs: 1100 }, contactLimits)).toBeNull();
    expect(classifyContact(down, { x: 130, y: 100, timeMs: 1500 }, contactLimits)).toBeNull();
  });

  it("uses the configured limits (a long press of up to 700 ms) by default", () => {
    expect(INTERACTION.tap.longPressMaxMs).toBe(700);
    expect(classifyContact(down, { x: 100, y: 100, timeMs: 1650 })).toBe("longPress");
  });
});

describe("TapTracker", () => {
  const limits = { maxDurationMs: 400, longPressMaxMs: 700, maxMovePx: 12 };

  it("sees a single finger tap", () => {
    const taps = new TapTracker();
    taps.down(1, 50, 60, 1000);
    expect(taps.up(1, 52, 60, 1100, limits)).toBe("tap");
  });

  it("sees a still long press as a command and a drag as nothing", () => {
    const taps = new TapTracker();
    taps.down(1, 50, 60, 1000);
    expect(taps.up(1, 50, 60, 1600, limits)).toBe("longPress");
    taps.down(2, 50, 60, 2000);
    expect(taps.up(2, 90, 60, 2100, limits)).toBeNull();
  });

  it("a second finger spoils the tap of both fingers, whichever lifts first", () => {
    const taps = new TapTracker();
    taps.down(1, 50, 60, 1000);
    taps.down(2, 150, 60, 1050);
    expect(taps.up(2, 150, 60, 1100, limits)).toBeNull();
    // The first finger lifts after the second: still no tap (it was a pinch).
    expect(taps.up(1, 50, 60, 1150, limits)).toBeNull();

    taps.down(3, 10, 10, 2000);
    taps.down(4, 90, 10, 2010);
    expect(taps.up(3, 10, 10, 2100, limits)).toBeNull();
    expect(taps.up(4, 90, 10, 2110, limits)).toBeNull();
  });

  it("is ready for a new tap once every finger is up", () => {
    const taps = new TapTracker();
    taps.down(1, 0, 0, 0);
    taps.down(2, 5, 5, 10);
    taps.up(1, 0, 0, 20, limits);
    taps.up(2, 5, 5, 30, limits);
    taps.down(3, 70, 70, 1000);
    expect(taps.up(3, 70, 70, 1100, limits)).toBe("tap");
  });

  it("keeps the first finger's record when the second finger lifts first (no lost bookkeeping)", () => {
    const taps = new TapTracker();
    taps.down(1, 0, 0, 0);
    taps.down(2, 5, 5, 10);
    taps.up(2, 5, 5, 20, limits);
    // Another finger lands while the first is still down: the contact is still spoiled.
    taps.down(3, 9, 9, 30);
    expect(taps.up(3, 9, 9, 40, limits)).toBeNull();
    expect(taps.up(1, 0, 0, 50, limits)).toBeNull();
  });

  it("ignores a lift of a pointer it never saw, and a cancel spoils the contact", () => {
    const taps = new TapTracker();
    expect(taps.up(9, 0, 0, 10, limits)).toBeNull();
    taps.down(1, 0, 0, 0);
    taps.cancel(1);
    expect(taps.up(1, 0, 0, 10, limits)).toBeNull();
    taps.down(2, 0, 0, 100);
    expect(taps.up(2, 0, 0, 150, limits)).toBe("tap");
  });

  it("forgets everything on reset (a mouse button released outside the window)", () => {
    const taps = new TapTracker();
    taps.down(1, 0, 0, 0);
    taps.reset();
    taps.down(1, 40, 40, 100);
    expect(taps.up(1, 40, 40, 150, limits)).toBe("tap");
  });

  it("a mouse click may take as long as it likes but must not become a drag", () => {
    const taps = new TapTracker();
    const click = { maxDurationMs: Infinity, longPressMaxMs: Infinity, maxMovePx: 12 };
    taps.down(1, 0, 0, 0);
    expect(taps.up(1, 3, 0, 60_000, click)).toBe("tap");
    taps.down(1, 0, 0, 0);
    expect(taps.up(1, 30, 0, 100, click)).toBeNull();
  });

  it("a primary pointer down forgets a stale touch id (a pointerup that never came)", () => {
    const taps = new TapTracker();
    taps.down(1, 0, 0, 0, true);
    taps.down(2, 5, 5, 10);
    // Neither finger ever reported its lift; the next gesture starts with a primary pointer.
    taps.down(9, 70, 70, 1000, true);
    expect(taps.up(9, 70, 70, 1100, limits)).toBe("tap");
    // The stale ids are gone: their late lifts are ignored.
    expect(taps.up(1, 0, 0, 1200, limits)).toBeNull();
  });

  it("without the primary flag a second pointer still spoils the contact", () => {
    const taps = new TapTracker();
    taps.down(1, 0, 0, 0, true);
    taps.down(2, 5, 5, 10, false);
    expect(taps.up(1, 0, 0, 50, limits)).toBeNull();
  });
});
