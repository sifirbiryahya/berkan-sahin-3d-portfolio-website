import { describe, expect, it } from "vitest";

import { gridFromMap } from "../navigation/gridFixtures";
import { stepFollower } from "../movement/follower";
import { createPlayerSim, requestMove } from "./playerSim";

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
