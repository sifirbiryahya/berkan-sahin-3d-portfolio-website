import { describe, expect, it } from "vitest";

import { gridFromMap } from "../navigation/gridFixtures";
import { stepFollower } from "../movement/follower";
import {
  createPlayerSim,
  moveOrPlace,
  placePlayer,
  requestMove,
  stopPlayer,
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
