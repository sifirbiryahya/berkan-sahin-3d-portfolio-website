import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { degToRad } from "@/lib/geometry";

import {
  createFollower,
  remainingDistance,
  startPath,
  stepFollower,
  type FollowerState,
} from "./follower";

const motion = CHARACTER.motion;
/** A walk this long is run (docs/adr/0019): the top speed is the running speed. */
const TOP_SPEED = motion.run.speedMps;

function run(state: FollowerState, seconds: number, dt: number): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps && state.moving; i += 1) stepFollower(state, dt);
}

describe("createFollower / startPath", () => {
  it("starts idle at the given place", () => {
    const state = createFollower(1, 2, 0.5);
    expect(state).toMatchObject({ x: 1, z: 2, yaw: 0.5, speed: 0, moving: false });
    stepFollower(state, 0.1);
    expect(state).toMatchObject({ x: 1, z: 2, speed: 0, moving: false });
  });

  it("skips the legs that coincide with the current position", () => {
    const state = createFollower(0, 0);
    startPath(state, [
      { x: 0, z: 0 },
      { x: 0, z: 5 },
    ]);
    expect(state.moving).toBe(true);
    expect(state.next).toBe(1);
  });

  it("stays put, with no speed, when there is nothing to walk", () => {
    const state = createFollower(0, 0);
    state.speed = 3;
    startPath(state, [{ x: 0.001, z: 0 }]);
    expect(state.moving).toBe(false);
    expect(state.speed).toBe(0);
    startPath(state, []);
    expect(state.moving).toBe(false);
  });
});

describe("stepFollower", () => {
  it("ignores a step of no time and an idle follower", () => {
    const state = createFollower(0, 0);
    startPath(state, [
      { x: 0, z: 0 },
      { x: 0, z: 10 },
    ]);
    stepFollower(state, 0);
    expect(state).toMatchObject({ x: 0, z: 0, speed: 0 });
  });

  it("accelerates up to the top speed along a long straight walk, then brakes and stops on the point", () => {
    const state = createFollower(0, 0);
    state.yaw = 0;
    startPath(state, [
      { x: 0, z: 0 },
      { x: 0, z: 40 },
    ]);
    let top = 0;
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 30 && state.moving; i += 1) {
      stepFollower(state, dt);
      top = Math.max(top, state.speed);
    }
    expect(state.moving).toBe(false);
    // 40 m is a long walk: it is run.
    expect(top).toBeCloseTo(TOP_SPEED, 5);
    expect(state.x).toBe(0);
    expect(state.z).toBe(40);
    expect(state.speed).toBe(0);
  });

  it("never exceeds the top speed or the acceleration limits (before the final stop)", () => {
    const state = createFollower(0, 0);
    startPath(state, [
      { x: 0, z: 0 },
      { x: 8, z: 14 },
      { x: -6, z: 20 },
    ]);
    const dt = 1 / 60;
    let previous = 0;
    while (state.moving) {
      stepFollower(state, dt);
      expect(state.speed).toBeLessThanOrEqual(TOP_SPEED + 1e-9);
      if (state.moving) {
        const change = state.speed - previous;
        expect(change).toBeLessThanOrEqual(motion.accelerationMps2 * dt + 1e-9);
        expect(-change).toBeLessThanOrEqual(motion.decelerationMps2 * dt + 1e-9);
      }
      previous = state.speed;
    }
  });

  it("stays on the polyline: it passes through every corner", () => {
    const state = createFollower(0, 0);
    const corner = { x: 10, z: 0 };
    startPath(state, [{ x: 0, z: 0 }, corner, { x: 10, z: 10 }]);
    let closest = Infinity;
    const dt = 1 / 60;
    while (state.moving) {
      stepFollower(state, dt);
      closest = Math.min(closest, Math.hypot(state.x - corner.x, state.z - corner.z));
      // Always on one of the two legs.
      const onFirst = Math.abs(state.z) < 1e-9 && state.x <= 10 + 1e-9;
      const onSecond = Math.abs(state.x - 10) < 1e-9 && state.z >= -1e-9;
      expect(onFirst || onSecond).toBe(true);
    }
    // Corners fall inside a step, so the samples come within one step of it.
    expect(closest).toBeLessThan(motion.maxSpeedMps / 60);
  });

  it("turns the body toward the walking direction, the short way", () => {
    const state = createFollower(0, 0, degToRad(170));
    startPath(state, [
      { x: 0, z: 0 },
      { x: -10, z: 0 },
    ]); // towards -x: yaw -90 degrees
    let smallest = Infinity;
    for (let i = 0; i < 24; i += 1) {
      stepFollower(state, 1 / 60);
      smallest = Math.min(smallest, Math.abs(state.yaw));
    }
    // 170 -> -90 is a 100 degree turn through 180, never through 0 (which would be 260 degrees).
    expect(smallest).toBeGreaterThan(degToRad(85));
    expect(state.yaw).toBeCloseTo(degToRad(-90), 1);
  });

  it("moves slower while the body still faces away, and faster once it faces the way", () => {
    const away = createFollower(0, 0, Math.PI);
    startPath(away, [
      { x: 0, z: 0 },
      { x: 0, z: 30 },
    ]);
    const facing = createFollower(0, 0, 0);
    startPath(facing, [
      { x: 0, z: 0 },
      { x: 0, z: 30 },
    ]);
    for (let i = 0; i < 12; i += 1) {
      stepFollower(away, 1 / 60);
      stepFollower(facing, 1 / 60);
    }
    expect(away.z).toBeLessThan(facing.z);
  });

  it("reaches the same end at 30, 60 and 144 Hz in about the same time", () => {
    const times: number[] = [];
    for (const hz of [30, 60, 144]) {
      const state = createFollower(0, 0);
      startPath(state, [
        { x: 0, z: 0 },
        { x: 12, z: 5 },
        { x: -3, z: 18 },
      ]);
      let t = 0;
      while (state.moving && t < 60) {
        stepFollower(state, 1 / hz);
        t += 1 / hz;
      }
      expect(state).toMatchObject({ x: -3, z: 18, moving: false });
      times.push(t);
    }
    const [slow, mid, fast] = times;
    expect(Math.abs((slow ?? 0) - (fast ?? 0))).toBeLessThan(0.15);
    expect(Math.abs((mid ?? 0) - (fast ?? 0))).toBeLessThan(0.1);
  });

  it("ends a one-point-short walk by snapping onto the last point", () => {
    const state = createFollower(0, 0);
    startPath(state, [
      { x: 0, z: 0 },
      { x: 0, z: motion.arriveEpsilonM / 2 },
    ]);
    // Start is within epsilon of the only leg: nothing to walk.
    expect(state.moving).toBe(false);
    const close = createFollower(0, 0);
    startPath(close, [
      { x: 0, z: 0 },
      { x: 0, z: 0.5 },
    ]);
    run(close, 5, 1 / 60);
    expect(close.z).toBe(0.5);
    expect(close.moving).toBe(false);
  });

  it("copes with a long frame by clamping the step to the remaining distance", () => {
    const state = createFollower(0, 0);
    startPath(state, [
      { x: 0, z: 0 },
      { x: 0, z: 0.2 },
    ]);
    state.speed = motion.maxSpeedMps;
    stepFollower(state, 0.1);
    expect(state.z).toBeLessThanOrEqual(0.2 + 1e-9);
  });
});

