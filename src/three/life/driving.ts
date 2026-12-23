import { Matrix4, Quaternion, Vector3 } from "three";

import { CHARACTER } from "@/config/character";
import { SEATING, SIT_HIP_HEIGHT_M } from "@/config/squareLife";
import type { VehicleId } from "@/config/vehicleTypes";
import { degToRad } from "@/lib/geometry";

import type { PlayerSim } from "../character/playerSim";
import type { BumperArena } from "../vehicles/arena/bumperArena";
import { isSteering } from "../vehicles/steer";
import {
  distanceToDock,
  dockBoat,
  dockVehicle,
  hasReturned,
  isDocked,
  releaseVehicle,
  returnVehicle,
  steerVehicleTo,
  type BoatRuntime,
  type VehicleMode,
  type VehicleRuntime,
} from "../vehicles/vehicleRuntime";
import { mountOnSeat, settleMount } from "./settle";

/**
 * The character drives a vehicle (docs/adr/0020): the motor boat of the pier or the bumper car of the
 * fun fair. The vehicle is moved by its own driver component; here the character gets in, goes with
 * it, sends it to a clicked point and gets off. The numbers and places are the vehicle's own
 * (`config/vehicles.ts`). Plain mutable state; ending the activity itself is `squareLife.ts`'s, which
 * these functions tell when it is over.
 */

export type DrivingActivity = Extract<PlayerSim["activity"], { kind: "driving" }>;

/** The part of the square's life that holds the vehicles. */
export interface Vehicles {
  /** The motor boat of the pier (12E): where it is, what steers it. Moored while nobody drives. */
  boat: BoatRuntime;
  /** The bumper cars (18): the visitor's car and the rivals. */
  arena: BumperArena;
}

export function vehicleOf(life: Vehicles, id: VehicleId): VehicleRuntime {
  return id === "boat" ? life.boat : life.arena.player;
}

/** How a vehicle is driven now (its driver component reads it every frame). */
export function vehicleModeOf(sim: PlayerSim, id: VehicleId): VehicleMode {
  const { activity } = sim;
  if (activity.kind !== "driving" || activity.vehicleId !== id) return "idle";
  if (activity.phase === "driving") return "driving";
  return activity.phase === "returning" ? "returning" : "idle";
}

/** Can it be boarded now? A bumper car first drives back to its place; the boat is moored at once. */
export function readyToBoard(life: Vehicles, id: VehicleId): boolean {
  return id === "boat" || isDocked(vehicleOf(life, id));
}

/** Nobody drives it any more: the boat is moored at once, a bumper car drives itself back. */
export function abandonVehicle(life: Vehicles, id: VehicleId): void {
  if (id === "boat") dockBoat(life.boat);
  else releaseVehicle(vehicleOf(life, id));
}

const base = new Matrix4();
const seat = new Matrix4();
const seatOffset = new Matrix4();
const turn = new Quaternion();
const place = new Vector3();
const UNIT = new Vector3(1, 1, 1);
const Y_AXIS = new Vector3(0, 1, 0);

/**
 * Where the body of a driver is: on the vehicle's seat (the seat's place in its own frame, turned to
 * face as the rider does, the hips sunk onto it), carried by the pivot of its mesh (a boat bobs,
 * pitches and heels, and so does the rider). Without a pivot (a bumper car, whose meshes are
 * instances; a pier that is not built; a test) its place on the ground stands in for it. Over the
 * first `sitDownS` the body slides and turns there from where the character stood (`from`).
 */
function placeDriver(
  sim: PlayerSim,
  { pivot, state, spec }: VehicleRuntime,
  from: { x: number; z: number; yaw: number },
  elapsedS: number,
): void {
  sim.mount ??= { position: new Vector3(), quaternion: new Quaternion() };
  if (pivot) {
    pivot.updateMatrixWorld(true);
    base.copy(pivot.matrixWorld);
  } else {
    place.set(state.x, spec.surfaceY, state.z);
    turn.setFromAxisAngle(Y_AXIS, state.yaw);
    base.compose(place, turn, UNIT);
  }
  const { offset, yawDeg } = spec.rider;
  seatOffset.makeTranslation(offset.x, offset.y, offset.z);
  seat.multiplyMatrices(base, seatOffset);
  mountOnSeat(sim.mount, seat, degToRad(yawDeg), SIT_HIP_HEIGHT_M * CHARACTER.scale);
  settleMount(sim.mount, from, elapsedS);
}

