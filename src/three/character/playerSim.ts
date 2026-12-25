import type { Quaternion, Vector3 } from "three";

import { CHARACTER } from "@/config/character";
import type { GameId } from "@/config/lunapark/balloonRules";
import type { RideId } from "@/config/lunapark/names";
import { RIDES } from "@/config/lunapark/rides";
import type { SquareTarget } from "@/config/squareLife";
import { VEHICLES } from "@/config/vehicles";
import type { VehicleId } from "@/config/vehicleTypes";
import { degToRad, type Vec3 } from "@/lib/geometry";

import type { ExerciseStage, GettingOn } from "../life/exercise/stage";
import { createFollower, startPath, type FollowerState } from "../movement/follower";
import { angleDifference, turnToward } from "../movement/steering";
import type { NavGrid } from "../navigation/grid";
import { planRoute } from "../navigation/planner";
import type { GroundPoint } from "../navigation/shapes";
import { createGestureState, resetGesture, type GestureState } from "./gesture";
import type { Posture } from "./pose";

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
  /** The character is out of sight: inside a house, during the door transition. */
  hidden: boolean;
  /**
   * A heading (radians) the character turns to on the spot while it stands (towards a door, back to
   * the plaza), or null. Walking cancels it; `stepTurn` carries it out.
   */
  turnTo: number | null;
  /** The gesture being played or last played (reaching for a door); read by the body and the door. */
  gesture: GestureState;
  /**
   * What the character does on the square besides walking (stages 11, 12C and 12D): on its way to a
   * seat, an apparatus, a station or an animal, sitting (on a bench, a swing or a seesaw), using an
   * apparatus (a slide, the monkey bars: a route the body follows), exercising on a station of the
   * gym, or petting an animal. Any new walk ends it.
   */
  activity: PlayerActivity;
  /**
   * While seated, using an apparatus or exercising: where the body is, in the world (a swing carries
   * it, a route lifts it, a pull-up bar hangs it). Null: the body stands on the ground at the
   * follower's place.
   */
  mount: PlayerMount | null;
}

/**
 * The walk and jump counters an activity started under (`moveVersion`, `placeVersion`): a new
 * click or a jump of the character changes one of them, which ends the activity.
 */
export interface ActivityVersion {
  moves: number;
  places: number;
}

