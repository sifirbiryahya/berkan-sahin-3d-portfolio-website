import { Matrix4, Quaternion, Vector3, type Object3D } from "three";

import { CHARACTER } from "@/config/character";
import { GYM_STATIONS, type Station } from "@/config/gym";
import type { ClickVolume } from "@/config/navigation";
import { PARK_MOTION, SEESAW_REST_TILT } from "@/config/park";
import {
  PETTING,
  SEATING,
  SIT_HIP_HEIGHT_M,
  deriveSeats,
  type Seat,
  type SquareTarget,
} from "@/config/squareLife";
import { degToRad } from "@/lib/geometry";

import { holdForPet, releaseAfterPet, type AnimalBrain } from "../animals/animalBrain";
import { seesawHipHeightM, type Posture } from "../character/pose";
import {
  moveOrPlace,
  stepPlayerTo,
  type ActivityVersion,
  type PlayerSim,
} from "../character/playerSim";
import type { NavGrid } from "../navigation/grid";
import type { GroundPoint } from "../navigation/shapes";
import { createApparatusRuntimes, placeOnRoute, type ApparatusRuntime } from "./apparatus/using";
import { POSTURE_OF_STATION, carryBarbell, placeOnStation } from "./exercise/place";
import { exerciseRep } from "./exercise/rep";
import { settleMount } from "./settle";

/**
 * The small pleasures of the square, the park and the gym (stages 11, 12C and 12D), the logic: a
 * click on a seat, an apparatus, a station or an animal walks the character there; on arrival it
 * sits (a bench, a swing or a seesaw that then carries it), follows the route of the apparatus (the
 * slide, the monkey bars), takes the station and repeats its exercise until it stands up, or
 * crouches and pets the animal. Any new walk or jump of the character ends it. Plain mutable state, stepped by the
 * frame loop; nothing here renders.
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
   * The pivots of the swings and the seesaw in the built world, by seat id, and the barbell by
   * station id (found once the districts are built).
   */
  pivots: Map<string, Object3D>;
  /** The last route of an apparatus the character walked to its end, and how many have been (the status reads it). */
  completed: { apparatusId: string; count: number } | null;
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
    completed: null,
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
 * The seats, the stations, the apparatus and the animals as click volumes (upright cylinders); the
 * animals where they are now.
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
  return [...seats, ...stations, ...apparatus, ...animals];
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
    // The barbell is let go: the world's motion puts it back on its rack.
    const pivot = life.pivots.get(activity.stationId);
    if (pivot) pivot.userData.occupied = false;
    // Broken off on request (another tool from "Aletler", a click): the body is back where it stood
    // before it took the station, so a new walk does not start inside the bench. Not when a walk or
    // a jump has already moved the character since (the versions differ).
    if (sameVersion(activity.version, sim)) {
      stepPlayerTo(sim, activity.from.x, activity.from.z, activity.from.yaw);
    }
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
  if (activity.kind === "seated" || activity.kind === "exercising") {
    stepPlayerTo(sim, activity.from.x, activity.from.z, activity.from.yaw);
  }
  endActivity(sim, life, reducedMotion);
}

/** Where a target stands on the ground (the middle of its click volume), or null when it is gone. */
export function targetPoint(life: SquareLife, target: SquareTarget): GroundPoint | null {
  if (target.kind === "seat") {
    const seat = seatOf(life, target.seatId);
    return seat ? { x: seat.ground.x, z: seat.ground.z } : null;
  }
  if (target.kind === "apparatus") {
    const center = life.apparatus.get(target.apparatusId)?.apparatus.click.center;
    return center ? { x: center.x, z: center.z } : null;
  }
  if (target.kind === "station") {
    const station = stationOf(life, target.stationId);
    return station ? { x: station.ground.x, z: station.ground.z } : null;
  }
  const brain = life.animals.get(target.animalId);
  return brain ? { x: brain.follower.x, z: brain.follower.z } : null;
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
  const brain = life.animals.get(target.animalId);
  if (!brain) return null;
  return petStandPoint(
    { x: brain.follower.x, z: brain.follower.z },
    { x: sim.follower.x, z: sim.follower.z },
  );
}

/**
 * A click on a seat, an apparatus or an animal: ends what the character was doing, walks it to the
 * place in front of the seat (or at the start of the apparatus, or beside the animal, which sits
 * and waits) and remembers the target. Returns false when there is no way there.
 */
export function visit(
  sim: PlayerSim,
  life: SquareLife,
  target: SquareTarget,
  grid: NavGrid,
  reducedMotion: boolean,
): boolean {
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
const riderTurn = new Matrix4();
const riderSink = new Matrix4();
const unitScale = new Vector3();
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
    riderTurn.makeRotationY(degToRad(yawDeg));
    // A seesaw rider sits with its knees up (its own hip height); on a swing the legs hang.
    const hip = seat.kind === "seesaw" ? seesawHipHeightM() * CHARACTER.scale : riderHipM();
    riderSink.makeTranslation(0, -hip, 0);
    riderMatrix
      .multiplyMatrices(pivot.matrixWorld, riderOffset)
      .multiply(riderTurn)
      .multiply(riderSink);
    riderMatrix.decompose(position, quaternion, unitScale);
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
 * The character is at the approach of a station: it settles onto it over `sitDownS` and then
 * repeats the exercise until it stands up. Under reduced motion it is placed at once and holds its
 * first pose (no repetitions).
 */
function startExercise(
  sim: PlayerSim,
  life: SquareLife,
  station: Station,
  reducedMotion: boolean,
): void {
  const from = { x: sim.follower.x, z: sim.follower.z, yaw: sim.follower.yaw };
  const pivot = station.pivotName ? life.pivots.get(station.id) : undefined;
  if (pivot) pivot.userData.occupied = true;
  const elapsedS = reducedMotion ? SEATING.sitDownS : 0;
  sim.activity = {
    kind: "exercising",
    stationId: station.id,
    posture: POSTURE_OF_STATION[station.kind],
    version: versionOf(sim),
    elapsedS,
    from,
    rep: { amount: 0, count: 0 },
  };
  placeOnStation(sim, station, 0, from, elapsedS);
  if (pivot) carryBarbell(pivot, 0, elapsedS);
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
  const brain = life.animals.get(target.animalId);
  if (brain) startPetting(sim, life, brain);
  else endActivity(sim, life, reducedMotion);
}

/**
 * One frame of an exercise: the repetition clock starts once the body has settled onto the station,
 * the body is placed where the repetition has got to and the barbell (if any) goes with the hands.
 */
function stepExercise(
  sim: PlayerSim,
  life: SquareLife,
  activity: Extract<PlayerSim["activity"], { kind: "exercising" }>,
  reducedMotion: boolean,
): void {
  const station = stationOf(life, activity.stationId);
  if (!station) {
    endActivity(sim, life, reducedMotion);
    return;
  }
  exerciseRep(activity.elapsedS - SEATING.sitDownS, station, reducedMotion, activity.rep);
  placeOnStation(sim, station, activity.rep.amount, activity.from, activity.elapsedS);
  const pivot = life.pivots.get(station.id);
  if (pivot) carryBarbell(pivot, activity.rep.amount, activity.elapsedS);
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
    stepExercise(sim, life, activity, reducedMotion);
    return;
  }
  const seat = seatOf(life, activity.seatId);
  if (!seat) return;
  const pivot = life.pivots.get(seat.id);
  if (seat.ride && pivot) rideSeat(seat, pivot, activity.elapsedS, reducedMotion);
  placeMount(sim, seat, pivot, activity.from, activity.elapsedS);
}
