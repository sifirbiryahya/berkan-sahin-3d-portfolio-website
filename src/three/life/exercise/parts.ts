import { Quaternion, Vector3, type Object3D } from "three";

import { itemPointInto, mixRep, type MovingPart, type Station } from "@/config/gym";
import { SEATING } from "@/config/squareLife";
import { degToRad, type Vec3 } from "@/lib/geometry";
import { clamp01 } from "@/store/sequence";

import { stationHands } from "./hands";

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
const axis = new Vector3();
const IDENTITY = new Quaternion();

/** A direction of the item's frame (x, y or z) in the world. */
function itemAxis(station: Station, name: "x" | "y" | "z", out: Vector3): Vector3 {
  const yaw = degToRad(station.item.yawDeg);
  if (name === "y") return out.set(0, 1, 0);
  if (name === "x") return out.set(Math.cos(yaw), 0, -Math.sin(yaw));
  return out.set(Math.sin(yaw), 0, Math.cos(yaw));
}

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

/**
 * Moves the station's parts `amount` (0..1) of the way through a repetition. Before the body has
 * settled (`elapsedS` under `SEATING.sitDownS`) each part goes from where it rests to its place at
 * the start of a repetition.
 */
export function moveStationParts(
  station: Station,
  pivots: ReadonlyMap<string, Object3D>,
  amount: number,
  elapsedS: number,
): void {
  if (station.moving.length === 0) return;
  const settled = elapsedS >= SEATING.sitDownS;
  const settle = clamp01(elapsedS / SEATING.sitDownS);
  const rep = settled ? amount : 0;
  let handsFound = false;
  for (const part of station.moving) {
    const pivot = pivots.get(part.name);
    if (!pivot) continue;
    const { motion } = part;
    partRest(station, part, pivot.position);
    if (motion.kind === "hands") {
      if (!handsFound) {
        stationHands(station, rep, left, right);
        handsFound = true;
      }
      if (motion.hand === "left") target.copy(left);
      else if (motion.hand === "right") target.copy(right);
      else
        target
          .copy(left)
          .add(right)
          .multiplyScalar(1 / 2);
      pivot.position.lerp(target, settled ? 1 : settle);
      pivot.quaternion.copy(IDENTITY);
    } else if (motion.kind === "translate") {
      const { offset } = motion;
      if (settled) {
        addItemOffset(station, offset.rest, 1 - amount, pivot.position);
        addItemOffset(station, offset.peak, amount, pivot.position);
      } else {
        addItemOffset(station, offset.rest, settle, pivot.position);
      }
      pivot.quaternion.copy(IDENTITY);
    } else {
      const angle = settled ? mixRep(motion.deg, amount) : motion.deg.rest * settle;
      pivot.quaternion.setFromAxisAngle(itemAxis(station, motion.axis, axis), degToRad(angle));
    }
  }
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
 * Lets a part that was let go settle back to where it rests (`rest`, unturned) at the smoothing
 * `k` (0..1 per frame), or puts it there at once (`k` null: reduced motion). A held part is left
 * to the exercise.
 */
export function settleStationPart(pivot: Object3D, rest: Vector3, k: number | null): void {
  if (pivot.userData.occupied === true) return;
  if (k === null) {
    pivot.position.copy(rest);
    pivot.quaternion.copy(IDENTITY);
    return;
  }
  pivot.position.lerp(rest, k);
  pivot.quaternion.slerp(IDENTITY, k);
}
