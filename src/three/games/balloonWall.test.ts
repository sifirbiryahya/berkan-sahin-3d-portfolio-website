import { describe, expect, it } from "vitest";

import { BALLOON_COUNT } from "@/config/lunapark/balloonRules";
import { BALLOON_STALL, BALLOON_WALL, stallPoint } from "@/config/lunapark/balloonStall";
import type { Vec3 } from "@/lib/geometry";

import {
  balloonMiddle,
  balloonSize,
  createBalloonWall,
  dartPose,
  pickBalloon,
  stepWall,
  type BalloonWall,
} from "./balloonWall";

const DT = 1 / 60;
const NONE_POPPED = Array.from({ length: BALLOON_COUNT }, () => false);
const zero = (): Vec3 => ({ x: 0, y: 0, z: 0 });
const { flightS } = BALLOON_WALL.dart;

function run(
  wall: BalloonWall,
  seconds: number,
  shot = { balloon: null as number | null, count: 0 },
  sliding = true,
  reduced = false,
): void {
  for (let t = 0; t < seconds; t += DT) stepWall(wall, shot, sliding, DT, reduced);
}

/** The ray from the visitor's side of the stall to a point of its frame. */
function pickAt(wall: BalloonWall, at: Vec3, popped: readonly boolean[] = NONE_POPPED) {
  const origin = stallPoint(0, 1.9, 5, zero());
  const to = stallPoint(at.x, at.y, at.z, zero());
  return pickBalloon(wall, popped, origin, {
    x: to.x - origin.x,
    y: to.y - origin.y,
    z: to.z - origin.z,
  });
}

describe("the wall of balloons", () => {
  it("hangs still, on the board, until a game is on", () => {
    const wall = createBalloonWall();
    const { center, size } = BALLOON_WALL.board;
    run(wall, 1, undefined, false);
    for (let index = 0; index < BALLOON_COUNT; index += 1) {
      const at = balloonMiddle(index, wall, zero());
      expect(at).toEqual(balloonMiddle(index, createBalloonWall(), zero()));
      expect(Math.abs(at.x - center.x)).toBeLessThan(size.x / 2);
      expect(Math.abs(at.y - center.y)).toBeLessThan(size.y / 2);
    }
  });

  it("slides its rows within the board while a game is on, and comes to rest after it", () => {
    const wall = createBalloonWall();
    let widest = 0;
    let moved = 0;
    const still = balloonMiddle(0, wall, zero()).x;
    for (let t = 0; t < BALLOON_WALL.slide.periodS * 3; t += DT) {
      stepWall(wall, { balloon: null, count: 0 }, true, DT, false);
      moved = Math.max(moved, Math.abs(balloonMiddle(0, wall, zero()).x - still));
      for (let index = 0; index < BALLOON_COUNT; index += 1) {
        widest = Math.max(widest, Math.abs(balloonMiddle(index, wall, zero()).x));
      }
    }
    expect(moved).toBeGreaterThan(BALLOON_WALL.slide.amplitudeM * 0.9);
    expect(widest).toBeLessThan(BALLOON_WALL.board.size.x / 2);
    run(wall, BALLOON_WALL.slide.periodS * 1.1, undefined, false);
    expect(balloonMiddle(0, wall, zero()).x).toBeCloseTo(still);
  });

  it("bursts a balloon when the dart gets there, not before", () => {
    const wall = createBalloonWall();
    const shot = { balloon: 4, count: 1 };
    stepWall(wall, shot, true, DT, false);
    expect(dartPose(wall, zero(), zero())).toBe(true);
    run(wall, flightS / 2, shot);
    expect(balloonSize(4, wall)).toBe(1);
    run(wall, flightS + BALLOON_WALL.pop.seconds, shot);
    expect(balloonSize(4, wall)).toBe(0);
    expect(balloonSize(5, wall)).toBe(1);
    expect(dartPose(wall, zero(), zero())).toBe(false);
  });

  it("loses no balloon to a second dart thrown while the first is in the air", () => {
    const wall = createBalloonWall();
    stepWall(wall, { balloon: 4, count: 1 }, true, DT, false);
    run(wall, 1, { balloon: 9, count: 2 });
    expect([4, 9].map((index) => balloonSize(index, wall))).toEqual([0, 0]);
  });

  it("hangs them all again for a new game", () => {
    const wall = createBalloonWall();
    run(wall, 1, { balloon: 4, count: 1 });
    stepWall(wall, { balloon: null, count: 0 }, false, DT, false);
    expect(balloonSize(4, wall)).toBe(1);
  });

  it("moves nothing under reduced motion: a balloon that is hit is simply gone", () => {
    const wall = createBalloonWall();
    const still = balloonMiddle(0, wall, zero());
    stepWall(wall, { balloon: 4, count: 1 }, true, DT, true);
    expect(dartPose(wall, zero(), zero())).toBe(false);
    expect(balloonSize(4, wall)).toBe(0);
    run(wall, 1, { balloon: 4, count: 1 }, true, true);
    expect(balloonMiddle(0, wall, zero())).toEqual(still);
  });
});

describe("reduced motion asked for while a dart flies", () => {
  it("lands the dart at once and the balloon is gone", () => {
    const wall = createBalloonWall();
    stepWall(wall, { balloon: 4, count: 1 }, true, DT, false);
    expect(dartPose(wall, zero(), zero())).toBe(true);
    stepWall(wall, { balloon: 4, count: 1 }, true, DT, true);
    expect(dartPose(wall, zero(), zero())).toBe(false);
    expect(balloonSize(4, wall)).toBe(0);
  });
});

describe("a click on the wall", () => {
  it("means the balloon it goes through, also while the rows slide", () => {
    const wall = createBalloonWall();
    run(wall, 1.3);
    for (let index = 0; index < BALLOON_COUNT; index += 1) {
      expect(pickAt(wall, balloonMiddle(index, wall, zero()))).toBe(index);
    }
  });

  it("is a miss on the board where a balloon is gone, and the dart flies there", () => {
    const wall = createBalloonWall();
    const at = balloonMiddle(7, wall, zero());
    const popped = NONE_POPPED.map((_, index) => index === 7);
    expect(pickAt(wall, at, popped)).toBe("miss");
    expect(wall.aim.x).toBeCloseTo(at.x);
    expect(wall.aim.y).toBeCloseTo(at.y);
  });

  it("is nothing beside the board or from behind it", () => {
    const wall = createBalloonWall();
    expect(pickAt(wall, { x: 3, y: 1.6, z: BALLOON_WALL.z })).toBeNull();
    const behind = stallPoint(0, 1.6, -4, zero());
    const way = { x: BALLOON_STALL.x - behind.x, y: 0, z: BALLOON_STALL.z - behind.z };
    expect(pickBalloon(wall, NONE_POPPED, behind, way)).toBeNull();
  });
});
