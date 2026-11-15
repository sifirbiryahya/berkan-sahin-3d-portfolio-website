import { describe, expect, it } from "vitest";

import { CAROUSEL } from "@/config/lunapark/carousel";
import { RIDE_SIM } from "@/config/lunapark/rides";
import { SHIP } from "@/config/lunapark/ship";
import { WHEEL } from "@/config/lunapark/wheel";
import { FULL_TURN, degToRad } from "@/lib/geometry";

import {
  brakingDistance,
  createPendulum,
  createRotary,
  distanceToEntrance,
  isAtRest,
  isStopped,
  nextSlotAtEntrance,
  pendulumAngle,
  pendulumParams,
  pendulumPeriodS,
  rotaryParams,
  slotAngle,
  slotAtEntrance,
  stepPendulum,
  stepRotary,
  stopAtNextSlot,
  stopAtSlot,
  type PendulumState,
  type RotaryParams,
  type RotaryState,
  type SlotAhead,
} from "./rideMotion";

const DT = 1 / 60;
const wheel = rotaryParams(WHEEL.motion, WHEEL.cabinCount, RIDE_SIM.alignToleranceRad);
const carousel = rotaryParams(CAROUSEL.motion, CAROUSEL.horseCount, RIDE_SIM.alignToleranceRad);
const ship = pendulumParams(SHIP.armM, SHIP.gravityMps2, SHIP.motion);
/** Starting angles swept by the stopping tests (a prime step, so they meet every part of a slot). */
const SWEEP_STEP_RAD = 0.137;
const LIMIT_S = 120;

/** Runs a rotary ride until it has stopped; returns the seconds it took and whether it ever ran back or past its goal. */
function runToStop(
  state: RotaryState,
  params: RotaryParams,
): { seconds: number; backwards: boolean; overshot: boolean } {
  const goal = state.goal;
  let seconds = 0;
  let backwards = false;
  let overshot = false;
  while (!isStopped(state) && seconds < LIMIT_S) {
    const before = state.angle;
    stepRotary(state, params, DT);
    if (state.angle < before) backwards = true;
    if (state.angle > goal) overshot = true;
    seconds += DT;
  }
  return { seconds, backwards, overshot };
}

describe("the rotary rides' numbers", () => {
  it("turn once per period: the wheel in 90 s idle, 48 s ridden; the carousel in 20 s and 12 s", () => {
    expect(wheel.idleRadS).toBeCloseTo(FULL_TURN / 90, 9);
    expect(wheel.runRadS).toBeCloseTo(FULL_TURN / 48, 9);
    expect(carousel.idleRadS).toBeCloseTo(FULL_TURN / 20, 9);
    expect(carousel.runRadS).toBeCloseTo(FULL_TURN / 12, 9);
  });

  it("spreads the slots evenly round the ride", () => {
    expect(slotAngle(0, 12)).toBe(0);
    expect(slotAngle(3, 12)).toBeCloseTo(Math.PI / 2, 9);
    expect(slotAngle(11, 12)).toBeLessThan(FULL_TURN);
  });
});

describe("stepRotary (idle and run)", () => {
  it("eases up to the idle speed, and on to the ride speed when it runs", () => {
    const state = createRotary();
    for (let t = 0; t < 60; t += DT) stepRotary(state, wheel, DT);
    expect(state.speed).toBeCloseTo(wheel.idleRadS, 9);
    state.mode = "run";
    for (let t = 0; t < 60; t += DT) stepRotary(state, wheel, DT);
    expect(state.speed).toBeCloseTo(wheel.runRadS, 9);
    state.mode = "idle";
    for (let t = 0; t < 60; t += DT) stepRotary(state, wheel, DT);
    expect(state.speed).toBeCloseTo(wheel.idleRadS, 9);
  });

  it("never turns back and has no NaN", () => {
    const state = createRotary();
    let last = state.angle;
    for (let t = 0; t < 300; t += DT) {
      state.mode = Math.floor(t / 20) % 2 === 0 ? "run" : "idle";
      stepRotary(state, carousel, DT);
      expect(Number.isFinite(state.angle)).toBe(true);
      expect(state.angle).toBeGreaterThanOrEqual(last);
      last = state.angle;
    }
  });
});

describe("the slot at the entrance", () => {
  it("is the one that reaches it first going forward", () => {
    const out: SlotAhead = { slot: 0, distance: 0 };
    // At rest at angle 0 the slot 0 is there.
    expect(slotAtEntrance(0, wheel)).toBe(0);
    // A little way on, slot 11 (30 degrees behind) has gone past; slot 10 is next to arrive.
    const angle = degToRad(10);
    expect(slotAtEntrance(angle, wheel)).toBe(-1);
    nextSlotAtEntrance(angle, wheel, 0, out);
    // Going forward by `distance`, the chosen slot stands at the entrance.
    expect(slotAtEntrance(angle + out.distance, wheel)).toBe(out.slot);
    expect(out.distance).toBeGreaterThan(0);
    expect(out.distance).toBeLessThanOrEqual(slotAngle(1, wheel.slots));
    // Every other slot takes longer.
    for (let slot = 0; slot < wheel.slots; slot += 1) {
      expect(distanceToEntrance(angle, slot, wheel)).toBeGreaterThanOrEqual(out.distance - 1e-9);
    }
  });

  it("is not nearer than the ride needs to brake", () => {
    const out: SlotAhead = { slot: 0, distance: 0 };
    const braking = brakingDistance(wheel.runRadS, wheel.decelRadS2);
    for (let angle = 0; angle < FULL_TURN; angle += SWEEP_STEP_RAD) {
      nextSlotAtEntrance(angle, wheel, braking, out);
      expect(out.distance).toBeGreaterThanOrEqual(braking - 1e-9);
      expect(out.distance).toBeLessThan(braking + slotAngle(1, wheel.slots) + 1e-9);
    }
  });
});

