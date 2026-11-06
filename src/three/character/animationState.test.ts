import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";

import { nextAnimation } from "./animationState";

const thresholds = CHARACTER.animation;

describe("nextAnimation", () => {
  it("starts walking above the enter speed and stops below the exit speed", () => {
    expect(nextAnimation("idle", 0, thresholds)).toBe("idle");
    expect(nextAnimation("idle", thresholds.walkEnterMps + 0.01, thresholds)).toBe("walk");
    expect(nextAnimation("walk", thresholds.walkExitMps - 0.01, thresholds)).toBe("idle");
    expect(nextAnimation("walk", 3, thresholds)).toBe("walk");
  });

  it("does not flicker between the two thresholds", () => {
    const between = (thresholds.walkEnterMps + thresholds.walkExitMps) / 2;
    expect(thresholds.walkExitMps).toBeLessThan(thresholds.walkEnterMps);
    expect(nextAnimation("idle", between, thresholds)).toBe("idle");
    expect(nextAnimation("walk", between, thresholds)).toBe("walk");
  });
});
