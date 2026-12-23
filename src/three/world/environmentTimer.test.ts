import { describe, expect, it } from "vitest";

import { ENVIRONMENT } from "@/config/lighting";

import {
  createEnvironmentTimer,
  environmentDue,
  environmentSettled,
  stepEnvironmentTimer,
} from "./environmentTimer";

const FRAME_S = 1 / 60;

describe("the environment light's timer", () => {
  it("waits until the scene has been up for a while, and again after a lost context", () => {
    const timer = createEnvironmentTimer();
    stepEnvironmentTimer(timer, ENVIRONMENT.deferS, false);
    expect(environmentSettled(timer)).toBe(false);
    stepEnvironmentTimer(timer, ENVIRONMENT.deferS, true);
    expect(environmentSettled(timer)).toBe(true);
    stepEnvironmentTimer(timer, FRAME_S, false);
    expect(environmentSettled(timer)).toBe(false);
  });

  it("is made at once the first time, then only for a changed sky and not too often", () => {
    const timer = createEnvironmentTimer();
    expect(environmentDue(timer, false, false)).toBe(true);
    expect(environmentDue(timer, true, true)).toBe(false);
    stepEnvironmentTimer(timer, ENVIRONMENT.regenerateS, true);
    expect(environmentDue(timer, true, false)).toBe(false);
    expect(environmentDue(timer, true, true)).toBe(true);
  });

  // The frame clock starts again at 0 after a pause: a long stay must not hold the next light back.
  it("follows a new time of day soon after a long stay", () => {
    const timer = createEnvironmentTimer();
    stepEnvironmentTimer(timer, 300, true);
    timer.sinceMadeS = 0;
    for (let s = 0; s < ENVIRONMENT.regenerateS + FRAME_S; s += FRAME_S) {
      stepEnvironmentTimer(timer, FRAME_S, true);
    }
    expect(environmentDue(timer, true, true)).toBe(true);
  });
});
