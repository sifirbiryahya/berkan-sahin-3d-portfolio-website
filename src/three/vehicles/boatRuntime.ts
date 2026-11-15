import type { Object3D } from "three";

import {
  BOAT_DOCK,
  BOAT_DOCK_YAW,
  BOAT_RETURN,
  BOAT_SIM,
  BOAT_WAKE,
  SEA_AREA,
  SEA_CIRCLES,
  SEA_RECTS,
} from "@/config/pier/boat";

import { cameraForwardYaw } from "../input/squareKeys";
import {
  autopilotInput,
  createAutopilot,
  driveTo,
  stopAutopilot,
  type Autopilot,
} from "./autopilot";
import type { VehicleState, VehicleWorld } from "./collide";
import {
  clearControl,
  createVehicleControl,
  isSteering,
  steerInput,
  type VehicleControl,
} from "./steer";
import { createVehicleInput, stepVehicle, wrapAngle, type VehicleInput } from "./vehicleSim";
import { clearTrail, createTrail, type WakeTrail } from "./wakeTrail";

/**
 * The motor boat's moving state (stage 12E, docs/adr/0020): its place and speed, what the driver's
 * keys ask for, the autopilot and the mesh it moves. One plain mutable object, owned by the square's
 * life (`SquareLife.boat`); the frame loop of `BoatDriver` steps it, the activity of the character
 * (`squareLife.ts`) reads it. Nothing here renders.
 */

/** The sea as the simulation sees it: the limits of the water and what is solid in it. */
export const SEA_WORLD: VehicleWorld = {
  area: SEA_AREA,
  circles: SEA_CIRCLES,
  rects: SEA_RECTS,
};

/** How the boat is driven this frame: not at all (moored, or the rider is still settling), by hand, or on its way back. */
export type BoatMode = "idle" | "driving" | "returning";

export interface BoatRuntime {
  state: VehicleState;
  /** Held keys (written by the keyboard input while the character drives). */
  control: VehicleControl;
  pilot: Autopilot;
  /** The input of this frame (scratch). */
  input: VehicleInput;
  /** How fast the heading turned in the last step (radians per second); the hull heels with it. */
  yawRate: number;
  world: VehicleWorld;
  /** The wake: the path the stern has sailed (owned here so that putting the boat back clears it). */
  trail: WakeTrail;
  /** The boat's pivot in the built scene (set by the driver once the pier is built), or null. */
  pivot: Object3D | null;
}

/** The forward heading of the screen's "up" key (constant: the camera never turns). */
const FORWARD_YAW = cameraForwardYaw();

export function createBoatRuntime(world: VehicleWorld = SEA_WORLD): BoatRuntime {
  return {
    state: { x: BOAT_DOCK.x, z: BOAT_DOCK.z, yaw: BOAT_DOCK_YAW, speed: 0 },
    control: createVehicleControl(),
    pilot: createAutopilot(),
    input: createVehicleInput(),
    yawRate: 0,
    world,
    trail: createTrail(BOAT_WAKE.capacity),
    pivot: null,
  };
}

/** Puts the boat at its mooring, at rest, and lets go of the controls, the autopilot and the wake. */
export function dockBoat(boat: BoatRuntime): void {
  boat.state.x = BOAT_DOCK.x;
  boat.state.z = BOAT_DOCK.z;
  boat.state.yaw = BOAT_DOCK_YAW;
  boat.state.speed = 0;
  boat.yawRate = 0;
  stopAutopilot(boat.pilot);
  clearControl(boat.control);
  // Not sailed there: the old wake must not stretch across the bay to the mooring.
  clearTrail(boat.trail);
}

/** How far the boat is from its mooring. */
export function distanceToDock(boat: BoatRuntime): number {
  return Math.hypot(boat.state.x - BOAT_DOCK.x, boat.state.z - BOAT_DOCK.z);
}

/** Is it at its mooring and at rest (the probe reports it)? */
export function isDocked(boat: BoatRuntime): boolean {
  return distanceToDock(boat) <= BOAT_DOCK.mooredM && boat.state.speed === 0;
}

/** Drives to a point on the water by itself (a click or tap there). */
export function steerBoatTo(boat: BoatRuntime, x: number, z: number): void {
  driveTo(boat.pilot, boat.state, { x, z }, boat.world, { radiusM: BOAT_SIM.radiusM });
}

/** Drives back to the mooring with the boost, coming in from the west along the pier. */
export function returnBoat(boat: BoatRuntime): void {
  driveTo(boat.pilot, boat.state, { x: BOAT_DOCK.x, z: BOAT_DOCK.z }, boat.world, {
    boost: true,
    arriveM: BOAT_RETURN.arriveM,
    radiusM: BOAT_SIM.radiusM,
    via: { x: BOAT_DOCK.x - BOAT_RETURN.approachM, z: BOAT_DOCK.z },
  });
}

/** Has the way back reached the mooring (the autopilot is done and it is close)? */
export function hasReturned(boat: BoatRuntime): boolean {
  return !boat.pilot.active && distanceToDock(boat) <= BOAT_RETURN.arriveM;
}

/**
 * One frame of the boat. While idle it stays where it is. Driving, the held keys steer it (and take
 * the wheel from the autopilot); with none held the autopilot, if it has a target, drives. Returning,
 * only the autopilot drives (the ride's logic turns "returning" into "driving" once a key is held,
 * `squareLife.ts`). `dt` is the frame time in seconds.
 */
export function stepBoat(boat: BoatRuntime, mode: BoatMode, dt: number): void {
  const { input, state } = boat;
  if (mode === "idle") {
    boat.yawRate = 0;
    return;
  }
  const before = state.yaw;
  if (mode === "driving" && isSteering(boat.control)) {
    stopAutopilot(boat.pilot);
    steerInput(boat.control, FORWARD_YAW, input);
  } else {
    autopilotInput(boat.pilot, state, input, BOAT_SIM);
  }
  stepVehicle(state, input, dt, BOAT_SIM, boat.world);
  // A bump may turn the heading at once: the rate stays within what the boat can turn (the hull heels with it).
  const rate = dt > 0 ? wrapAngle(state.yaw - before) / Math.min(dt, BOAT_SIM.maxStepS) : 0;
  boat.yawRate = Math.max(-BOAT_SIM.maxTurnRateRadS, Math.min(BOAT_SIM.maxTurnRateRadS, rate));
}
