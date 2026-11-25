import { describe, expect, it } from "vitest";

import { ADVENTURER_LEG } from "../adventurer";
import { CHARACTER } from "../character";
import { NAV } from "../navigation";
import { HANG_FEET_HEIGHT_M } from "./apparatus";
import { MONKEY_BARS, MONKEY_BARS_RUNG_Y, SLIDE, SWING_SET } from "./equipment";
import { CHARACTER_DRAWN, gripHeightM, hangFeetHeightM } from "./fit";

const HANG = CHARACTER.pose.postures.hang;

/** Room kept between the soles of a hanging body and the ground, and over a walker's head under the bars. */
const MIN_FEET_CLEARANCE_M = 0.5;
const HEAD_CLEARANCE_M = 0.3;
/** The arms straight up. */
const ARMS_UP_DEG = -180;

describe("the character as it is drawn", () => {
  it("is 1.3 times the model, about 2.3 m", () => {
    expect(CHARACTER_DRAWN.heightM).toBeCloseTo(CHARACTER.body.heightM * CHARACTER.scale, 9);
    expect(CHARACTER_DRAWN.heightM).toBeGreaterThan(2.2);
  });

  it("reaches higher with the arms raised further", () => {
    expect(gripHeightM(ARMS_UP_DEG, 0)).toBeGreaterThan(gripHeightM(HANG.upperArmDeg, 0));
    expect(gripHeightM(HANG.upperArmDeg, 0)).toBeGreaterThan(CHARACTER_DRAWN.shoulderM);
    // Straight up: shoulder plus the whole arm, the head is below the hands.
    expect(gripHeightM(ARMS_UP_DEG, 0)).toBeGreaterThan(CHARACTER_DRAWN.heightM);
  });
});

describe("the monkey bars against the character", () => {
  const grip = gripHeightM(HANG.upperArmDeg, HANG.forearmDeg);

  it("holds the hands at the rungs and the feet clear of the ground when it hangs", () => {
    expect(HANG_FEET_HEIGHT_M + grip).toBeCloseTo(MONKEY_BARS_RUNG_Y, 9);
    expect(HANG_FEET_HEIGHT_M).toBeGreaterThanOrEqual(MIN_FEET_CLEARANCE_M);
  });

  it("has its rungs over a walker's head and within reach from the step", () => {
    expect(MONKEY_BARS.heightM).toBeGreaterThanOrEqual(CHARACTER_DRAWN.heightM + HEAD_CLEARANCE_M);
    const reachFromStep = MONKEY_BARS.step.height + gripHeightM(ARMS_UP_DEG, 0);
    expect(reachFromStep).toBeGreaterThanOrEqual(MONKEY_BARS_RUNG_Y);
  });

  it("makes the step's top as high as the hanging soles, so the hands reach the first rung without the body sinking", () => {
    // The step used to be 0.65 m, the hang 0.601 m: the body dropped 5 cm while the hands took hold.
    expect(MONKEY_BARS.step.height).toBeCloseTo(HANG_FEET_HEIGHT_M, 9);
    expect(MONKEY_BARS.step.height + grip).toBeCloseTo(MONKEY_BARS_RUNG_Y, 9);
    expect(hangFeetHeightM(MONKEY_BARS_RUNG_Y, HANG.upperArmDeg, HANG.forearmDeg)).toBeCloseTo(
      HANG_FEET_HEIGHT_M,
      9,
    );
  });

  it("keeps the head under the hands while hanging", () => {
    expect(grip).toBeGreaterThan(CHARACTER_DRAWN.heightM);
  });

  it("has rails far enough apart for the body and rungs close enough for a hand to change over", () => {
    expect(MONKEY_BARS.railSpread * 2).toBeGreaterThanOrEqual(NAV.agent.radiusM);
    expect(MONKEY_BARS.rungSpacing).toBeLessThanOrEqual(CHARACTER_DRAWN.shoulderM / 2);
  });
});

describe("the slide against the character", () => {
  const stride = ADVENTURER_LEG.thighM * CHARACTER.scale;

  it("has rungs a step apart, up to a platform and a chute the body fits", () => {
    const gap = SLIDE.platform.height / (SLIDE.ladder.rungs + 1);
    expect(gap).toBeLessThanOrEqual(stride);
    expect(SLIDE.ladder.width).toBeGreaterThanOrEqual(NAV.agent.radiusM * 2);
    expect(SLIDE.chute.width).toBeGreaterThanOrEqual(NAV.agent.radiusM * 2);
    expect(SLIDE.platform.size).toBeGreaterThanOrEqual(NAV.agent.radiusM * 2);
  });

  it("has a chute that slopes down gently enough to slide, not to fall", () => {
    const slopeDeg = (Math.asin(SLIDE.platform.height / SLIDE.chute.length) * 180) / Math.PI;
    expect(slopeDeg).toBeGreaterThan(20);
    expect(slopeDeg).toBeLessThan(45);
  });
});

describe("the swings against the character", () => {
  it("holds the seats a body's width apart", () => {
    expect(SWING_SET.seats.spacing).toBeGreaterThanOrEqual(SWING_SET.seats.width + 0.5);
  });
});
