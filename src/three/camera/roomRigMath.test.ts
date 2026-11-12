import { describe, expect, it } from "vitest";

import { viewFrame } from "./roomRigMath";

describe("viewFrame", () => {
  it("is the canvas when nothing covers it", () => {
    const frame = viewFrame(1440, 900, { left: 0, top: 0, right: 0, bottom: 0 }, 0.3);

    expect(frame.width).toBe(1440);
    expect(frame.height).toBe(900);
    expect(frame.offsetX).toBeCloseTo(0);
    expect(frame.offsetY).toBeCloseTo(0);
  });

  it("is the part beside a sidebar and above a bottom bar", () => {
    const frame = viewFrame(1440, 900, { left: 288, top: 0, right: 0, bottom: 80 }, 0.3);

    expect(frame.width).toBe(1152);
    expect(frame.height).toBe(820);
    expect(frame.offsetX).toBe(-288);
    expect(frame.offsetY).toBeCloseTo(0);
  });

  it("writes into the object it is given and returns it (nothing is allocated per frame)", () => {
    const out = { width: 0, height: 0, offsetX: 0, offsetY: 0 };
    const frame = viewFrame(1440, 900, { left: 288, top: 0, right: 0, bottom: 80 }, 0.3, out);

    expect(frame).toBe(out);
    expect(out).toMatchObject({ width: 1152, height: 820, offsetX: -288 });
  });

  it("never collapses under absurd insets", () => {
    const frame = viewFrame(400, 800, { left: 390, top: 0, right: 390, bottom: 900 }, 0.3);

    expect(frame.width).toBeCloseTo(120);
    expect(frame.height).toBeCloseTo(240);
    expect(-frame.offsetX + frame.width).toBeLessThanOrEqual(400);
    expect(-frame.offsetY + frame.height).toBeLessThanOrEqual(800);
  });
});
