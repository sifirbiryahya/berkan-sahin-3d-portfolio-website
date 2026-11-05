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
  /** Counts jumps (`placePlayer`); the camera snaps to the character instead of gliding. */
  placeVersion: number;
}

export function createPlayerSim(spawn: Vec3, spawnYawDeg: number): PlayerSim {
  return {
    follower: createFollower(spawn.x, spawn.z, degToRad(spawnYawDeg)),
    target: { x: spawn.x, z: spawn.z },
    moveVersion: 0,
    placeVersion: 0,
  };
}

/**
 * Puts the character somewhere without walking there (back at a house's door after an interior
 * page, or at once under reduced motion). Any walk in progress is dropped; the target marker is not
 * restarted (`moveVersion` stays), the camera is told to snap.
 */
export function placePlayer(sim: PlayerSim, point: GroundPoint, yawDeg: number): void {
  const { follower } = sim;
  follower.x = point.x;
  follower.z = point.z;
  follower.yaw = degToRad(yawDeg);
  follower.speed = 0;
  follower.moving = false;
  follower.waypoints = [];
  follower.next = 0;
  sim.target.x = point.x;
  sim.target.z = point.z;
  sim.placeVersion += 1;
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

/** Stops the walk where the character stands (Escape on the keyboard). */
export function stopPlayer(sim: PlayerSim): void {
  startPath(sim.follower, []);
  sim.target.x = sim.follower.x;
  sim.target.z = sim.follower.z;
}
