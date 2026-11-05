import { degToRad, type Vec3 } from "@/lib/geometry";

import { createFollower, startPath, type FollowerState } from "../movement/follower";
import type { NavGrid } from "../navigation/grid";
import { planRoute } from "../navigation/planner";
import type { GroundPoint } from "../navigation/shapes";

/**
 * Everything about the player that changes every frame, in one plain mutable object. The frame loop
 * steps it, the camera and the marker read it by reference. It never goes into React state or a
 * store: it changes 60 times a second.
 */
export interface PlayerSim {
  follower: FollowerState;
  /** Where the current (or last) walk ends: the clicked point, or the place it was moved to. */
  target: GroundPoint;
  /** Counts accepted clicks; the target marker restarts when this changes. */
  moveVersion: number;
}

export function createPlayerSim(spawn: Vec3, spawnYawDeg: number): PlayerSim {
  return {
    follower: createFollower(spawn.x, spawn.z, degToRad(spawnYawDeg)),
    target: { x: spawn.x, z: spawn.z },
    moveVersion: 0,
  };
}

/**
 * A click on the ground: plans a route from where the character stands now (cancelling any walk in
 * progress; speed and facing carry over) and starts it. A click on a house or the water is moved to
 * the nearest walkable place, which becomes the target. Returns false if no route exists.
 */
export function requestMove(sim: PlayerSim, grid: NavGrid, click: GroundPoint): boolean {
  const from = { x: sim.follower.x, z: sim.follower.z };
  const route = planRoute(grid, from, click);
  if (route === null) return false;
  startPath(sim.follower, route.waypoints);
  sim.target.x = route.target.x;
  sim.target.z = route.target.z;
  sim.moveVersion += 1;
  return true;
}
