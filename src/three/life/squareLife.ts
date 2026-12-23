import { Matrix4, Quaternion, Vector3, type Object3D } from "three";

import { CHARACTER } from "@/config/character";
import { GYM_STATIONS, type Station } from "@/config/gym";
import { RIDES, RIDE_SIM, type RideSpec } from "@/config/lunapark/rides";
import type { RideId } from "@/config/lunapark/names";
import { RIDE_REFUSED_TEXT } from "@/config/usables";
import type { ClickVolume } from "@/config/navigation";
import { PARK_MOTION, SEESAW_REST_TILT } from "@/config/park";
import { BOAT_DOCK, BOAT_RETURN, MOTOR_BOAT, PIER_BOAT } from "@/config/pier";
import {
  PETTING,
  SEATING,
  SIT_HIP_HEIGHT_M,
  deriveSeats,
  type Seat,
  type SquareTarget,
} from "@/config/squareLife";
import { SEA_LEVEL } from "@/config/world";
import { degToRad } from "@/lib/geometry";

import { holdForPet, releaseAfterPet, type AnimalBrain } from "../animals/animalBrain";
import { astrideHipHeightM, seesawHipHeightM, type Posture } from "../character/pose";
import {
  moveOrPlace,
  stepPlayerTo,
  type ActivityVersion,
  type PlayerSim,
} from "../character/playerSim";
import type { NavGrid } from "../navigation/grid";
import type { GroundPoint } from "../navigation/shapes";
import { createApparatusRuntimes, placeOnRoute, type ApparatusRuntime } from "./apparatus/using";
import { holdStationParts, restingCycle } from "./exercise/parts";
import { POSTURE_OF_STATION } from "./exercise/place";
import { placeExercise, stepVisit, type ExercisingActivity } from "./exercise/session";
import { planGettingOn } from "./exercise/stage";
import { mountOnSeat, settleMount } from "./settle";
import {
  RIDE_ORDER,
  createRideRuntimes,
  rideEntranceSlot,
  rideReadyToBoard,
  rideSeatMatrix,
  rideStoppedForRider,
  stepRide,
  type RideMode,
  type RideRuntimes,
} from "../rides/rideRuntime";
import { walkwaySpot, type WalkwaySpot } from "../rides/walkway";
import {
  createBoatRuntime,
  distanceToDock,
  dockBoat,
  hasReturned,
  returnBoat,
  steerBoatTo,
  type BoatMode,
  type BoatRuntime,
} from "../vehicles/boatRuntime";
import { isSteering } from "../vehicles/steer";

/**
 * The small pleasures of the square, the park, the gym, the pier and the fun fair (stages 11, 12C, 12D, 12E and 12F),
 * the logic: a click on a seat, an apparatus, a station, the boat or an animal walks the character
 * there; on arrival it sits (a bench, a swing or a seesaw that then carries it), follows the route
 * of the apparatus (the slide, the monkey bars), takes the station and repeats its exercise until
 * it stands up, steps aboard the boat and drives it until it gets off, boards a ride of the fun fair
 * (a cabin of the ferris wheel, a horse of the carousel, a bench of the swinging ship) and is carried
 * until it gets off, or crouches and pets the animal. Any new walk or jump of the character ends it. Plain mutable state, stepped by the frame
 * loop; nothing here renders.
 */

export interface SquareLife {
  seats: readonly Seat[];
  /** The gym's stations (12D): what the character exercises on. */
  stations: readonly Station[];
  /** The animals on the square, registered by the component that moves them. */
  animals: Map<string, AnimalBrain>;
  /** The apparatus of the park with their routes built, by id. */
  apparatus: Map<string, ApparatusRuntime>;
  /**
   * The pivots of the swings and the seesaw in the built world, by seat id, and the gym stations'
   * moving parts by their names (found once the districts are built).
   */
  pivots: Map<string, Object3D>;
  /** The motor boat of the pier (12E): where it is, what steers it. Moored while nobody drives. */
  boat: BoatRuntime;
  /** The rides of the fun fair (12F): where each is in its motion. They turn or rest while nobody rides. */
  rides: RideRuntimes;
  /** The last route of an apparatus the character walked to its end, and how many have been (the status reads it). */
  completed: { apparatusId: string; count: number } | null;
  /** The last thing the visitor was told could not be done, and how many times (the status reads it). */
  notice: { text: string; count: number } | null;
  /** The heart over a petted animal: whose, and how long it has shown. */
  heart: { animalId: string; ageS: number } | null;
}

export function createSquareLife(): SquareLife {
  return {
    seats: deriveSeats(),
    stations: GYM_STATIONS,
    animals: new Map(),
    apparatus: createApparatusRuntimes(),
    pivots: new Map(),
    boat: createBoatRuntime(),
    rides: createRideRuntimes(),
    completed: null,
    notice: null,
    heart: null,
  };
}

export function seatOf(life: SquareLife, id: string): Seat | null {
  return life.seats.find((seat) => seat.id === id) ?? null;
}

/** A station by id: a plain loop, since the frame loop asks every frame (no closure per call). */
export function stationOf(life: SquareLife, id: string): Station | null {
  for (const station of life.stations) if (station.id === id) return station;
  return null;
}

/**
 * The seats, the stations, the apparatus, the animals and the motor boat as click volumes (upright
 * cylinders); the animals and the boat where they are now. The boat only while it is seen (its
 * pivot is hidden until the pier is built, and from afar with the pier): an unseen boat cannot be
 * boarded.
 */