export type PlayerActivity =
  | { kind: "none" }
  /** Walking to a seat, an apparatus, a station of the gym or an animal. */
  | {
      kind: "heading";
      target: SquareTarget;
      version: ActivityVersion;
      /** The visitor was told that it waits there for the vehicle to come back. */
      told?: boolean;
    }
  | {
      kind: "seated";
      seatId: string;
      /** How the sitter is held: on a bench, a swing or a seesaw. */
      posture: Posture;
      version: ActivityVersion;
      elapsedS: number;
      /** Where the character stood and faced before it sat down (the body slides from there). */
      from: { x: number; z: number; yaw: number };
    }
  | {
      /** Following the route of an apparatus; `posture` is how the body is held right now. */
      kind: "using";
      apparatusId: string;
      posture: Posture;
      version: ActivityVersion;
      elapsedS: number;
      /** Where the route ends and the way the body faces there (it stands there when it leaves). */
      exit: { x: number; z: number; yaw: number };
    }
  | {
      /**
       * On a station of the gym (12D). `taking`: getting onto it (the walk to the seat, sitting down,
       * taking hold of the weight, `life/exercise/stage.ts`); `repeating`: the exercise goes on
       * until it stands up; `leaving`: the way back, after which `then` is carried out (the walk that
       * was asked for meanwhile). `stage`, `amount` and `cycle` are where the exercise is
       * (rewritten each frame).
       */
      kind: "exercising";
      stationId: string;
      posture: Posture;
      version: ActivityVersion;
      elapsedS: number;
      /** Where the character stood and faced before it took the station (it goes back there). */
      from: { x: number; z: number; yaw: number };
      /** Taken under reduced motion: nothing is repeated, and that is said once with the station. */
      still: boolean;
      phase: "taking" | "repeating" | "leaving";
      getting: GettingOn;
      /** How far along the way onto the station it is (seconds; it runs back while leaving). */
      clockS: number;
      stage: ExerciseStage;
      /** Seconds of repeating, and where that is: the repetition's amount and how many reached their top. */
      repS: number;
      rep: { amount: number; count: number };
      amount: number;
      /** The cardio's legs: how far round (radians), and how fast (0..1 of the full pace). */
      cycle: number;
      pace: number;
      /** The way the body faces while it is on its feet, and the metres of the walk behind it. */
      yaw: number;
      walkedM: number;
      then: (() => void) | null;
    }
  | {
      /**
       * Driving a vehicle (the motor boat, 12E; the bumper car, 18): the body sits on the vehicle's seat and goes where
       * it goes (the driver of the vehicle writes the follower's place each frame without raising
       * `moveVersion`: a new walk or a jump is what ends it). `boarding`: settling onto the seat
       * over the first `SEATING.sitDownS`; `driving`: the keys and clicks steer; `returning`: the
       * autopilot takes it back to the mooring ("İn" from far away).
       */
      kind: "driving";
      vehicleId: VehicleId;
      posture: Posture;
      version: ActivityVersion;
      elapsedS: number;
      /** Seconds in the current phase (the way back gives up after a while). */
      phaseS: number;
      /** Where the character stood and faced before it boarded (the body slides from there). */
      from: { x: number; z: number; yaw: number };
      phase: "boarding" | "driving" | "returning";
      /** The way back was broken off (a click on the water or a key) and the ride goes on: said once. */
      resumed: boolean;
    }
  | {
      /**
       * Playing a game of the fun fair (the balloon stall, 18): the character stands at the stall. The
       * game itself is in its store (`store/balloonGame.ts`).
       */
      kind: "playing";
      gameId: GameId;
      version: ActivityVersion;
      elapsedS: number;
    }
  | {
      /**
       * On a ride of the fun fair (the wheel, the carousel, the ship; stage 12F). `waiting`: at the
       * ride's boarding point while it brings a slot there; `boarding`: settling onto the seat over
       * the first `SEATING.sitDownS` (`elapsedS` restarts then); `running`: carried by the ride;
       * `stopping`: "İn" was pressed and the ride is bringing the rider's slot back (a second press
       * or `RIDE_SIM.stopTimeoutS` gets off at once). The follower is the rider's place on the
       * ground, written each frame without raising `moveVersion` (as driving the boat does).
       */
      kind: "riding";
      rideId: RideId;
      /** The rider's place on the ride (a cabin, a horse, a bench); -1 while waiting. */
      slot: number;
      posture: Posture;
      version: ActivityVersion;
      elapsedS: number;
      /** Seconds in the current phase (stopping gives up after a while). */
      phaseS: number;
      /** Where the character stood and faced before it boarded (the body slides from there). */
      from: { x: number; y: number; z: number; yaw: number };
      /**
       * `climbing` and `leaving` are the walk up to the seat and back down on a ride with a walkway
       * (`RideSpec.walkway`); the other rides are boarded straight from the ground.
       */
      phase: "waiting" | "climbing" | "boarding" | "running" | "stopping" | "leaving";
      /** How far along the walkway the character is (metres from the boarding point). */
      walkedM: number;
      /** The ride does not move (reduced motion): the character only sits, and is told so. */
      still: boolean;
      /**
       * How many times the motion setting changed while the rider was on the ride: each change is
       * announced once (`activityStatus.ts`), so it is part of the announcement's id.
       */
      motionChanges: number;
    }
  | { kind: "petting"; animalId: string; version: ActivityVersion; elapsedS: number };

