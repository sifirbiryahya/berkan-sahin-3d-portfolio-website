import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { degToRad } from "@/lib/geometry";

import {
  angleDifference,
  approachSpeed,
  brakingSpeedLimit,
  headingSpeedFactor,
  turnToward,
  wrapAngle,
} from "./steering";

const motion = CHARACTER.motion;
const turn = motion.turn;

describe("wrapAngle / angleDifference", () => {
  it("brings angles into (-PI, PI]", () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(Math.PI * 3)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-Math.PI * 3)).toBeCloseTo(Math.PI);
    expect(wrapAngle(Math.PI * 2 + 0.5)).toBeCloseTo(0.5);
    expect(wrapAngle(-0.5 - Math.PI * 4)).toBeCloseTo(-0.5);
  });

  it("takes the short way round", () => {
    expect(angleDifference(degToRad(170), degToRad(-170))).toBeCloseTo(degToRad(20));
    expect(angleDifference(degToRad(-170), degToRad(170))).toBeCloseTo(degToRad(-20));
    expect(angleDifference(1, 1)).toBe(0);
  });
});

describe("turnToward", () => {
  it("approaches the target and never overshoots it", () => {
    let yaw = 0;
    const target = degToRad(120);
    let previous = Infinity;
    for (let i = 0; i < 120; i += 1) {
      yaw = turnToward(yaw, target, turn, 1 / 60);
      const error = Math.abs(angleDifference(yaw, target));
      expect(error).toBeLessThanOrEqual(previous + 1e-12);
      previous = error;
    }
    expect(previous).toBeLessThan(degToRad(0.5));
  });

  it("turns the short way across the +-180 degree seam", () => {
    const yaw = turnToward(degToRad(170), degToRad(-170), turn, 1 / 60);
    expect(yaw).toBeGreaterThan(degToRad(170));
  });

  it("never turns faster than the maximum rate", () => {
    const dt = 1 / 60;
    const yaw = turnToward(0, Math.PI, { ...turn, smoothingPerS: 1000 }, dt);
    expect(Math.abs(yaw)).toBeCloseTo(degToRad(turn.maxRateDegPerS) * dt);
  });

  it("does not depend on the frame rate (smoothing region)", () => {
    const target = degToRad(40);
    let slow = 0;
    let fast = 0;
    for (let i = 0; i < 15; i += 1) slow = turnToward(slow, target, turn, 1 / 30);
    for (let i = 0; i < 30; i += 1) fast = turnToward(fast, target, turn, 1 / 60);
    expect(slow).toBeCloseTo(fast, 2);
  });
});

describe("headingSpeedFactor", () => {
  it("is 1 when facing the way and the minimum when turned far away", () => {
    expect(headingSpeedFactor(0, turn)).toBe(1);
    expect(headingSpeedFactor(degToRad(turn.slowdownAngleDeg), turn)).toBeCloseTo(
      turn.minSpeedFactor,
    );
    expect(headingSpeedFactor(Math.PI, turn)).toBeCloseTo(turn.minSpeedFactor);
  });

  it("falls steadily in between and ignores the sign", () => {
    const small = headingSpeedFactor(degToRad(10), turn);
    const large = headingSpeedFactor(degToRad(40), turn);
    expect(small).toBeGreaterThan(large);
    expect(headingSpeedFactor(degToRad(-40), turn)).toBeCloseTo(large);
  });
});

describe("brakingSpeedLimit", () => {
  it("is the speed from which the character can still stop in time", () => {
    const remaining = 3;
    const limit = brakingSpeedLimit(remaining, motion);
    expect((limit * limit) / (2 * motion.decelerationMps2)).toBeCloseTo(remaining);
  });

  it("never drops below the minimum approach speed", () => {
    expect(brakingSpeedLimit(0, motion)).toBe(motion.minApproachSpeedMps);
    expect(brakingSpeedLimit(-1, motion)).toBe(motion.minApproachSpeedMps);
  });
});

describe("approachSpeed", () => {
  it("accelerates and brakes at their own rates and stops at the goal speed", () => {
    expect(approachSpeed(0, 10, 14, 12, 0.1)).toBeCloseTo(1.4);
    expect(approachSpeed(5, 0, 14, 12, 0.1)).toBeCloseTo(3.8);
    expect(approachSpeed(0, 1, 14, 12, 1)).toBe(1);
    expect(approachSpeed(1, 0.5, 14, 12, 1)).toBe(0.5);
    expect(approachSpeed(2, 2, 14, 12, 1)).toBe(2);
  });
});
