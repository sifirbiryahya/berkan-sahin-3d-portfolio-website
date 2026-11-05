import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";

import { nextAnimation, walkTimeScale } from "./animationState";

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

describe("walkTimeScale", () => {
  it("is 1 at the reference speed and proportional around it", () => {
    expect(walkTimeScale(4.5, 4.5)).toBe(1);
    expect(walkTimeScale(2.25, 4.5)).toBe(0.5);
    expect(walkTimeScale(9, 4.5)).toBe(2);
  });

  it("never runs backwards and survives a bad reference", () => {
    expect(walkTimeScale(-1, 4.5)).toBe(0);
    expect(walkTimeScale(3, 0)).toBe(1);
  });
});
