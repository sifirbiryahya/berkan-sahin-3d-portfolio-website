import { MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from "three";

import { CHARACTER } from "@/config/character";
import type { ClickVolume } from "@/config/navigation";
import { PLAYGROUND_NAMES } from "@/config/playground";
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
import { moveOrPlace, type ActivityVersion, type PlayerSim } from "../character/playerSim";
import type { NavGrid } from "../navigation/grid";
import type { GroundPoint } from "../navigation/shapes";

/**
 * The small pleasures of the square (stage 11), the logic: a click on a seat or an animal walks the
 * character there; on arrival it sits (a bench, a swing that then carries it) or crouches and pets
 * the animal. Any new walk or jump of the character ends it. Plain mutable state, stepped by the
 * frame loop; nothing here renders.
 */

export interface SquareLife {
  seats: readonly Seat[];
  /** The animals on the square, registered by the component that moves them. */
  animals: Map<string, AnimalBrain>;
  /** The swing seats' pivots in the built world, by seat id (registered once the world exists). */
  pivots: Map<string, Object3D>;
  /** The heart over a petted animal: whose, and how long it has shown. */
  heart: { animalId: string; ageS: number } | null;
}

export function createSquareLife(): SquareLife {
  return {
    seats: deriveSeats(PLAYGROUND_NAMES.swingSeat),
    animals: new Map(),
    pivots: new Map(),
    heart: null,
  };
}

function seatOf(life: SquareLife, id: string): Seat | null {
  return life.seats.find((seat) => seat.id === id) ?? null;
}

/** The seats and the animals as click volumes (upright cylinders); the animals where they are now. */
export function squareClickVolumes(life: SquareLife): ClickVolume[] {
  const seats = life.seats.map((seat): ClickVolume => ({
    kind: "cylinder",
    circle: { kind: "circle", id: seat.id, center: seat.ground, radius: seat.click.radiusM },
    heightM: seat.click.heightM,
    target: { kind: "seat", seatId: seat.id },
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
  return [...seats, ...animals];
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

/** Ends whatever the character was doing (stands up, lets an animal go). */
export function endActivity(sim: PlayerSim, life: SquareLife, reducedMotion: boolean): void {
  const { activity } = sim;
  if (activity.kind === "seated") {
    const pivot = life.pivots.get(activity.seatId);
    if (pivot) pivot.userData.occupied = false;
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

/** Where the character walks for a target, or null when the target is gone. */
function goalOf(sim: PlayerSim, life: SquareLife, target: SquareTarget): GroundPoint | null {
  if (target.kind === "seat") {
    const seat = seatOf(life, target.seatId);
    return seat ? { x: seat.approach.x, z: seat.approach.z } : null;
  }
  const brain = life.animals.get(target.animalId);
  if (!brain) return null;
  return petStandPoint(
    { x: brain.follower.x, z: brain.follower.z },
    { x: sim.follower.x, z: sim.follower.z },
  );
}

/**
 * A click on a seat or an animal: ends what the character was doing, walks it to the place in
 * front of the seat (or beside the animal, which sits and waits) and remembers the target. Returns
 * false when there is no way there.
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

const riderMatrix = new Matrix4();
const riderOffset = new Matrix4();
const unitScale = new Vector3();
const yAxis = new Vector3(0, 1, 0);

/** The rider's hips above the root of the character, in the world. */
function riderHipM(): number {
  return SIT_HIP_HEIGHT_M * CHARACTER.scale;
}

const standing = new Vector3();
const standingTurn = new Quaternion();

/**
 * Where the body of a seated character is: on a bench, or carried by a swing's pivot. Over the
 * first `sitDownS` it slides and turns there from where the character stood (`from`).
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
  if (seat.swing && pivot) {
    pivot.updateMatrixWorld(true);
    riderOffset.makeTranslation(0, -seat.swing.dropM - riderHipM(), 0);
    riderMatrix.multiplyMatrices(pivot.matrixWorld, riderOffset);
    riderMatrix.decompose(position, quaternion, unitScale);
  } else {
    position.set(seat.ground.x, seat.seatHeightM - riderHipM(), seat.ground.z);
    quaternion.setFromAxisAngle(yAxis, degToRad(seat.yawDeg));
  }
  const t = Math.min(elapsedS / SEATING.sitDownS, 1);
  if (t >= 1) return;
  const eased = MathUtils.smoothstep(t, 0, 1);
  standing.set(from.x, 0, from.z);
  standingTurn.setFromAxisAngle(yAxis, from.yaw);
  position.lerpVectors(standing, position, eased);
  quaternion.slerpQuaternions(standingTurn, quaternion, eased);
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
  const limit = target.kind === "seat" ? SEATING.arriveM : PETTING.arriveM;
  return Math.hypot(goal.x - sim.follower.x, goal.z - sim.follower.z) <= limit;
}

function sitDown(sim: PlayerSim, life: SquareLife, seat: Seat, reducedMotion: boolean): void {
  const from = { x: sim.follower.x, z: sim.follower.z, yaw: sim.follower.yaw };
  sim.follower.x = seat.ground.x;
  sim.follower.z = seat.ground.z;
  sim.follower.yaw = degToRad(seat.yawDeg);
  const pivot = life.pivots.get(seat.id);
  if (pivot) pivot.userData.occupied = true;
  const elapsedS = reducedMotion ? SEATING.sitDownS : 0;
  sim.activity = { kind: "seated", seatId: seat.id, version: versionOf(sim), elapsedS, from };
  placeMount(sim, seat, pivot, from, elapsedS);
}

function startPetting(sim: PlayerSim, life: SquareLife, brain: AnimalBrain): void {
  sim.follower.yaw = Math.atan2(
    brain.follower.x - sim.follower.x,
    brain.follower.z - sim.follower.z,
  );
  sim.activity = { kind: "petting", animalId: brain.id, version: versionOf(sim), elapsedS: 0 };
  life.heart = { animalId: brain.id, ageS: 0 };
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
    const { target } = activity;
    if (!arrived(sim, life, target)) {
      // The walk ended somewhere else (the way was blocked): nothing to do there.
      endActivity(sim, life, reducedMotion);
      return;
    }
    if (target.kind === "seat") {
      const seat = seatOf(life, target.seatId);
      if (seat) sitDown(sim, life, seat, reducedMotion);
      return;
    }
    const brain = life.animals.get(target.animalId);
    if (brain) startPetting(sim, life, brain);
    else endActivity(sim, life, reducedMotion);
    return;
  }
  activity.elapsedS += dt;
  if (activity.kind === "petting") {
    if (activity.elapsedS >= PETTING.seconds) endActivity(sim, life, reducedMotion);
    return;
  }
  const seat = seatOf(life, activity.seatId);
  if (!seat) return;
  const pivot = life.pivots.get(seat.id);
  if (seat.swing && pivot) pivot.rotation.x = swingAngle(activity.elapsedS, reducedMotion);
  placeMount(sim, seat, pivot, activity.from, activity.elapsedS);
}
