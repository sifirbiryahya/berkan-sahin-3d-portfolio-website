import { describe, expect, it } from "vitest";

import { LOADING_DISPLAY, LOADING_STAGES, PROGRESS_MAX_PERCENT } from "@/config/scene";

import { loadingStageLabel, needleAngleDeg, stepDisplayedProgress } from "./loadingDisplay";

describe("loadingStageLabel", () => {
  it("names the stage the percentage is in, in order", () => {
    const labels = LOADING_STAGES.map((stage) => stage.label);
    expect(loadingStageLabel(0)).toBe(labels[0]);
    expect(loadingStageLabel(LOADING_STAGES[0].untilPercent - 1)).toBe(labels[0]);
    expect(loadingStageLabel(LOADING_STAGES[0].untilPercent)).toBe(labels[1]);
    expect(loadingStageLabel(LOADING_STAGES[1].untilPercent)).toBe(labels[2]);
  });

  it("keeps the last label at and past 100 %", () => {
    const last = LOADING_STAGES[2].label;
    expect(loadingStageLabel(PROGRESS_MAX_PERCENT)).toBe(last);
    expect(loadingStageLabel(PROGRESS_MAX_PERCENT + 50)).toBe(last);
  });

  it("has stage ends that grow and finish at 100 %", () => {
    const ends = LOADING_STAGES.map((stage) => stage.untilPercent);
    expect([...ends].sort((a, b) => a - b)).toEqual(ends);
    expect(ends[ends.length - 1]).toBe(PROGRESS_MAX_PERCENT);
  });
});

describe("stepDisplayedProgress", () => {
  it("moves towards the target without passing it", () => {
    const next = stepDisplayedProgress(10, 60, 0.1);
    expect(next).toBeGreaterThan(10);
    expect(next).toBeLessThanOrEqual(60);
  });

  it("never moves slower than the minimum speed", () => {
    const dt = 0.5;
    const farTarget = 90;
    const next = stepDisplayedProgress(50, farTarget, dt);
    expect(next - 50).toBeGreaterThanOrEqual(LOADING_DISPLAY.minSpeedPerSecond * dt - 1e-9);
  });

  it("catches up fast once the real percentage is complete", () => {
    let value = 10;
    let frames = 0;
    while (value < PROGRESS_MAX_PERCENT && frames < 1000) {
      value = stepDisplayedProgress(value, PROGRESS_MAX_PERCENT, 1 / 60);
      frames += 1;
    }
    // About finishSeconds at 60 Hz (the easing only makes it faster).
    expect(frames / 60).toBeLessThanOrEqual(LOADING_DISPLAY.finishSeconds + 0.1);
  });

  it("eases: a long gap closes faster than a short one", () => {
    const farAdvance = stepDisplayedProgress(0, 100, 0.1) - 0;
    const nearAdvance = stepDisplayedProgress(90, 100, 0.1) - 90;
    expect(farAdvance).toBeGreaterThan(nearAdvance);
  });

  it("lands exactly on the target and then stays", () => {
    let value = 0;
    for (let i = 0; i < 1000; i += 1) value = stepDisplayedProgress(value, 72, 1 / 60);
    expect(value).toBe(72);
    expect(stepDisplayedProgress(72, 72, 1 / 60)).toBe(72);
  });

  it("is monotonic on the way up", () => {
    let value = 0;
    for (let i = 0; i < 300; i += 1) {
      const next = stepDisplayedProgress(value, 100, 1 / 60);
      expect(next).toBeGreaterThanOrEqual(value);
      value = next;
    }
  });

  it("follows a lower target at once (a new load starts over)", () => {
    expect(stepDisplayedProgress(80, 5, 1 / 60)).toBe(5);
  });

  it("does not move on a zero or negative frame time (it only snaps when already close)", () => {
    expect(stepDisplayedProgress(20, 80, 0)).toBe(20);
    expect(stepDisplayedProgress(20, 80, -1)).toBe(20);
  });

  it("returns 0 for values that are not numbers", () => {
    expect(stepDisplayedProgress(Number.NaN, 50, 0.1)).toBe(0);
    expect(stepDisplayedProgress(10, Number.POSITIVE_INFINITY, 0.1)).toBe(0);
  });
});

describe("needleAngleDeg", () => {
  it("starts off north and ends on north", () => {
    expect(needleAngleDeg(0)).toBe(-LOADING_DISPLAY.needleStartOffsetDeg);
    expect(needleAngleDeg(PROGRESS_MAX_PERCENT)).toBeCloseTo(0, 10);
  });

  it("swings steadily and clamps outside 0..100", () => {
    expect(needleAngleDeg(50)).toBeCloseTo(-LOADING_DISPLAY.needleStartOffsetDeg / 2, 10);
    expect(needleAngleDeg(-20)).toBe(needleAngleDeg(0));
    expect(needleAngleDeg(250)).toBeCloseTo(0, 10);
  });
});
