import { describe, expect, it } from "vitest";

import { CHARACTER } from "@/config/character";
import { degToRad } from "@/lib/geometry";

import { gridFromMap } from "../navigation/gridFixtures";
import { stepFollower } from "../movement/follower";
import { angleDifference } from "../movement/steering";
import { startGesture } from "./gesture";
import {
  createPlayerSim,
  finishMotion,
  leaveApparatus,
  moveOrPlace,
  placePlayer,
  requestMove,
  stepTurn,
  stopPlayer,
  turnPlayerTo,
  walkStraight,
} from "./playerSim";

const grid = gridFromMap([
  "............",
  "............",
  "....####....",
  "....####....",
  "............",
  "............",
]);

describe("createPlayerSim", () => {
  it("stands idle at the spawn point, facing the configured way", () => {
    const sim = createPlayerSim({ x: 1.5, y: 0, z: 4.5 }, 180);
    expect(sim.follower).toMatchObject({ x: 1.5, z: 4.5, speed: 0, moving: false });
    expect(sim.follower.yaw).toBeCloseTo(Math.PI);
    expect(sim.target).toEqual({ x: 1.5, z: 4.5 });
    expect(sim.moveVersion).toBe(0);
  });
});

describe("placePlayer", () => {
  it("jumps to the point facing the given way, stopped, and tells the camera to snap", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    requestMove(sim, grid, { x: 11.5, z: 0.5 });
    for (let i = 0; i < 20; i += 1) stepFollower(sim.follower, 1 / 60);
    expect(sim.follower.moving).toBe(true);

    placePlayer(sim, { x: 8.5, z: 5.5 }, 90);

    expect(sim.follower).toMatchObject({ x: 8.5, z: 5.5, speed: 0, moving: false });
    expect(sim.follower.yaw).toBeCloseTo(Math.PI / 2);
    expect(sim.target).toEqual({ x: 8.5, z: 5.5 });
    expect(sim.placeVersion).toBe(1);
    // The walk that was running is gone: stepping does not move the character.
    stepFollower(sim.follower, 1 / 60);
    expect(sim.follower).toMatchObject({ x: 8.5, z: 5.5 });
  });

  it("does not restart the target marker", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    placePlayer(sim, { x: 3.5, z: 3.5 }, 0);
    expect(sim.moveVersion).toBe(0);
  });
});

describe("finishMotion (less motion asked for in the middle of one)", () => {
  it("ends a walk where it was going, facing the way it came in, without a jump of the camera", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    requestMove(sim, grid, { x: 11.5, z: 5.5 });
    for (let i = 0; i < 20; i += 1) stepFollower(sim.follower, 1 / 60);
    const { moveVersion, placeVersion } = sim;
    const end = sim.follower.waypoints.at(-1)!;
    const before = sim.follower.waypoints.at(-2) ?? { x: sim.follower.x, z: sim.follower.z };

    finishMotion(sim);

    expect(sim.follower).toMatchObject({ x: end.x, z: end.z, speed: 0, moving: false });
    expect(sim.follower.yaw).toBeCloseTo(Math.atan2(end.x - before.x, end.z - before.z));
    expect(sim.target).toEqual({ x: end.x, z: end.z });
    // The same walk, arrived: what waits for it (a seat, a door) is not called off.
    expect(sim).toMatchObject({ moveVersion, placeVersion });
  });

  it("finishes a turn on the spot at once", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    turnPlayerTo(sim, 90);
    finishMotion(sim);
    expect(sim.follower.yaw).toBeCloseTo(Math.PI / 2);
    expect(sim.turnTo).toBeNull();
  });

  it("changes nothing for a character that stands, or that the keys walk", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 45);
    sim.follower.speed = 2;
    finishMotion(sim);
    expect(sim.follower).toMatchObject({ x: 0.5, z: 0.5, speed: 2, moving: false });
    expect(sim.follower.yaw).toBeCloseTo(Math.PI / 4);
  });
});

describe("stopPlayer", () => {
  it("stops a walk in progress on the spot and makes that the target", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    requestMove(sim, grid, { x: 11.5, z: 0.5 });
    for (let i = 0; i < 20; i += 1) stepFollower(sim.follower, 1 / 60);
    const here = { x: sim.follower.x, z: sim.follower.z };

    stopPlayer(sim);
    stepFollower(sim.follower, 1 / 60);

    expect(sim.follower).toMatchObject({ ...here, moving: false, speed: 0 });
    expect(sim.target).toEqual(here);
  });
});

