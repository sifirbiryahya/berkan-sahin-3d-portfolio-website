import { MathUtils, type Quaternion, Vector3, type Object3D } from "three";

import { GYM_TRANSITION, itemPointInto, mixRep, type MovingPart, type Station } from "@/config/gym";
import { FULL_TURN, degToRad, type Vec3 } from "@/lib/geometry";

import { exerciseHands, type ExerciseMoment } from "./body";
import type { GettingOn } from "./stage";

/**
 * The moving parts of a station (stage 16D; it was the bench press's barbell alone): while the
 * station is used, each part goes with the exercise (`PartMotion` of `config/gym/stations.ts`);
 * let go, it settles back to where it rests. The pivots are found by the parts' names in the built
 * world. No allocation per frame.
 */

const left = new Vector3();
const right = new Vector3();
const restPoint: Vec3 = { x: 0, y: 0, z: 0 };
const target = new Vector3();

/** An offset of the item's frame turned into the world, added to `out`. */
function addItemOffset(station: Station, offset: Vec3, share: number, out: Vector3): void {
  const yaw = degToRad(station.item.yawDeg);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  out.x += (offset.x * cos + offset.z * sin) * share;
  out.y += offset.y * share;
  out.z += (-offset.x * sin + offset.z * cos) * share;
}

/** A part's resting place in the world, into `out`. */
export function partRest(station: Station, part: MovingPart, out: Vector3): Vector3 {
  itemPointInto(station.item, part.rest, restPoint);
  return out.set(restPoint.x, part.rest.y, restPoint.z);
}

const hinge = new Vector3();

/** A turn about an axis of the item's frame, in the world. */
function itemTurn(station: Station, axis: "x" | "y", rad: number, out: Quaternion): Quaternion {
  const yaw = degToRad(station.item.yawDeg);
  if (axis === "y") hinge.set(0, 1, 0);
  else hinge.set(Math.cos(yaw), 0, -Math.sin(yaw));
  return out.setFromAxisAngle(hinge, rad);
}

/** How a part is turned when nobody uses it (a lever stands at the start of its way). */
export function partRestTurn(station: Station, part: MovingPart, out: Quaternion): Quaternion {
  const { motion } = part;
  if (motion.kind !== "rotate") return out.identity();
  return itemTurn(station, motion.axis, degToRad(motion.deg.rest), out);
}

/** How far the weight has been taken over from where it rests, 0..1. */
function gripOf(moment: ExerciseMoment): number {
  const { kind, t } = moment.stage;
  if (kind === "repeat") return 1;
  return kind === "grip" ? smooth(t) : 0;
}

const UP = new Vector3(0, 1, 0);

/** The cable a part hangs on: a mesh one metre long along y, a child of the part's pivot. */
interface Cable {
  mesh: Object3D;
  /** Where it comes from, in the world. */
  from: Vector3;
}

const cables = new WeakMap<Object3D, Cable>();
const along = new Vector3();

/** Hangs a part (its pivot) on a cable from a place in the world. */
export function hangOnCable(pivot: Object3D, mesh: Object3D, from: Vector3): void {
  cables.set(pivot, { mesh, from });
  pivot.add(mesh);
  pullCable(pivot);
}

/** Draws the cable of a part, if it has one, from where it comes from to where the part is now. */
function pullCable(pivot: Object3D): void {
  const cable = cables.get(pivot);
  if (!cable) return;
  along.subVectors(cable.from, pivot.position);
  const length = along.length();
  cable.mesh.scale.y = length;
  cable.mesh.quaternion.setFromUnitVectors(UP, along.divideScalar(length));
}

const smooth = (t: number): number => MathUtils.smoothstep(t, 0, 1);

/**
 * Moves the station's parts to where they are at a moment of the exercise. Until the hands take
 * hold of them they stay where they rest.
 */
export function moveStationParts(
  getting: GettingOn,
  pivots: ReadonlyMap<string, Object3D>,
  moment: ExerciseMoment,
): void {
  const { station } = getting;
  if (station.moving.length === 0) return;
  const grip = gripOf(moment);
  const amount = moment.stage.kind === "repeat" ? moment.amount : 0;
  let handsFound = false;
  for (const part of station.moving) {
    const pivot = pivots.get(part.name);
    if (!pivot) continue;
    const { motion } = part;
    partRest(station, part, pivot.position);
    partRestTurn(station, part, pivot.quaternion);
    if (motion.kind === "hands") {
      if (grip === 0) continue;
      if (!handsFound) {
        exerciseHands(getting, moment, left, right);
        handsFound = true;
      }
      if (motion.hand === "left") target.copy(left);
      else if (motion.hand === "right") target.copy(right);
      else target.copy(left).lerp(right, 1 / 2);
      pivot.position.lerp(target, smooth(Math.min(1, grip / GYM_TRANSITION.closeShare)));
    } else if (motion.kind === "translate") {
      const { offset } = motion;
      addItemOffset(station, offset.rest, grip * (1 - amount), pivot.position);
      addItemOffset(station, offset.peak, grip * amount, pivot.position);
    } else if (motion.kind === "rotate") {
      itemTurn(station, motion.axis, degToRad(mixRep(motion.deg, amount)), pivot.quaternion);
    } else {
      itemTurn(station, "x", moment.cycle, pivot.quaternion);
      stoppedAt.set(pivot, moment.cycle);
    }
    pullCable(pivot);
  }
}

/** How far round a part that spins was when it was last moved (radians): it stays there. */
const stoppedAt = new WeakMap<Object3D, number>();

/** Where the cardio's cycle starts: with the cranks as the last rider left them. */
export function restingCycle(station: Station, pivots: ReadonlyMap<string, Object3D>): number {
  for (const { name } of station.moving) {
    const pivot = pivots.get(name);
    const cycle = pivot && stoppedAt.get(pivot);
    if (cycle !== undefined) return cycle % FULL_TURN;
  }
  return 0;
}

/** Marks the station's pivots as held (the world's idle motion leaves them alone) or let go. */
export function holdStationParts(
  station: Station,
  pivots: ReadonlyMap<string, Object3D>,
  held: boolean,
): void {
  for (const part of station.moving) {
    const pivot = pivots.get(part.name);
    if (pivot) pivot.userData.occupied = held;
  }
}

/**
 * Lets a part that was let go settle back to where it rests (`rest`, turned as `restTurn`) at the
 * smoothing `k` (0..1 per frame), or puts it there at once (`k` null: reduced motion). A held part
 * is left to the exercise.
 */
export function settleStationPart(
  pivot: Object3D,
  rest: Vector3,
  restTurn: Quaternion,
  k: number | null,
): void {
  // Cranks stay as they were left: nothing turns them back.
  if (pivot.userData.occupied === true || stoppedAt.has(pivot)) return;
  if (k === null) {
    pivot.position.copy(rest);
    pivot.quaternion.copy(restTurn);
  } else {
    pivot.position.lerp(rest, k);
    pivot.quaternion.slerp(restTurn, k);
  }
  pullCable(pivot);
}