export function squareClickVolumes(life: SquareLife): ClickVolume[] {
  const seats = life.seats.map((seat): ClickVolume => ({
    kind: "cylinder",
    circle: { kind: "circle", id: seat.id, center: seat.ground, radius: seat.click.radiusM },
    heightM: seat.click.heightM,
    target: { kind: "seat", seatId: seat.id },
  }));
  const stations = life.stations.map((station): ClickVolume => ({
    kind: "cylinder",
    circle: {
      kind: "circle",
      id: station.id,
      center: station.ground,
      radius: station.click.radiusM,
    },
    heightM: station.click.heightM,
    target: { kind: "station", stationId: station.id },
  }));
  const apparatus = [...life.apparatus.values()].map(({ apparatus: item }): ClickVolume => ({
    kind: "cylinder",
    circle: {
      kind: "circle",
      id: item.id,
      center: { ...item.click.center, y: 0 },
      radius: item.click.radiusM,
    },
    heightM: item.click.heightM,
    target: { kind: "apparatus", apparatusId: item.id },
  }));
  const animals = [...life.animals.values()].map((brain): ClickVolume => ({
    kind: "cylinder",
    circle: {
      kind: "circle",
      id: brain.id,
      center: { x: brain.follower.x, y: 0, z: brain.follower.z },
      radius: PETTING.click.radiusM,
    },
    heightM: PETTING.click.heightM,
    target: { kind: "animal", animalId: brain.id },
  }));
  const { x, z } = life.boat.state;
  const boat: ClickVolume = {
    kind: "cylinder",
    circle: {
      kind: "circle",
      id: PIER_BOAT.id,
      center: { x, y: 0, z },
      radius: MOTOR_BOAT.click.radiusM,
    },
    heightM: MOTOR_BOAT.click.heightM,
    target: { kind: "vehicle", vehicleId: PIER_BOAT.id },
  };
  const { pivot } = life.boat;
  const boatSeen = pivot === null || pivot.visible;
  return [
    ...seats,
    ...stations,
    ...apparatus,
    ...animals,
    ...(boatSeen ? [boat] : []),
    ...rideClickVolumes(life),
  ];
}