describe("replanning while walking", () => {
  it("keeps position, speed and facing when a new walk starts mid-stride", () => {
    const state = createFollower(0, 0);
    startPath(state, [
      { x: 0, z: 0 },
      { x: 0, z: 40 },
    ]);
    run(state, 1, 1 / 60);
    const before = { x: state.x, z: state.z, speed: state.speed, yaw: state.yaw };
    expect(before.speed).toBeGreaterThan(1);

    startPath(state, [
      { x: state.x, z: state.z },
      { x: 20, z: state.z + 5 },
    ]);
    expect(state.moving).toBe(true);
    expect({ x: state.x, z: state.z, speed: state.speed, yaw: state.yaw }).toEqual(before);

    stepFollower(state, 1 / 60);
    // One step later nothing jumped: it moved no more than a step at its speed.
    expect(Math.hypot(state.x - before.x, state.z - before.z)).toBeLessThanOrEqual(
      TOP_SPEED / 60 + 1e-9,
    );
    run(state, 30, 1 / 60);
    expect(state).toMatchObject({ x: 20, z: before.z + 5, moving: false });
  });

  it("reports the distance left along all remaining legs", () => {
    const state = createFollower(0, 0);
    startPath(state, [
      { x: 0, z: 0 },
      { x: 3, z: 4 },
      { x: 3, z: 10 },
    ]);
    expect(remainingDistance(state)).toBeCloseTo(5 + 6);
    stepFollower(state, 0.1);
    expect(remainingDistance(state)).toBeLessThan(11);
  });
});

describe("running a long walk (docs/adr/0019)", () => {
  const { run: running } = CHARACTER.motion;

  /** The highest speed reached on a straight walk of `lengthM`, and the speed with `tailM` left. */
  function speeds(lengthM: number, tailM: number): { top: number; atTail: number } {
    const state = createFollower(0, 0, 0);
    startPath(state, [{ x: 0, z: lengthM }]);
    let top = 0;
    let atTail = 0;
    const dt = 1 / 120;
    while (state.moving) {
      stepFollower(state, dt);
      top = Math.max(top, state.speed);
      if (atTail === 0 && remainingDistance(state) <= tailM) atTail = state.speed;
    }
    return { top, atTail };
  }

  it("runs a walk at least minPathM long, and walks a shorter one", () => {
    expect(speeds(running.minPathM + 10, 0).top).toBeCloseTo(running.speedMps, 6);
    expect(speeds(running.minPathM - 1, 0).top).toBeLessThanOrEqual(motion.maxSpeedMps + 1e-9);
  });

  it("walks the last metres of a run", () => {
    const { atTail } = speeds(running.minPathM * 2, running.endWalkM / 2);
    expect(atTail).toBeLessThanOrEqual(motion.maxSpeedMps + 1e-9);
  });

  it("never runs without a run setting (the animals' gaits)", () => {
    const state = createFollower(0, 0, 0);
    const {
      maxSpeedMps,
      accelerationMps2,
      decelerationMps2,
      arriveEpsilonM,
      minApproachSpeedMps,
      turn,
    } = motion;
    const gait = {
      maxSpeedMps,
      accelerationMps2,
      decelerationMps2,
      arriveEpsilonM,
      minApproachSpeedMps,
      turn,
    };
    startPath(state, [{ x: 0, z: 100 }], gait);
    expect(state.running).toBe(false);
  });
});