export interface PlayerMount {
  position: Vector3;
  quaternion: Quaternion;
}

export function createPlayerSim(spawn: Vec3, spawnYawDeg: number): PlayerSim {
  return {
    follower: createFollower(spawn.x, spawn.z, degToRad(spawnYawDeg)),
    target: { x: spawn.x, z: spawn.z },
    moveVersion: 0,
    placeVersion: 0,
    hidden: false,
    turnTo: null,
    gesture: createGestureState(),
    activity: { kind: "none" },
    mount: null,
  };
}

const TURN_DONE_RAD = degToRad(CHARACTER.animation.turnDoneDeg);

/** Starts turning on the spot to a heading in degrees (same convention as `placePlayer`). */
export function turnPlayerTo(sim: PlayerSim, yawDeg: number): void {
  sim.turnTo = degToRad(yawDeg);
}

/**
 * One frame of turning on the spot: the facing eases to `turnTo` with the walking turn settings,
 * and the turn is over (and `turnTo` cleared) once it is within `turnDoneDeg`. A walking character
 * is not turned here: the walk's own steering owns the facing, and any pending turn is dropped.
 */
export function stepTurn(sim: PlayerSim, dtS: number): void {
  const target = sim.turnTo;
  if (target === null) return;
  const { follower } = sim;
  if (follower.moving) {
    sim.turnTo = null;
    return;
  }
  follower.yaw = turnToward(follower.yaw, target, CHARACTER.motion.turn, dtS);
  if (Math.abs(angleDifference(follower.yaw, target)) <= TURN_DONE_RAD) {
    follower.yaw = target;
    sim.turnTo = null;
  }
}

/**
 * Puts the character somewhere without walking there (back at a house's door after an interior
 * page, or at once under reduced motion). Any walk in progress is dropped; the target marker is not
 * restarted (`moveVersion` stays), the camera is told to snap. A turn on the spot and a gesture
 * that were under way are dropped too (the character is somewhere new).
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
  sim.turnTo = null;
  resetGesture(sim.gesture);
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

/** No way left to go (shared: `startPath` only reads it). */
const NO_WAY: readonly GroundPoint[] = [];

/**
 * Less motion asked for in the middle of one (stage 20D): a walk under way ends where it was going,
 * facing the way it would have come in, and a turn on the spot is done at once. It is the same walk,
 * arrived (no counter changes), so what waits at its end still happens. A walk asked for from now
 * on is placed by `moveOrPlace`; a walk by the keys is the visitor's own and goes on.
 */
export function finishMotion(sim: PlayerSim): void {
  const { follower } = sim;
  if (follower.moving) {
    const { waypoints, next } = follower;
    const end = waypoints[waypoints.length - 1];
    if (end) {
      // The last stretch starts at the waypoint before the end, or where the walker is, if on it.
      const from = (waypoints.length - 2 >= next && waypoints[waypoints.length - 2]) || follower;
      if (end.x !== from.x || end.z !== from.z) {
        follower.yaw = Math.atan2(end.x - from.x, end.z - from.z);
      }
      follower.x = end.x;
      follower.z = end.z;
    }
    startPath(follower, NO_WAY);
  }
  if (sim.turnTo !== null) {
    follower.yaw = sim.turnTo;
    sim.turnTo = null;
  }
}

/**
 * Walks in a straight line to a point, ignoring the navigation grid: through a door, which the
 * grid treats as a wall. The target marker is not restarted (this is not a click).
 */
export function walkStraight(sim: PlayerSim, point: GroundPoint): void {
  startPath(sim.follower, [{ x: point.x, z: point.z }]);
  sim.target.x = point.x;
  sim.target.z = point.z;
}

const HALF_TURN_DEG = 180;

function radToDeg(radians: number): number {
  return (radians * HALF_TURN_DEG) / Math.PI;
}