/** Is the object drawn: itself and everything it hangs on is visible? */
function isSeen(object: Object3D): boolean {
  for (let node: Object3D | null = object; node !== null; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

/**
 * The rides as click volumes: round the boarding platform and round the body of each ride. Only a
 * ride that is built and seen (its district is built and not hidden from afar) can be clicked.
 */
function rideClickVolumes(life: SquareLife): ClickVolume[] {
  const volumes: ClickVolume[] = [];
  for (const id of RIDE_ORDER) {
    const { pivot, spec } = life.rides[id];
    if (pivot === null || !isSeen(pivot)) continue;
    spec.click.forEach((volume, index) => {
      volumes.push({
        kind: "cylinder",
        circle: {
          kind: "circle",
          id: `ride:${id}:${index}`,
          center: { x: volume.x, y: 0, z: volume.z },
          radius: volume.radiusM,
        },
        heightM: volume.heightM,
        target: { kind: "ride", rideId: id },
      });
    });
  }
  return volumes;
}

/** Where the character stands to pet an animal: a little away from it, on the side it comes from. */
export function petStandPoint(animal: GroundPoint, from: GroundPoint): GroundPoint {
  const dx = from.x - animal.x;
  const dz = from.z - animal.z;
  const length = Math.hypot(dx, dz);
  if (length === 0) return { x: animal.x, z: animal.z + PETTING.standOffM };
  return {
    x: animal.x + (dx / length) * PETTING.standOffM,
    z: animal.z + (dz / length) * PETTING.standOffM,
  };
}

/** The counters an activity remembers: a new walk or a jump of the character ends it. */
function versionOf(sim: PlayerSim): ActivityVersion {
  return { moves: sim.moveVersion, places: sim.placeVersion };
}

function sameVersion(version: ActivityVersion, sim: PlayerSim): boolean {
  return version.moves === sim.moveVersion && version.places === sim.placeVersion;
}

/** The body stands where an apparatus' route ends, facing the way it faces there. */
function placeAtExit(sim: PlayerSim, runtime: ApparatusRuntime): void {
  stepPlayerTo(sim, runtime.exit.x, runtime.exit.z, runtime.exitYaw);
  sim.follower.speed = 0;
}

/** Ends whatever the character was doing (stands up, lets an animal go). */
export function endActivity(sim: PlayerSim, life: SquareLife, reducedMotion: boolean): void {
  const { activity } = sim;
  if (activity.kind === "seated") {
    const pivot = life.pivots.get(activity.seatId);
    if (pivot) pivot.userData.occupied = false;
  }
  if (activity.kind === "exercising") {
    // The moving parts are let go: the world's motion puts them back where they rest.
    const station = stationOf(life, activity.stationId);
    if (station) holdStationParts(station, life.pivots, false);
    // Broken off on request (another tool from "Aletler", a click): the body is back where it stood
    // before it took the station, so a new walk does not start inside the bench. Not when a walk or
    // a jump has already moved the character since (the versions differ).
    if (sameVersion(activity.version, sim)) {
      stepPlayerTo(sim, activity.from.x, activity.from.z, activity.from.yaw);
    }
  }
  if (activity.kind === "driving") {
    // Off the boat: it is moored, and the character stands on the pier where it boarded from.
    // Not when a walk or a jump has already moved the character since (the versions differ).
    dockBoat(life.boat);
    if (sameVersion(activity.version, sim)) {
      stepPlayerTo(
        sim,
        BOAT_DOCK.boarding.x,
        BOAT_DOCK.boarding.z,
        degToRad(BOAT_DOCK.boardingYawDeg),
      );
    }
    sim.follower.speed = 0;
  }
  if (activity.kind === "riding") {
    // Off the ride: the character stands at its boarding point, where it got on (not when a walk or
    // a jump has already moved it since: the versions differ). The ride then stops by itself, empty.
    if (sameVersion(activity.version, sim)) {
      const { boarding } = RIDES[activity.rideId];
      stepPlayerTo(sim, boarding.x, boarding.z, degToRad(boarding.yawDeg));
    }
    sim.follower.speed = 0;
  }
  if (activity.kind === "using") {
    // Broken off half way on request (a key, "Kalk", a click): the body is back on the ground,
    // where the route would have ended. Not when a walk or a jump has already moved the character
    // since (the versions differ): moving the follower would undo that.
    const runtime = life.apparatus.get(activity.apparatusId);
    if (runtime && sameVersion(activity.version, sim)) placeAtExit(sim, runtime);
  }
  if (activity.kind === "heading" && activity.target.kind === "animal") {
    const brain = life.animals.get(activity.target.animalId);
    if (brain) releaseAfterPet(brain, false, reducedMotion);
  }
  if (activity.kind === "petting") {
    const brain = life.animals.get(activity.animalId);
    const petted = activity.elapsedS >= PETTING.seconds / 2;
    if (brain) releaseAfterPet(brain, petted, reducedMotion);
  }
  sim.activity = { kind: "none" };
  sim.mount = null;
}

/**
 * The visitor asks to stand up (the "Kalk" button, a key that walks): a sitter or an exerciser goes
 * back to where it stood before it sat down or took the station (the seat itself lies inside its
 * navigation obstacle), a user of an apparatus to where its route ends; then the activity is over. (Moved, not placed: the camera
 * glides rather than snaps.)
 */
export function standUp(sim: PlayerSim, life: SquareLife, reducedMotion: boolean): void {
  const { activity } = sim;
  if (activity.kind === "driving") {
    leaveBoat(sim, life, reducedMotion);
    return;
  }
  if (activity.kind === "riding") {
    leaveRide(sim, life, reducedMotion);
    return;
  }
  // Off a station of the gym step by step (the activity ends when the character stands again).
  if (leaveStation(sim, reducedMotion)) return;
  if (activity.kind === "seated" || activity.kind === "exercising") {
    stepPlayerTo(sim, activity.from.x, activity.from.z, activity.from.yaw);
  }
  endActivity(sim, life, reducedMotion);
}

function writePoint(out: { x: number; z: number }, x: number, z: number): GroundPoint {
  out.x = x;
  out.z = z;
  return out;
}

/**
 * Where a target stands on the ground (the middle of its click volume), or null when it is gone.
 * Writes into `out` when given, so a caller that asks every frame allocates nothing.
 */
export function targetPoint(
  life: SquareLife,
  target: SquareTarget,
  out: { x: number; z: number } = { x: 0, z: 0 },
): GroundPoint | null {
  if (target.kind === "seat") {
    const seat = seatOf(life, target.seatId);
    return seat ? writePoint(out, seat.ground.x, seat.ground.z) : null;
  }
  if (target.kind === "apparatus") {
    const center = life.apparatus.get(target.apparatusId)?.apparatus.click.center;
    return center ? writePoint(out, center.x, center.z) : null;
  }
  if (target.kind === "station") {
    const station = stationOf(life, target.stationId);
    return station ? writePoint(out, station.ground.x, station.ground.z) : null;
  }
  if (target.kind === "vehicle") {
    return target.vehicleId === PIER_BOAT.id
      ? writePoint(out, life.boat.state.x, life.boat.state.z)
      : null;
  }
  if (target.kind === "ride") {
    const [volume] = RIDES[target.rideId].click;
    return volume ? writePoint(out, volume.x, volume.z) : null;
  }
  const brain = life.animals.get(target.animalId);
  return brain ? writePoint(out, brain.follower.x, brain.follower.z) : null;
}

/** Where the character walks for a target (in front of a seat or a station), or null when the target is gone. */
function goalOf(sim: PlayerSim, life: SquareLife, target: SquareTarget): GroundPoint | null {
  if (target.kind === "seat") {
    const seat = seatOf(life, target.seatId);
    return seat ? { x: seat.approach.x, z: seat.approach.z } : null;
  }
  if (target.kind === "apparatus") {
    const runtime = life.apparatus.get(target.apparatusId);
    return runtime ? { x: runtime.apparatus.approach.x, z: runtime.apparatus.approach.z } : null;
  }
  if (target.kind === "station") {
    const station = stationOf(life, target.stationId);
    return station ? { x: station.approach.x, z: station.approach.z } : null;
  }
  if (target.kind === "vehicle") {
    return target.vehicleId === PIER_BOAT.id
      ? { x: BOAT_DOCK.boarding.x, z: BOAT_DOCK.boarding.z }
      : null;
  }
  if (target.kind === "ride") {
    const { boarding } = RIDES[target.rideId];
    return { x: boarding.x, z: boarding.z };
  }
  const brain = life.animals.get(target.animalId);
  if (!brain) return null;
  return petStandPoint(
    { x: brain.follower.x, z: brain.follower.z },
    { x: sim.follower.x, z: sim.follower.z },
  );
}

/** Is the target the gym station the character already exercises on? */
export function isExercisingAt(sim: PlayerSim, target: SquareTarget): boolean {
  return (
    target.kind === "station" &&
    sim.activity.kind === "exercising" &&
    sim.activity.phase !== "leaving" &&
    sim.activity.stationId === target.stationId
  );
}

/**
 * Is the target a ride that cannot be boarded now (the roller coaster under reduced motion: it is
 * nothing without its motion)? The visitor is told so.
 */
function refused(life: SquareLife, target: SquareTarget, reducedMotion: boolean): boolean {
  if (!reducedMotion || target.kind !== "ride" || !RIDES[target.rideId].needsMotion) return false;
  const text = RIDE_REFUSED_TEXT[target.rideId];
  if (text) life.notice = { text, count: (life.notice?.count ?? 0) + 1 };
  return true;
}

/**
 * A click on a seat, an apparatus or an animal: ends what the character was doing, walks it to the
 * place in front of the seat (or at the start of the apparatus, or beside the animal, which sits
 * and waits) and remembers the target. Returns false when there is no way there, or when the thing
 * cannot be used now.
 */
export function visit(
  sim: PlayerSim,
  life: SquareLife,
  target: SquareTarget,
  grid: NavGrid,
  reducedMotion: boolean,
): boolean {
  // Already on this station: the click changes nothing (it would step off and take it again).
  if (isExercisingAt(sim, target)) return true;
  if (refused(life, target, reducedMotion)) return false;
  endActivity(sim, life, reducedMotion);
  const goal = goalOf(sim, life, target);
  if (goal === null || !moveOrPlace(sim, grid, goal, reducedMotion)) return false;
  if (target.kind === "animal") {
    const brain = life.animals.get(target.animalId);
    if (brain) holdForPet(brain);
  }
  sim.activity = { kind: "heading", target, version: versionOf(sim) };
  return true;
}

/** The swing's angle (radians) after riding it for `elapsedS`: it builds up to a steady arc. */
export function swingAngle(elapsedS: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  const { amplitudeDeg, periodS, buildUpS } = SEATING.ride;
  const build = Math.min(elapsedS / buildUpS, 1);
  return degToRad(amplitudeDeg) * build * Math.sin((elapsedS / periodS) * Math.PI * 2);
}

/**
 * The seesaw plank's tilt (radians, about its pivot's z axis; the +x end up when positive) after
 * riding it for `elapsedS`. Empty, it lies at its rest tilt (an end on the ground); ridden, it rocks
 * smoothly from there down to the other end and back (a cosine, so it starts without a jerk).
 * Under reduced motion it stays at rest.
 */
export function seesawTilt(elapsedS: number, reducedMotion: boolean): number {
  if (reducedMotion) return SEESAW_REST_TILT;
  const { periodS, ridePeakShare, rideSettlePerS } = PARK_MOTION.seesaw;
  const reach = ridePeakShare + (1 - ridePeakShare) * Math.exp(-rideSettlePerS * elapsedS);
  return SEESAW_REST_TILT * reach * Math.cos((elapsedS / periodS) * Math.PI * 2);
}

/** Moves the pivot a rider hangs on or sits on to where the ride has got to. */
function rideSeat(seat: Seat, pivot: Object3D, elapsedS: number, reducedMotion: boolean): void {
  if (seat.kind === "swing") pivot.rotation.x = swingAngle(elapsedS, reducedMotion);
  if (seat.kind === "seesaw") pivot.rotation.z = seesawTilt(elapsedS, reducedMotion);
}

const riderMatrix = new Matrix4();
const riderOffset = new Matrix4();
const yAxis = new Vector3(0, 1, 0);

/** The rider's hips above the root of the character, in the world. */
function riderHipM(): number {
  return SIT_HIP_HEIGHT_M * CHARACTER.scale;
}

/**
 * Where the body of a seated character is: on a bench, or carried by the pivot of a swing or a
 * seesaw (the seat's place in the pivot's frame, turned to face as the rider does, the hips sunk
 * onto it). Over the first `sitDownS` it slides and turns there from where the character stood
 * (`from`).
 */
function placeMount(
  sim: PlayerSim,
  seat: Seat,
  pivot: Object3D | undefined,
  from: { x: number; z: number; yaw: number },
  elapsedS: number,
): void {
  sim.mount ??= { position: new Vector3(), quaternion: new Quaternion() };
  const { position, quaternion } = sim.mount;
  if (seat.ride && pivot) {
    pivot.updateMatrixWorld(true);
    const { offset, yawDeg } = seat.ride;
    riderOffset.makeTranslation(offset.x, offset.y, offset.z);
    riderMatrix.multiplyMatrices(pivot.matrixWorld, riderOffset);
    // A seesaw rider sits with its knees up (its own hip height); on a swing the legs hang.
    const hip = seat.kind === "seesaw" ? seesawHipHeightM() * CHARACTER.scale : riderHipM();
    mountOnSeat(sim.mount, riderMatrix, degToRad(yawDeg), hip);
  } else {
    position.set(seat.ground.x, seat.seatHeightM - riderHipM(), seat.ground.z);
    quaternion.setFromAxisAngle(yAxis, degToRad(seat.yawDeg));
  }
  settleMount(sim.mount, from, elapsedS);
}

/**
 * Has the character arrived where a target asks it to stand? It must have stopped, and the place
 * it stopped at must be close to that spot (the planner snaps a blocked spot to the nearest free
 * one, a little short of it).
 */
function arrived(sim: PlayerSim, life: SquareLife, target: SquareTarget): boolean {
  if (sim.follower.moving) return false;
  const goal = goalOf(sim, life, target);
  if (goal === null) return false;
  const limit = target.kind === "animal" ? PETTING.arriveM : SEATING.arriveM;
  return Math.hypot(goal.x - sim.follower.x, goal.z - sim.follower.z) <= limit;
}

/** How a sitter on a seat of this kind is held. */
const POSTURE_OF_SEAT: Record<Seat["kind"], Posture> = {
  bench: "sit",
  swing: "swing",
  seesaw: "seesaw",
};

/**
 * The character is at the approach of a station: it gets onto it (walks to the seat, sits down, takes
 * hold of the weight) and then repeats the exercise until it stands up. Under reduced motion it is
 * placed at once and holds its first pose (no repetitions).
 */
function startExercise(
  sim: PlayerSim,
  life: SquareLife,
  station: Station,
  reducedMotion: boolean,
): void {
  const from = { x: sim.follower.x, z: sim.follower.z, yaw: sim.follower.yaw };
  holdStationParts(station, life.pivots, true);
  const getting = planGettingOn(station, from);
  const activity: ExercisingActivity = {
    kind: "exercising",
    stationId: station.id,
    posture: POSTURE_OF_STATION[station.kind],
    version: versionOf(sim),
    elapsedS: 0,
    from,
    still: reducedMotion,
    phase: reducedMotion ? "repeating" : "taking",
    getting,
    clockS: reducedMotion ? getting.totalS : 0,
    stage: { kind: "walk", t: 0 },
    repS: 0,
    rep: { amount: 0, count: 0 },
    amount: 0,
    cycle: reducedMotion ? 0 : restingCycle(station, life.pivots),
    pace: 0,
    yaw: from.yaw,
    walkedM: reducedMotion ? getting.walkM : 0,
    then: null,
  };
  sim.activity = activity;
  placeExercise(sim, activity, life.pivots, 0);
}

/**
 * Off a station the way it was taken: the weight goes back, the body stands up and walks to where it
 * came from; then `then` is carried out (a walk asked for by a click; the last
 * command wins, so standing up or a walking key drops it). Returns
 * false when there is nothing to play (not on a station, or reduced motion): the caller ends the
 * activity at once.
 */
export function leaveStation(
  sim: PlayerSim,
  reducedMotion: boolean,
  then: (() => void) | null = null,
): boolean {
  const { activity } = sim;
  if (activity.kind !== "exercising" || reducedMotion) return false;
  activity.phase = "leaving";
  activity.then = then;
  return true;
}

function sitDown(sim: PlayerSim, life: SquareLife, seat: Seat, reducedMotion: boolean): void {
  const from = { x: sim.follower.x, z: sim.follower.z, yaw: sim.follower.yaw };
  sim.follower.x = seat.ground.x;
  sim.follower.z = seat.ground.z;
  sim.follower.yaw = degToRad(seat.yawDeg);
  const pivot = life.pivots.get(seat.id);
  if (pivot) pivot.userData.occupied = true;
  const elapsedS = reducedMotion ? SEATING.sitDownS : 0;
  sim.activity = {
    kind: "seated",
    seatId: seat.id,
    posture: POSTURE_OF_SEAT[seat.kind],
    version: versionOf(sim),
    elapsedS,
    from,
  };
  placeMount(sim, seat, pivot, from, elapsedS);
}

/** The route is over (or skipped under reduced motion): the body stands where it ends. */
function finishUsing(sim: PlayerSim, life: SquareLife, runtime: ApparatusRuntime): void {
  placeAtExit(sim, runtime);
  sim.activity = { kind: "none" };
  sim.mount = null;
  life.completed = {
    apparatusId: runtime.apparatus.id,
    count: (life.completed?.count ?? 0) + 1,
  };
}

/**
 * The character is at the start of an apparatus: it follows the route. Under reduced motion nothing
 * is animated: the body is placed where the route ends at once.
 */
function startUsing(
  sim: PlayerSim,
  life: SquareLife,
  runtime: ApparatusRuntime,
  reducedMotion: boolean,
): void {
  sim.activity = {
    kind: "using",
    apparatusId: runtime.apparatus.id,
    posture: "stand",
    version: versionOf(sim),
    elapsedS: 0,
    exit: { x: runtime.exit.x, z: runtime.exit.z, yaw: runtime.exitYaw },
  };
  if (reducedMotion) {
    finishUsing(sim, life, runtime);
    return;
  }
  placeOnRoute(sim, runtime, 0);
}

function startPetting(sim: PlayerSim, life: SquareLife, brain: AnimalBrain): void {
  sim.follower.yaw = Math.atan2(
    brain.follower.x - sim.follower.x,
    brain.follower.z - sim.follower.z,
  );
  sim.activity = { kind: "petting", animalId: brain.id, version: versionOf(sim), elapsedS: 0 };
  life.heart = { animalId: brain.id, ageS: 0 };
}

const boatBase = new Matrix4();
const boatTurn = new Quaternion();
const boatPlace = new Vector3();
const unitOne = new Vector3(1, 1, 1);

/**
 * Where the body of a driver is: on the boat's seat (the seat's place in the boat's own frame,
 * turned to face as the rider does, the hips sunk onto it), carried by the pivot of the boat's mesh
 * (it bobs, pitches and heels, and so does the rider). Without a pivot (the pier is not built, a
 * test) the boat's place on the water stands in for it. Over the first `sitDownS` the body slides
 * and turns there from where the character stood (`from`).
 */
function placeBoatMount(
  sim: PlayerSim,
  boat: BoatRuntime,
  from: { x: number; z: number; yaw: number },
  elapsedS: number,
): void {
  sim.mount ??= { position: new Vector3(), quaternion: new Quaternion() };
  const { pivot, state } = boat;
  if (pivot) {
    pivot.updateMatrixWorld(true);
    boatBase.copy(pivot.matrixWorld);
  } else {
    boatPlace.set(state.x, SEA_LEVEL, state.z);
    boatTurn.setFromAxisAngle(yAxis, state.yaw);
    boatBase.compose(boatPlace, boatTurn, unitOne);
  }
  const { rider } = MOTOR_BOAT;
  riderOffset.makeTranslation(rider.offset.x, rider.offset.y, rider.offset.z);
  riderMatrix.multiplyMatrices(boatBase, riderOffset);
  mountOnSeat(sim.mount, riderMatrix, degToRad(rider.yawDeg), riderHipM());
  settleMount(sim.mount, from, elapsedS);
}

/** The character is the boat's place: the camera and what follows the follower go with it. */
function followBoat(sim: PlayerSim, boat: BoatRuntime): void {
  const { follower } = sim;
  follower.x = boat.state.x;
  follower.z = boat.state.z;
  follower.yaw = boat.state.yaw;
  follower.speed = 0;
  follower.moving = false;
  sim.target.x = follower.x;
  sim.target.z = follower.z;
}

/**
 * The character is on the pier at the boarding point: it steps aboard, the boat at its mooring. It
 * settles onto the seat over `sitDownS` (the boat waits meanwhile), or at once under reduced
 * motion.
 */
function startDriving(sim: PlayerSim, life: SquareLife, reducedMotion: boolean): void {
  const from = { x: sim.follower.x, z: sim.follower.z, yaw: sim.follower.yaw };
  dockBoat(life.boat);
  const elapsedS = reducedMotion ? SEATING.sitDownS : 0;
  sim.activity = {
    kind: "driving",
    vehicleId: PIER_BOAT.id,
    posture: "sit",
    version: versionOf(sim),
    elapsedS,
    phaseS: 0,
    from,
    phase: reducedMotion ? "driving" : "boarding",
    resumed: false,
  };
  followBoat(sim, life.boat);
  placeBoatMount(sim, life.boat, from, elapsedS);
}

/** How the boat is driven now (the boat's driver reads it every frame). */
export function boatModeOf(sim: PlayerSim): BoatMode {
  const { activity } = sim;
  if (activity.kind !== "driving") return "idle";
  if (activity.phase === "driving") return "driving";
  return activity.phase === "returning" ? "returning" : "idle";
}

/** The way back is broken off (a click on the water, a key): the ride goes on, and says so. */
function resumeDriving(activity: Extract<PlayerSim["activity"], { kind: "driving" }>): void {
  activity.phase = "driving";
  activity.phaseS = 0;
  activity.resumed = true;
}

/**
 * A click or tap on the water while driving: the boat drives there by itself (and takes the way
 * back's place if it was on it). Returns false when the character is not driving or is still
 * settling onto the seat.
 */
export function driveBoatTo(sim: PlayerSim, life: SquareLife, x: number, z: number): boolean {
  const { activity } = sim;
  if (activity.kind !== "driving" || activity.phase === "boarding") return false;
  if (activity.phase === "returning") resumeDriving(activity);
  steerBoatTo(life.boat, x, z);
  return true;
}

/**
 * "İn": near the mooring (or under reduced motion, which animates nothing, or while it is already
 * on its way back) the character gets off at once; farther out the boat first drives back by
 * itself.
 */
function leaveBoat(sim: PlayerSim, life: SquareLife, reducedMotion: boolean): void {
  const { activity } = sim;
  if (activity.kind !== "driving") return;
  const near = distanceToDock(life.boat) <= BOAT_DOCK.dockRadiusM;
  if (activity.phase === "returning" || near || reducedMotion) {
    endActivity(sim, life, reducedMotion);
    return;
  }
  activity.phase = "returning";
  activity.phaseS = 0;
  returnBoat(life.boat);
}

/**
 * One frame of driving: the character follows the boat, takes its seat, and the way back ends when
 * the boat has reached its mooring (or after `BOAT_RETURN.timeoutS`, when it is moored by force).
 * Keys held on the way back take the wheel, as a click on the water does.
 */
function stepDriving(
  sim: PlayerSim,
  life: SquareLife,
  activity: Extract<PlayerSim["activity"], { kind: "driving" }>,
  dt: number,
  reducedMotion: boolean,
): void {
  if (activity.phase === "boarding" && activity.elapsedS >= SEATING.sitDownS) {
    activity.phase = "driving";
    activity.phaseS = 0;
  }
  if (activity.phase === "returning" && isSteering(life.boat.control)) resumeDriving(activity);
  activity.phaseS += dt;
  if (
    activity.phase === "returning" &&
    (hasReturned(life.boat) || activity.phaseS >= BOAT_RETURN.timeoutS)
  ) {
    endActivity(sim, life, reducedMotion);
    return;
  }
  followBoat(sim, life.boat);
  placeBoatMount(sim, life.boat, activity.from, activity.elapsedS);
}

type RidingActivity = Extract<PlayerSim["activity"], { kind: "riding" }>;

/** The rider's hips above the root of the character for a posture of a ride, in the world. */
function rideHipM(posture: Posture): number {
  return posture === "astride" ? astrideHipHeightM() * CHARACTER.scale : riderHipM();
}

const rideSeatScratch = new Matrix4();
const Y_AXIS = new Vector3(0, 1, 0);

/**
 * Where the body of a rider is: on the ride's seat, worked out from the ride's motion state (the
 * ride has been stepped this frame; the cabins and horses are instances with no object to ask), the
 * hips sunk onto it. Over the first `sitDownS` (of `settledS`) it slides and turns there from where
 * the character stood (`from`); getting off onto a walkway runs the same way back.
 */
function placeRideMount(
  sim: PlayerSim,
  life: SquareLife,
  activity: RidingActivity,
  settledS = activity.elapsedS,
): void {
  sim.mount ??= { position: new Vector3(), quaternion: new Quaternion() };
  rideSeatMatrix(life.rides[activity.rideId], activity.slot, rideSeatScratch);
  const { posture } = life.rides[activity.rideId].spec;
  mountOnSeat(sim.mount, rideSeatScratch, 0, rideHipM(posture));
  settleMount(sim.mount, activity.from, settledS);
}

/** The character is the rider's place: the camera and what follows the follower go with it. */
function followRide(sim: PlayerSim): void {
  const { follower, mount } = sim;
  if (mount) {
    follower.x = mount.position.x;
    follower.z = mount.position.z;
  }
  follower.speed = 0;
  follower.moving = false;
  sim.target.x = follower.x;
  sim.target.z = follower.z;
}

/**
 * The character is at the ride's boarding point: it waits there, facing the ride, until a slot is
 * at the entrance (the ride was called on the way and is stopping with one there). Under reduced
 * motion nothing is animated: the slot is put at the entrance and the rider sits at once.
 */
function startRiding(
  sim: PlayerSim,
  life: SquareLife,
  rideId: RideId,
  reducedMotion: boolean,
): void {
  const runtime = life.rides[rideId];
  const { boarding } = runtime.spec;
  const from = { x: sim.follower.x, z: sim.follower.z };
  sim.follower.yaw = degToRad(boarding.yawDeg);
  sim.activity = {
    kind: "riding",
    rideId,
    slot: -1,
    // It stands on the platform while it waits; the ride's posture comes with boarding.
    posture: "stand",
    version: versionOf(sim),
    elapsedS: 0,
    phaseS: 0,
    from: { x: from.x, y: 0, z: from.z, yaw: sim.follower.yaw },
    phase: "waiting",
    walkedM: 0,
    still: reducedMotion,
    motionChanges: 0,
  };
  if (!reducedMotion) return;
  // A ride that stands still is called and ready at once.
  stepRide(runtime, "call", -1, 0, true);
  const activity = sim.activity;
  if (activity.kind === "riding") beginBoarding(sim, life, activity, runtime.id, reducedMotion);
}

/** A slot is at the entrance: the rider takes it (over `sitDownS`, or at once under reduced motion). */
function beginBoarding(
  sim: PlayerSim,
  life: SquareLife,
  activity: RidingActivity,
  rideId: RideId,
  reducedMotion: boolean,
): void {
  const slot = rideEntranceSlot(life.rides[rideId]);
  if (slot < 0) return;
  activity.slot = slot;
  activity.posture = life.rides[rideId].spec.posture;
  activity.elapsedS = reducedMotion ? SEATING.sitDownS : 0;
  activity.phase = reducedMotion ? "running" : "boarding";
  activity.phaseS = 0;
  placeRideMount(sim, life, activity);
  followRide(sim);
}

const walkSpot: WalkwaySpot = { x: 0, y: 0, z: 0, yaw: 0, done: false };

/** The body stands on the ride's walkway, `walkedM` from the boarding point, facing the way it goes. */
function placeOnWalkway(
  sim: PlayerSim,
  activity: RidingActivity,
  spec: RideSpec,
  down: boolean,
): WalkwaySpot {
  walkwaySpot(spec, activity.walkedM, down, walkSpot);
  sim.mount ??= { position: new Vector3(), quaternion: new Quaternion() };
  sim.mount.position.set(walkSpot.x, walkSpot.y, walkSpot.z);
  sim.mount.quaternion.setFromAxisAngle(Y_AXIS, walkSpot.yaw);
  followRide(sim);
  sim.follower.yaw = walkSpot.yaw;
  sim.follower.speed = RIDE_SIM.walkMps;
  return walkSpot;
}

/** Up the stairs to beside the seat; there the character takes it (`beginBoarding`). */
function stepClimbing(
  sim: PlayerSim,
  life: SquareLife,
  activity: RidingActivity,
  dt: number,
): void {
  const { spec } = life.rides[activity.rideId];
  activity.walkedM += RIDE_SIM.walkMps * dt;
  const spot = placeOnWalkway(sim, activity, spec, false);
  if (!spot.done) return;
  activity.from.x = spot.x;
  activity.from.y = spot.y;
  activity.from.z = spot.z;
  activity.from.yaw = spot.yaw;
  beginBoarding(sim, life, activity, activity.rideId, false);
}

/**
 * Off the seat onto the platform (over `sitDownS`) and back down to the boarding point, where the
 * activity ends.
 */
function stepLeaving(
  sim: PlayerSim,
  life: SquareLife,
  activity: RidingActivity,
  dt: number,
  reducedMotion: boolean,
): void {
  const { spec } = life.rides[activity.rideId];
  if (activity.phaseS < SEATING.sitDownS) {
    placeRideMount(sim, life, activity, SEATING.sitDownS - activity.phaseS);
    followRide(sim);
    return;
  }
  activity.walkedM -= RIDE_SIM.walkMps * dt;
  const { done, yaw } = placeOnWalkway(sim, activity, spec, true);
  if (!done) return;
  endActivity(sim, life, reducedMotion);
  sim.follower.yaw = yaw;
}

/**
 * How a ride is asked to move, by what the character does: called (it stops with a slot at the
 * entrance) while the character is on its way, within `RIDE_SIM.callWithinM` of the boarding point,
 * or waits or boards; running while it rides; bringing the rider's slot back when it asked to get
 * off; otherwise idle.
 */
export function rideModeOf(sim: PlayerSim, rideId: RideId): RideMode {
  const { activity } = sim;
  if (activity.kind === "heading") {
    if (activity.target.kind !== "ride" || activity.target.rideId !== rideId) return "idle";
    const { boarding } = RIDES[rideId];
    const near =
      Math.hypot(sim.follower.x - boarding.x, sim.follower.z - boarding.z) <= RIDE_SIM.callWithinM;
    return near ? "call" : "idle";
  }
  if (activity.kind !== "riding" || activity.rideId !== rideId) return "idle";
  if (activity.phase === "running") return "run";
  return activity.phase === "stopping" ? "stopRider" : "call";
}

/** One frame of every ride: each moves as the character's activity asks. `dt` is the frame time in seconds. */
export function stepRides(
  sim: PlayerSim,
  life: SquareLife,
  dt: number,
  reducedMotion: boolean,
): void {
  const { activity } = sim;
  for (let index = 0; index < RIDE_ORDER.length; index += 1) {
    const id = RIDE_ORDER[index];
    if (id === undefined) continue;
    const slot = activity.kind === "riding" && activity.rideId === id ? activity.slot : -1;
    stepRide(life.rides[id], rideModeOf(sim, id), slot, dt, reducedMotion);
  }
}

/**
 * "İn": a ride that runs is asked to stop and to bring the rider's slot to the entrance (`stopping`,
 * "Dolap durduruluyor."); while it does, or before the ride has started, or under reduced motion
 * (which animates nothing), the character gets off at once ("Hemen in"). On its way up a ride's
 * stairs it turns round and walks back down.
 */
function leaveRide(sim: PlayerSim, life: SquareLife, reducedMotion: boolean): void {
  const { activity } = sim;
  if (activity.kind !== "riding") return;
  if (!reducedMotion && activity.phase === "climbing") {
    activity.phase = "leaving";
    // It stands already: straight to the walk down.
    activity.phaseS = SEATING.sitDownS;
    return;
  }
  if (reducedMotion || activity.phase !== "running") {
    endActivity(sim, life, reducedMotion);
    return;
  }
  activity.phase = "stopping";
  activity.phaseS = 0;
}

/**
 * One frame of a ride: it waits for a slot at the entrance, settles onto the seat, is carried, and
 * on "İn" gets off once the ride has brought the slot back (or after `RIDE_SIM.stopTimeoutS`).
 */
function stepRiding(
  sim: PlayerSim,
  life: SquareLife,
  activity: RidingActivity,
  dt: number,
  reducedMotion: boolean,
): void {
  const runtime = life.rides[activity.rideId];
  activity.phaseS += dt;
  // The motion setting may change while the character is on the ride: the ride stops or goes on, and
  // the status bar says so (once per change). While it only waits on the platform nothing is said.
  if (activity.still !== reducedMotion) {
    activity.still = reducedMotion;
    if (activity.phase !== "waiting") activity.motionChanges += 1;
  }
  if (activity.phase === "waiting") {
    if (!rideReadyToBoard(runtime)) return;
    if (runtime.spec.walkway && !reducedMotion) activity.phase = "climbing";
    else beginBoarding(sim, life, activity, activity.rideId, reducedMotion);
    return;
  }
  if (activity.phase === "climbing") {
    // Reduced motion turned on on the stairs: the seat is taken at once.
    if (reducedMotion) beginBoarding(sim, life, activity, activity.rideId, true);
    else stepClimbing(sim, life, activity, dt);
    return;
  }
  if (activity.phase === "leaving") {
    if (reducedMotion) endActivity(sim, life, true);
    else stepLeaving(sim, life, activity, dt, reducedMotion);
    return;
  }
  if (activity.phase === "boarding" && activity.elapsedS >= SEATING.sitDownS) {
    activity.phase = "running";
    activity.phaseS = 0;
  }
  if (
    activity.phase === "stopping" &&
    (rideStoppedForRider(runtime, activity.slot) ||
      activity.phaseS >= (runtime.spec.stopTimeoutS ?? RIDE_SIM.stopTimeoutS))
  ) {
    if (runtime.spec.walkway && !reducedMotion && rideStoppedForRider(runtime, activity.slot)) {
      activity.phase = "leaving";
      activity.phaseS = 0;
      activity.posture = "stand";
      return;
    }
    endActivity(sim, life, reducedMotion);
    return;
  }
  placeRideMount(sim, life, activity);
  followRide(sim);
}

/** What the character does on arrival at its target. */
function arriveAt(
  sim: PlayerSim,
  life: SquareLife,
  target: SquareTarget,
  reducedMotion: boolean,
): void {
  if (target.kind === "seat") {
    const seat = seatOf(life, target.seatId);
    if (seat) sitDown(sim, life, seat, reducedMotion);
    return;
  }
  if (target.kind === "apparatus") {
    const runtime = life.apparatus.get(target.apparatusId);
    if (runtime) startUsing(sim, life, runtime, reducedMotion);
    return;
  }
  if (target.kind === "station") {
    const station = stationOf(life, target.stationId);
    if (station) startExercise(sim, life, station, reducedMotion);
    else endActivity(sim, life, reducedMotion);
    return;
  }
  if (target.kind === "vehicle") {
    if (target.vehicleId === PIER_BOAT.id) startDriving(sim, life, reducedMotion);
    else endActivity(sim, life, reducedMotion);
    return;
  }
  if (target.kind === "ride") {
    // Reduced motion was turned on on the way.
    if (refused(life, target, reducedMotion)) endActivity(sim, life, reducedMotion);
    else startRiding(sim, life, target.rideId, reducedMotion);
    return;
  }
  const brain = life.animals.get(target.animalId);
  if (brain) startPetting(sim, life, brain);
  else endActivity(sim, life, reducedMotion);
}

/** One frame of an exercise. Once the character is off the station it stands where it came from. */
function stepExercise(
  sim: PlayerSim,
  life: SquareLife,
  activity: ExercisingActivity,
  dt: number,
  reducedMotion: boolean,
): void {
  if (stepVisit(sim, activity, life.pivots, dt, reducedMotion)) return;
  // It has walked back: it stands there facing the way it went, not as it first stood.
  activity.from.yaw = activity.yaw;
  sim.follower.speed = 0;
  endActivity(sim, life, reducedMotion);
  activity.then?.();
}

/** One frame of the character's activity and of the heart. */
export function stepActivity(
  sim: PlayerSim,
  life: SquareLife,
  dt: number,
  reducedMotion: boolean,
): void {
  if (life.heart) {
    life.heart.ageS += dt;
    if (life.heart.ageS >= PETTING.heart.seconds) life.heart = null;
  }
  const { activity } = sim;
  if (activity.kind === "none") return;
  if (!sameVersion(activity.version, sim)) {
    endActivity(sim, life, reducedMotion);
    return;
  }
  if (activity.kind === "heading") {
    if (sim.follower.moving) return;
    if (arrived(sim, life, activity.target)) arriveAt(sim, life, activity.target, reducedMotion);
    // The walk ended somewhere else (the way was blocked): nothing to do there.
    else endActivity(sim, life, reducedMotion);
    return;
  }
  activity.elapsedS += dt;
  if (activity.kind === "petting") {
    if (activity.elapsedS >= PETTING.seconds) endActivity(sim, life, reducedMotion);
    return;
  }
  if (activity.kind === "using") {
    const runtime = life.apparatus.get(activity.apparatusId);
    if (!runtime) {
      endActivity(sim, life, reducedMotion);
      return;
    }
    const sample = placeOnRoute(sim, runtime, activity.elapsedS);
    activity.posture = sample.posture;
    if (sample.done) finishUsing(sim, life, runtime);
    return;
  }
  if (activity.kind === "exercising") {
    stepExercise(sim, life, activity, dt, reducedMotion);
    return;
  }
  if (activity.kind === "driving") {
    stepDriving(sim, life, activity, dt, reducedMotion);
    return;
  }
  if (activity.kind === "riding") {
    stepRiding(sim, life, activity, dt, reducedMotion);
    return;
  }
  const seat = seatOf(life, activity.seatId);
  if (!seat) return;
  const pivot = life.pivots.get(seat.id);
  if (seat.ride && pivot) rideSeat(seat, pivot, activity.elapsedS, reducedMotion);
  placeMount(sim, seat, pivot, activity.from, activity.elapsedS);
}