describe("stopAt", () => {
  it.each([
    ["wheel", wheel],
    ["carousel", carousel],
  ] as const)(
    "the %s stops exactly at the next slot from any angle and speed, never back or past",
    (_, params) => {
      for (const mode of ["idle", "run"] as const) {
        for (let angle = 0; angle < FULL_TURN; angle += SWEEP_STEP_RAD) {
          const state = createRotary(angle);
          state.mode = mode;
          // Up to speed first.
          for (let t = 0; t < 60; t += DT) stepRotary(state, params, DT);
          stopAtNextSlot(state, params);
          expect(state.goal).toBeGreaterThanOrEqual(state.angle);
          const { seconds, backwards, overshot } = runToStop(state, params);
          expect(isStopped(state)).toBe(true);
          expect(backwards).toBe(false);
          expect(overshot).toBe(false);
          expect(state.angle).toBe(state.goal);
          expect(state.speed).toBe(0);
          // A slot stands at the entrance.
          expect(slotAtEntrance(state.angle, params)).toBeGreaterThanOrEqual(0);
          expect(seconds).toBeLessThan(RIDE_SIM.stopTimeoutS);
        }
      }
    },
  );

  it("brings the rider's own slot to the entrance, within the stop timeout, from any angle", () => {
    for (const [name, params] of [
      ["wheel", wheel],
      ["carousel", carousel],
    ] as const) {
      let worst = 0;
      for (let angle = 0; angle < FULL_TURN; angle += SWEEP_STEP_RAD) {
        for (const slot of [0, 5, 11]) {
          const state = createRotary(angle);
          state.mode = "run";
          for (let t = 0; t < 60; t += DT) stepRotary(state, params, DT);
          stopAtSlot(state, params, slot);
          const { seconds, backwards, overshot } = runToStop(state, params);
          expect(backwards, name).toBe(false);
          expect(overshot, name).toBe(false);
          expect(slotAtEntrance(state.angle, params), name).toBe(slot);
          worst = Math.max(worst, seconds);
        }
      }
      expect(worst, name).toBeLessThan(RIDE_SIM.stopTimeoutS);
      if (name === "wheel") {
        // The plan: the worst way down takes about 16 seconds.
        expect(worst).toBeGreaterThan(12);
      }
    }
  });

  it("stays where it is when the slot is already at the entrance and the ride is at rest", () => {
    const state = createRotary(0);
    stopAtSlot(state, wheel, 0);
    expect(state.goal).toBe(0);
    stepRotary(state, wheel, DT);
    expect(isStopped(state)).toBe(true);
    expect(state.angle).toBe(0);
  });
});

describe("the pendulum (the swinging ship)", () => {
  it("has the period of its arm: 2 pi sqrt(L / g), about 5.9 s for 8.5 m", () => {
    expect(pendulumPeriodS(8.5, 9.81)).toBeCloseTo(5.85, 1);
    expect(ship.periodS).toBeCloseTo(pendulumPeriodS(SHIP.armM, SHIP.gravityMps2), 9);
  });

  it("builds its swing up to 50 degrees in about 15 s, and no further", () => {
    const state: PendulumState = createPendulum();
    let peak = 0;
    let reachedAt = 0;
    for (let t = 0; t < 40; t += DT) {
      stepPendulum(state, ship, true, DT);
      peak = Math.max(peak, Math.abs(pendulumAngle(state, ship)));
      if (reachedAt === 0 && state.amplitude >= ship.maxAmplitudeRad) reachedAt = t;
      expect(state.amplitude).toBeLessThanOrEqual(ship.maxAmplitudeRad);
      expect(Number.isFinite(pendulumAngle(state, ship))).toBe(true);
    }
    expect(reachedAt).toBeGreaterThan(14);
    expect(reachedAt).toBeLessThan(16);
    expect(peak).toBeLessThanOrEqual(degToRad(50) + 1e-9);
    expect(peak).toBeGreaterThan(degToRad(49));
  });

  it("dies down when stopped and rests below half a degree", () => {
    const state: PendulumState = createPendulum();
    for (let t = 0; t < 30; t += DT) stepPendulum(state, ship, true, DT);
    let seconds = 0;
    let last = state.amplitude;
    while (!isAtRest(state) && seconds < 60) {
      stepPendulum(state, ship, false, DT);
      expect(state.amplitude).toBeLessThanOrEqual(last);
      last = state.amplitude;
      seconds += DT;
    }
    expect(isAtRest(state)).toBe(true);
    expect(pendulumAngle(state, ship)).toBe(0);
    expect(state.clock).toBe(0);
    expect(seconds).toBeLessThan(RIDE_SIM.stopTimeoutS);
  });

  it("rests when nobody rides", () => {
    const state: PendulumState = createPendulum();
    for (let t = 0; t < 30; t += DT) stepPendulum(state, ship, false, DT);
    expect(isAtRest(state)).toBe(true);
  });
});
