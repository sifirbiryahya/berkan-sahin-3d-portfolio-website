import type { Object3D } from "three";

import { BOAT_VEHICLE, BOAT_WAKE, SEA_AREA, SEA_CIRCLES, SEA_RECTS } from "@/config/pier/boat";
import type { VehicleSpec } from "@/config/vehicleTypes";
import { degToRad } from "@/lib/geometry";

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
 * The moving state of a vehicle the character drives (the motor boat of stage 12E, the bumper car of
 * stage 18; docs/adr/0020): its place and speed, what the driver's keys ask for, the autopilot and
 * the mesh it moves. One plain mutable object, owned by the square's life; the vehicle's own driver
 * component steps it, the activity of the character (`driving.ts`) reads it. Nothing here renders.
 */

/** How it is driven this frame: not at all (docked, or the rider is still settling), by hand, or on its way back. */
export type VehicleMode = "idle" | "driving" | "returning";

export interface VehicleRuntime {
  spec: VehicleSpec;
  state: VehicleState;
  /** Held keys (written by the keyboard input while the character drives). */
  control: VehicleControl;
  pilot: Autopilot;
  /** The input of this frame (scratch). */
  input: VehicleInput;
  /** How fast the heading turned in the last step (radians per second); a boat's hull heels with it. */
  yawRate: number;
  world: VehicleWorld;
  /** Its pivot in the built scene (set by its driver), or null: its place on the ground then stands in for it. */
  pivot: Object3D | null;
}

export interface BoatRuntime extends VehicleRuntime {
  /** The wake: the path the stern has sailed (owned here so that putting the boat back clears it). */
  trail: WakeTrail;
}

/** The sea as the simulation sees it: the limits of the water and what is solid in it. */
export const SEA_WORLD: VehicleWorld = {
  area: SEA_AREA,
  circles: SEA_CIRCLES,
  rects: SEA_RECTS,
};

/** The forward heading of the screen's "up" key (constant: the camera never turns). */
const FORWARD_YAW = cameraForwardYaw();

export function createVehicleRuntime(spec: VehicleSpec, world: VehicleWorld): VehicleRuntime {
  const { x, z, yawDeg } = spec.dock;
  return {
    spec,
    state: { x, z, yaw: degToRad(yawDeg), speed: 0 },
    control: createVehicleControl(),
    pilot: createAutopilot(),
    input: createVehicleInput(),
    yawRate: 0,
    world,
    pivot: null,
  };
}

export function createBoatRuntime(world: VehicleWorld = SEA_WORLD): BoatRuntime {
  return {
    ...createVehicleRuntime(BOAT_VEHICLE, world),
    trail: createTrail(BOAT_WAKE.capacity),
  };
}

/** Lets go of the controls and the autopilot; the vehicle stays where it is. */
export function releaseVehicle(vehicle: VehicleRuntime): void {
  stopAutopilot(vehicle.pilot);
  clearControl(vehicle.control);
}

/** Puts it at its dock, at rest, and lets go of the controls and the autopilot. */
export function dockVehicle(vehicle: VehicleRuntime): void {
  const { state, spec } = vehicle;
  state.x = spec.dock.x;
  state.z = spec.dock.z;
  state.yaw = degToRad(spec.dock.yawDeg);
  state.speed = 0;
  vehicle.yawRate = 0;
  releaseVehicle(vehicle);
}

/** Puts the boat at its mooring. Not sailed there: the old wake must not stretch across the bay to it. */
export function dockBoat(boat: BoatRuntime): void {
  dockVehicle(boat);
  clearTrail(boat.trail);
}

/** How far it is from its dock. */
export function distanceToDock({ state, spec }: VehicleRuntime): number {
  return Math.hypot(state.x - spec.dock.x, state.z - spec.dock.z);
}

/** Is it at its dock and at rest (the probe reports it)? */
export function isDocked(vehicle: VehicleRuntime): boolean {
  return distanceToDock(vehicle) <= vehicle.spec.dock.mooredM && vehicle.state.speed === 0;
}

/** Drives to a point by itself (a click or tap there). */
export function steerVehicleTo(vehicle: VehicleRuntime, x: number, z: number): void {
  const { pilot, state, world, spec } = vehicle;
  driveTo(pilot, state, { x, z }, world, { radiusM: spec.sim.radiusM });
}

/** Drives back to its dock. */
export function returnVehicle(vehicle: VehicleRuntime): void {
  const { pilot, state, world, spec } = vehicle;
  const { boost, arriveM, via } = spec.back;
  driveTo(pilot, state, { x: spec.dock.x, z: spec.dock.z }, world, {
    boost,
    arriveM,
    radiusM: spec.sim.radiusM,
    ...(via ? { via } : {}),
  });
}

/** Has the way back reached the dock (the autopilot is done and it is close)? */
export function hasReturned(vehicle: VehicleRuntime): boolean {
  return !vehicle.pilot.active && distanceToDock(vehicle) <= vehicle.spec.back.arriveM;
}

/**
 * One frame of the vehicle. While idle it stays where it is. Driving, the held keys steer it (and
 * take the wheel from the autopilot); with none held the autopilot, if it has a target, drives.
 * Returning, only the autopilot drives (the ride's logic turns "returning" into "driving" once a key
 * is held, `driving.ts`). `dt` is the frame time in seconds.
 */
export function stepDriven(vehicle: VehicleRuntime, mode: VehicleMode, dt: number): void {
  const { input, state, spec } = vehicle;
  const { sim } = spec;
  if (mode === "idle") {
    vehicle.yawRate = 0;
    return;
  }
  const before = state.yaw;
  if (mode === "driving" && isSteering(vehicle.control)) {
    stopAutopilot(vehicle.pilot);
    steerInput(vehicle.control, FORWARD_YAW, input);
  } else {
    autopilotInput(vehicle.pilot, state, input, sim);
  }
  stepVehicle(state, input, dt, sim, vehicle.world);
  // A bump may turn the heading at once: the rate stays within what it can turn (a hull heels with it).
  const rate = dt > 0 ? wrapAngle(state.yaw - before) / Math.min(dt, sim.maxStepS) : 0;
  vehicle.yawRate = Math.max(-sim.maxTurnRateRadS, Math.min(sim.maxTurnRateRadS, rate));
}