/**
 * A walk command with the visitor's motion preference applied: normally `requestMove`; under
 * reduced motion the character is placed where the route would have ended, facing the way it would
 * have walked (nothing crosses the screen, and the camera, which snaps under reduced motion,
 * follows at once). The target marker still announces the spot. Returns false if there is no route.
 */
export function moveOrPlace(
  sim: PlayerSim,
  grid: NavGrid,
  click: GroundPoint,
  reducedMotion: boolean,
): boolean {
  if (!reducedMotion) return requestMove(sim, grid, click);
  const route = planRoute(grid, { x: sim.follower.x, z: sim.follower.z }, click);
  if (route === null) return false;
  const dx = route.target.x - sim.follower.x;
  const dz = route.target.z - sim.follower.z;
  const yawDeg = dx === 0 && dz === 0 ? radToDeg(sim.follower.yaw) : radToDeg(Math.atan2(dx, dz));
  placePlayer(sim, route.target, yawDeg);
  sim.moveVersion += 1;
  return true;
}

/**
 * Moves the character by the keys (a room's first-person walk, docs/adr/0014): no route, it simply
 * stands at the new place facing `yaw` (radians), and the target follows it so no marker lingers.
 */
export function stepPlayerTo(sim: PlayerSim, x: number, z: number, yaw: number): void {
  const { follower } = sim;
  follower.x = x;
  follower.z = z;
  follower.yaw = yaw;
  sim.target.x = x;
  sim.target.z = z;
}

/**
 * Off an apparatus, a seat, a station or a vehicle before a new walk is planned (a link or a district
 * from the bar): the body stands on the ground where the route ends (a slide), where it stood
 * before it sat or took the station, or at the vehicle's boarding point, so the walk
 * starts there and not inside the obstacle. Nothing happens when the character is doing none of
 * these.
 */
export function leaveApparatus(sim: PlayerSim): void {
  const { activity } = sim;
  if (activity.kind === "driving") {
    // Off the vehicle (a link or a district from the bar, wherever it is): the character stands at
    // its boarding point and the walk starts there. The vehicle goes back to its dock by itself
    // (its driver component sees that nobody drives it).
    const { boarding, boardingYawDeg } = VEHICLES[activity.vehicleId].dock;
    stepPlayerTo(sim, boarding.x, boarding.z, degToRad(boardingYawDeg));
    sim.follower.speed = 0;
    sim.activity = { kind: "none" };
    sim.mount = null;
    return;
  }
  if (activity.kind === "riding") {
    // Off a ride (a link or a district from the bar, wherever the ride has got to): the character
    // stands at the ride's boarding point and the walk starts there. The ride stops by itself, empty
    // (the driver derives what it does from the activity).
    const { boarding } = RIDES[activity.rideId];
    stepPlayerTo(sim, boarding.x, boarding.z, degToRad(boarding.yawDeg));
    sim.follower.speed = 0;
    sim.activity = { kind: "none" };
    sim.mount = null;
    return;
  }
  if (activity.kind === "exercising" || activity.kind === "seated") {
    // Off a gym station or a seat: the walk starts where the character stood before it took it, not
    // inside the bench. The activity itself is ended by the new walk's version (squareLife), which
    // also lets go of the barbell.
    stepPlayerTo(sim, activity.from.x, activity.from.z, activity.from.yaw);
    sim.follower.speed = 0;
    return;
  }
  if (activity.kind !== "using") return;
  stepPlayerTo(sim, activity.exit.x, activity.exit.z, activity.exit.yaw);
  sim.follower.speed = 0;
  sim.activity = { kind: "none" };
  sim.mount = null;
}

/** Drops a turn on the spot that was under way (the visitor took the heading over). */
export function cancelTurn(sim: PlayerSim): void {
  sim.turnTo = null;
}

/** Shows or hides the character (inside a house during the door transition). */
export function setPlayerHidden(sim: PlayerSim, hidden: boolean): void {
  sim.hidden = hidden;
}