describe("requestMove", () => {
  it("starts a walk to the clicked point and counts the click", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    expect(requestMove(sim, grid, { x: 10.5, z: 0.5 })).toBe(true);
    expect(sim.follower.moving).toBe(true);
    expect(sim.target).toEqual({ x: 10.5, z: 0.5 });
    expect(sim.moveVersion).toBe(1);
  });

  it("moves a click on an obstacle to the nearest free place and reports that as the target", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    requestMove(sim, grid, { x: 5.5, z: 2.5 });
    expect(grid.blocked[2 * grid.cols + 5]).toBe(1);
    expect(sim.target).not.toEqual({ x: 5.5, z: 2.5 });
    while (sim.follower.moving) stepFollower(sim.follower, 1 / 60);
    expect(sim.follower.x).toBeCloseTo(sim.target.x);
    expect(sim.follower.z).toBeCloseTo(sim.target.z);
  });

  it("replaces a walk in progress from the place the character has reached", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    requestMove(sim, grid, { x: 11.5, z: 0.5 });
    for (let i = 0; i < 30; i += 1) stepFollower(sim.follower, 1 / 60);
    const here = { x: sim.follower.x, z: sim.follower.z, speed: sim.follower.speed };
    expect(here.x).toBeGreaterThan(0.6);

    requestMove(sim, grid, { x: 0.5, z: 5.5 });
    expect(sim.moveVersion).toBe(2);
    expect(sim.follower).toMatchObject(here);
    expect(sim.follower.moving).toBe(true);
    while (sim.follower.moving) stepFollower(sim.follower, 1 / 60);
    expect(sim.follower.x).toBeCloseTo(0.5);
    expect(sim.follower.z).toBeCloseTo(5.5);
  });

  it("reports failure and changes nothing when the grid has no free cell", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    expect(requestMove(sim, gridFromMap(["##"]), { x: 1, z: 0.5 })).toBe(false);
    expect(sim.moveVersion).toBe(0);
    expect(sim.follower.moving).toBe(false);
  });
});

describe("walkStraight", () => {
  it("walks a straight line over blocked cells (a door is a wall to the grid) and stops there", () => {
    const sim = createPlayerSim({ x: 3.5, y: 0, z: 0.5 }, 0);
    walkStraight(sim, { x: 5.5, z: 2.5 });
    expect(sim.follower.moving).toBe(true);
    expect(sim.moveVersion).toBe(0);
    while (sim.follower.moving) stepFollower(sim.follower, 1 / 60);
    expect(sim.follower.x).toBeCloseTo(5.5);
    expect(sim.follower.z).toBeCloseTo(2.5);
    expect(sim.target).toEqual({ x: 5.5, z: 2.5 });
  });
});

describe("moveOrPlace", () => {
  it("walks when motion is allowed", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    expect(moveOrPlace(sim, grid, { x: 10.5, z: 0.5 }, false)).toBe(true);
    expect(sim.follower.moving).toBe(true);
  });

  it("places the character at the end of the route under reduced motion, facing the way it went", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    expect(moveOrPlace(sim, grid, { x: 10.5, z: 0.5 }, true)).toBe(true);
    expect(sim.follower).toMatchObject({ x: 10.5, z: 0.5, moving: false, speed: 0 });
    expect(sim.follower.yaw).toBeCloseTo(Math.PI / 2);
    expect(sim.moveVersion).toBe(1);
    expect(sim.placeVersion).toBe(1);
    expect(sim.target).toEqual({ x: 10.5, z: 0.5 });
  });

  it("places it at the nearest free place when the click is on an obstacle", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    moveOrPlace(sim, grid, { x: 5.5, z: 2.5 }, true);
    const index = Math.floor(sim.follower.z) * grid.cols + Math.floor(sim.follower.x);
    expect(grid.blocked[index]).toBe(0);
    expect(sim.follower.moving).toBe(false);
  });

  it("keeps its facing when the click is where it already stands", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 90);
    expect(moveOrPlace(sim, grid, { x: 0.5, z: 0.5 }, true)).toBe(true);
    expect(sim.follower.yaw).toBeCloseTo(Math.PI / 2);
  });

  it("reports failure and changes nothing when there is no free cell", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    expect(moveOrPlace(sim, gridFromMap(["##"]), { x: 1, z: 0.5 }, true)).toBe(false);
    expect(sim.placeVersion).toBe(0);
  });
});

