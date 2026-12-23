import { describe, expect, it } from "vitest";

import { COASTER, COASTER_LINE } from "@/config/lunapark/coaster";

import {
  createTrack,
  parkTrack,
  stepTrack,
  trackAtRest,
  trackHeight,
  type TrackParams,
  type TrackState,
} from "./trackMotion";

const DT = 1 / 60;
const params: TrackParams = {
  ...COASTER.motion,
  lengthM: COASTER_LINE.lengthM,
  heights: COASTER_LINE.points.map((point) => point.y),
  trainM: (COASTER.train.cars - 1) * COASTER.train.spacingM,
};

/** Runs the train for `seconds` or until `done`; returns the seconds it took and its fastest speed. */
function run(state: TrackState, keepRunning: boolean, seconds: number, done?: () => boolean) {
  let fastest = 0;
  let t = 0;
  while (t < seconds && !(done?.() ?? false)) {
    stepTrack(state, params, keepRunning, DT);
    fastest = Math.max(fastest, state.speed);
    t += DT;
  }
  return { seconds: t, fastest };
}

describe("the roller coaster's motion", () => {
  it("rests at the station while nobody rides", () => {
    const state = createTrack();
    run(state, false, 5);
    expect(trackAtRest(state)).toBe(true);
  });

  it("goes round in 20 to 40 seconds, pulled up the climbs and fast down the drops", () => {
    const state = createTrack();
    let highest = 0;
    let topSpeed = Infinity;
    let laps = 0;
    let before = 0;
    const lap = run(state, true, 90, () => {
      const y = trackHeight(params, state.s);
      if (y > highest) {
        highest = y;
        topSpeed = state.speed;
      }
      if (state.s < before) laps += 1;
      before = state.s;
      return laps > 0;
    });
    expect(lap.seconds).toBeGreaterThan(20);
    expect(lap.seconds).toBeLessThan(40);
    // Slow over the top; at the bottom no faster than the drop from there allows.
    expect(topSpeed).toBeLessThan(5);
    const drop = highest - Math.min(...params.heights);
    expect(lap.fastest).toBeGreaterThan(9);
    expect(lap.fastest).toBeLessThan(
      Math.sqrt(topSpeed ** 2 + 2 * params.gravityMps2 * drop) + 0.5,
    );
  });

  it("stops at the station from anywhere on the line, without a jolt or running back", () => {
    for (let from = 0.5; from < params.lengthM; from += 4.7) {
      const state = createTrack();
      run(state, true, 90, () => state.s >= from);
      let hardest = 0;
      let last = state.speed;
      let previous = state.s;
      let passes = 0;
      const { seconds } = run(state, false, 90, () => {
        if (state.speed > 0) hardest = Math.max(hardest, last - state.speed);
        last = state.speed;
        if (state.s < previous) passes += 1;
        previous = state.s;
        return trackAtRest(state);
      });
      expect(trackAtRest(state), `from ${from}`).toBe(true);
      expect(seconds).toBeLessThan(COASTER.stopTimeoutS);
      expect(passes).toBeLessThanOrEqual(2);
      expect(hardest / DT).toBeLessThan(params.brakeMps2 * 1.6);
    }
  });

  it("does not depend on the frame rate", () => {
    const fast = createTrack();
    const slow = createTrack();
    for (let i = 0; i < 600; i += 1) stepTrack(fast, params, true, 1 / 60);
    for (let i = 0; i < 200; i += 1) stepTrack(slow, params, true, 1 / 20);
    expect(Math.abs(fast.s - slow.s)).toBeLessThan(0.5);
  });

  it("is put at the station at once when parked", () => {
    const state = createTrack();
    run(state, true, 10);
    parkTrack(state);
    expect(trackAtRest(state)).toBe(true);
  });
});
