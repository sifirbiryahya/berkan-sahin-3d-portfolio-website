import { describe, expect, it } from "vitest";

import { LOAD_PROGRESS_SHARES } from "@/config/scene";

import { combineProgress, createLoadTracker, type LoadPart } from "./loadProgress";

const PERCENT = 100;

describe("LOAD_PROGRESS_SHARES", () => {
  it("add up to 1", () => {
    const sum = Object.values(LOAD_PROGRESS_SHARES).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1);
  });
});

describe("combineProgress", () => {
  it("is 0 when nothing is done and 100 when everything is", () => {
    expect(combineProgress({ textures: 0, models: 0, build: 0, compile: 0 })).toBe(0);
    expect(combineProgress({ textures: 1, models: 1, build: 1, compile: 1 })).toBe(PERCENT);
  });

  it("weights each part by its share", () => {
    const { textures, models, build, compile } = LOAD_PROGRESS_SHARES;
    const none = { textures: 0, models: 0, build: 0, compile: 0 };
    expect(combineProgress({ ...none, textures: 1 })).toBe(Math.round(textures * PERCENT));
    expect(combineProgress({ ...none, models: 1 })).toBe(Math.round(models * PERCENT));
    expect(combineProgress({ ...none, build: 1 })).toBe(Math.round(build * PERCENT));
    expect(combineProgress({ ...none, compile: 1 })).toBe(Math.round(compile * PERCENT));
  });

  it("clamps out-of-range and broken values", () => {
    expect(combineProgress({ textures: 5, models: 0, build: -3, compile: Number.NaN })).toBe(
      Math.round(LOAD_PROGRESS_SHARES.textures * PERCENT),
    );
  });

  it("normalises shares that do not add up to 1 and survives all-zero shares", () => {
    const done = { textures: 1, models: 1, build: 1, compile: 1 };
    expect(combineProgress(done, { textures: 2, models: 2, build: 2, compile: 2 })).toBe(PERCENT);
    expect(combineProgress(done, { textures: 0, models: 0, build: 0, compile: 0 })).toBe(0);
  });
});

describe("createLoadTracker", () => {
  it("publishes a monotonic percentage whatever order the parts report in", () => {
    const published: number[] = [];
    const tracker = createLoadTracker((percent) => published.push(percent));
    const steps: [LoadPart, number][] = [
      ["textures", 0.2],
      ["textures", 0.1], // goes back: ignored
      ["textures", 0.7],
      ["textures", 1],
      ["models", 0.5],
      ["models", 1],
      ["build", 0],
      ["build", 0.5],
      ["build", 0.4], // goes back: ignored
      ["build", 1],
      ["compile", 1],
    ];
    for (const [part, fraction] of steps) tracker.report(part, fraction);

    expect(published.length).toBeGreaterThan(0);
    for (let i = 1; i < published.length; i += 1) {
      expect(published[i]).toBeGreaterThan(published[i - 1] ?? -1);
    }
    expect(published.at(-1)).toBe(PERCENT);
    expect(tracker.current()).toBe(PERCENT);
  });

  it("does not publish when the percentage did not change", () => {
    const published: number[] = [];
    const tracker = createLoadTracker((percent) => published.push(percent));
    tracker.report("build", 0);
    tracker.report("textures", 0);
    expect(published).toEqual([]);
  });

  it("reaches 100 even if a part reports before another starts (cached textures)", () => {
    const tracker = createLoadTracker(() => undefined);
    tracker.report("build", 1);
    tracker.report("compile", 1);
    tracker.report("models", 1);
    tracker.report("textures", 1);
    expect(tracker.current()).toBe(PERCENT);
  });
});