describe("turning on the spot", () => {
  const FRAME_S = 1 / 60;

  it("starts with no turn and no gesture", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    expect(sim.turnTo).toBeNull();
    expect(sim.gesture.kind).toBeNull();
  });

  it("eases the facing to the heading by the shortest way and then clears the turn", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 170);
    const target = degToRad(-170);
    turnPlayerTo(sim, -170);
    let frames = 0;
    while (sim.turnTo !== null && frames < 600) {
      const before = Math.abs(angleDifference(sim.follower.yaw, target));
      stepTurn(sim, FRAME_S);
      // It never turns the long way round and never overshoots.
      expect(Math.abs(angleDifference(sim.follower.yaw, target))).toBeLessThanOrEqual(before);
      frames += 1;
    }
    expect(sim.turnTo).toBeNull();
    expect(sim.follower.yaw).toBeCloseTo(target);
    // 20 degrees at the walking turn settings: well under a second.
    expect(frames).toBeLessThan(60);
  });

  it("turns half way round in about half a second, never faster than the maximum turn rate", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    turnPlayerTo(sim, 180);
    stepTurn(sim, FRAME_S);
    const limit = degToRad(CHARACTER.motion.turn.maxRateDegPerS) * FRAME_S;
    expect(Math.abs(sim.follower.yaw)).toBeLessThanOrEqual(limit + 1e-9);
    let frames = 1;
    while (sim.turnTo !== null && frames < 600) {
      stepTurn(sim, FRAME_S);
      frames += 1;
    }
    expect(sim.turnTo).toBeNull();
    expect((frames * FRAME_S) / 2).toBeLessThan(0.5);
  });

  it("does nothing without a pending turn", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 33);
    const yaw = sim.follower.yaw;
    stepTurn(sim, FRAME_S);
    expect(sim.follower.yaw).toBe(yaw);
  });

  it("drops the turn when the character starts to walk (the walk owns the facing)", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    turnPlayerTo(sim, 90);
    requestMove(sim, grid, { x: 10.5, z: 0.5 });
    const yaw = sim.follower.yaw;
    stepTurn(sim, FRAME_S);
    expect(sim.turnTo).toBeNull();
    expect(sim.follower.yaw).toBe(yaw);
  });

  it("is dropped, together with a gesture, when the character is placed somewhere new", () => {
    const sim = createPlayerSim({ x: 0.5, y: 0, z: 0.5 }, 0);
    turnPlayerTo(sim, 90);
    startGesture(sim.gesture, "closeDoor", 1000, 700);
    placePlayer(sim, { x: 3.5, z: 3.5 }, 0);
    expect(sim.turnTo).toBeNull();
    expect(sim.gesture.kind).toBeNull();
  });
});

describe("leaveApparatus", () => {
  const FROM = { x: 1.5, z: 1.5, yaw: 0.5 };
  const VERSION = { moves: 0, places: 0 };

  it("puts a seated body where it stood before it sat down, so the walk starts outside the seat", () => {
    const sim = createPlayerSim({ x: 8.5, y: 0, z: 4.5 }, 0);
    sim.activity = {
      kind: "seated",
      seatId: "bench",
      posture: "sit",
      version: VERSION,
      elapsedS: 3,
      from: FROM,
    };
    sim.follower.speed = 1;
    leaveApparatus(sim);
    expect(sim.follower.x).toBe(FROM.x);
    expect(sim.follower.z).toBe(FROM.z);
    expect(sim.follower.yaw).toBe(FROM.yaw);
    expect(sim.follower.speed).toBe(0);
  });

  it("leaves the body alone when the character is only standing", () => {
    const sim = createPlayerSim({ x: 8.5, y: 0, z: 4.5 }, 0);
    leaveApparatus(sim);
    expect(sim.follower.x).toBe(8.5);
    expect(sim.follower.z).toBe(4.5);
  });
});
