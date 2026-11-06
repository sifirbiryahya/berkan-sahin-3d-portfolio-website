import { describe, expect, it } from "vitest";

import { HOUSE } from "@/config/builders";

import { doorGlowIntensity } from "./door";

const { edgeBrightness, focusHeightFraction } = HOUSE.door.glow;

describe("doorGlowIntensity: the room behind the door is lit, not flat", () => {
  it("is brightest at the bright spot, low and in the middle", () => {
    expect(doorGlowIntensity(0, focusHeightFraction)).toBeCloseTo(1);
  });

  it("falls to the edge brightness at the frame (sides, floor line corners, lintel)", () => {
    expect(doorGlowIntensity(1, focusHeightFraction)).toBeCloseTo(edgeBrightness);
    expect(doorGlowIntensity(-1, focusHeightFraction)).toBeCloseTo(edgeBrightness);
    expect(doorGlowIntensity(0, 1)).toBeCloseTo(edgeBrightness);
    expect(doorGlowIntensity(0, 0)).toBeCloseTo(edgeBrightness);
  });

  it("never goes dark or above full brightness anywhere in the doorway", () => {
    for (let ui = -10; ui <= 10; ui += 1) {
      for (let vi = 0; vi <= 10; vi += 1) {
        const value = doorGlowIntensity(ui / 10, vi / 10);
        expect(value).toBeGreaterThanOrEqual(edgeBrightness - 1e-9);
        expect(value).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  it("is symmetric left to right and darker towards the lintel than at the same height above the focus", () => {
    expect(doorGlowIntensity(0.4, 0.5)).toBeCloseTo(doorGlowIntensity(-0.4, 0.5));
    expect(doorGlowIntensity(0, 0.9)).toBeLessThan(doorGlowIntensity(0, 0.5));
  });
});