/** The character is the vehicle's place: the camera and what follows the follower go with it. */
function followVehicle(sim: PlayerSim, { state }: VehicleRuntime): void {
  const { follower } = sim;
  follower.x = state.x;
  follower.z = state.z;
  follower.yaw = state.yaw;
  follower.speed = 0;
  follower.moving = false;
  sim.target.x = follower.x;
  sim.target.z = follower.z;
}

/**
 * The character is at the boarding point: it gets into the vehicle, which stands at its dock. It
 * settles onto the seat over `sitDownS` (the vehicle waits meanwhile), or at once under reduced
 * motion.
 */
export function startDriving(
  sim: PlayerSim,
  life: Vehicles,
  id: VehicleId,
  reducedMotion: boolean,
): void {
  const from = { x: sim.follower.x, z: sim.follower.z, yaw: sim.follower.yaw };
  const vehicle = vehicleOf(life, id);
  if (id === "boat") dockBoat(life.boat);
  else dockVehicle(vehicle);
  const elapsedS = reducedMotion ? SEATING.sitDownS : 0;
  sim.activity = {
    kind: "driving",
    vehicleId: id,
    posture: "sit",
    version: { moves: sim.moveVersion, places: sim.placeVersion },
    elapsedS,
    phaseS: 0,
    from,
    phase: reducedMotion ? "driving" : "boarding",
    resumed: false,
  };
  followVehicle(sim, vehicle);
  placeDriver(sim, vehicle, from, elapsedS);
}

/** The way back is broken off (a click where it can drive, a key): the ride goes on, and says so. */
function resumeDriving(activity: DrivingActivity): void {
  activity.phase = "driving";
  activity.phaseS = 0;
  activity.resumed = true;
}

/**
 * A click or tap where the vehicle can go while driving: it drives there by itself (and takes the way
 * back's place if it was on it). Returns false when the character is not driving or is still
 * settling onto the seat.
 */
export function driveVehicleTo(sim: PlayerSim, life: Vehicles, x: number, z: number): boolean {
  const { activity } = sim;
  if (activity.kind !== "driving" || activity.phase === "boarding") return false;
  if (activity.phase === "returning") resumeDriving(activity);
  steerVehicleTo(vehicleOf(life, activity.vehicleId), x, z);
  return true;
}

/**
 * "İn": near the dock (or under reduced motion, which animates nothing, or while it is already on
 * its way back) the character gets off at once: returns true, the activity is over. Farther out the
 * vehicle first drives back by itself.
 */
export function askToLeaveVehicle(
  life: Vehicles,
  activity: DrivingActivity,
  reducedMotion: boolean,
): boolean {
  const vehicle = vehicleOf(life, activity.vehicleId);
  const near = distanceToDock(vehicle) <= vehicle.spec.dock.dockRadiusM;
  if (activity.phase === "returning" || near || reducedMotion) return true;
  activity.phase = "returning";
  activity.phaseS = 0;
  returnVehicle(vehicle);
  return false;
}

/**
 * One frame of driving: the character goes with the vehicle on its seat. Returns true when the way
 * back is over: it has reached its dock, or has taken longer than `back.timeoutS`. Keys held on the
 * way back take the wheel, as a click does.
 */
export function stepDriving(
  sim: PlayerSim,
  life: Vehicles,
  activity: DrivingActivity,
  dt: number,
): boolean {
  const vehicle = vehicleOf(life, activity.vehicleId);
  if (activity.phase === "boarding" && activity.elapsedS >= SEATING.sitDownS) {
    activity.phase = "driving";
    activity.phaseS = 0;
  }
  if (activity.phase === "returning" && isSteering(vehicle.control)) resumeDriving(activity);
  activity.phaseS += dt;
  if (
    activity.phase === "returning" &&
    (hasReturned(vehicle) || activity.phaseS >= vehicle.spec.back.timeoutS)
  ) {
    return true;
  }
  followVehicle(sim, vehicle);
  placeDriver(sim, vehicle, activity.from, activity.elapsedS);
  return false;
}
