import { Matrix4, Vector3 } from "three";

import { CAROUSEL, horseRingM } from "@/config/lunapark/carousel";
import { COASTER, COASTER_LINE } from "@/config/lunapark/coaster";
import { SHIP, benchXOf } from "@/config/lunapark/ship";
import { WHEEL, WHEEL_SEAT } from "@/config/lunapark/wheel";

import { slotAngle } from "./rideMotion";

/**
 * Where the seats of the rides are (stage 12F, docs/adr/0020, "Ek: binilen aletler"), in pure maths
 * from a ride's layout and its motion state. The cabins and the horses are instances of an
 * `InstancedMesh`: there is no object per seat to ask for a matrix, and the matrix of a pivot the
 * driver has just turned is only as fresh as the last render. So the seat is computed here, the same
 * way the driver places the instances, and the rider is put on it in the same frame.
 *
 * Every function writes into `out` and returns it; nothing is allocated per call. A seat matrix is
 * the place of the sitter's hips on the seat (world), facing the way the sitter faces.
 */

const scratch = new Matrix4();
const scratchB = new Matrix4();
const HALF_TURN = Math.PI;
const QUARTER_TURN = Math.PI / 2;

/** The wheel's angle of the cabin in `slot`: the wheel's turn plus the slot's place on the rim. */
export function cabinAngle(wheelAngle: number, slot: number): number {
  return wheelAngle + slotAngle(slot, WHEEL.cabinCount);
}

/**
 * The matrix of the cabin's hook in the hub's frame (the instance matrix of the cabin): on the rim,
 * the cabin always upright, so only the translation changes with the wheel's turn.
 */
export function cabinMatrix(wheelAngle: number, slot: number, out: Matrix4): Matrix4 {
  const angle = cabinAngle(wheelAngle, slot);
  return out.makeTranslation(WHEEL.radiusM * Math.sin(angle), -WHEEL.radiusM * Math.cos(angle), 0);
}

/** The seat of the cabin in `slot` in the world: on its bench, facing south, the cabin upright. */
export function cabinSeatMatrix(wheelAngle: number, slot: number, out: Matrix4): Matrix4 {
  const angle = cabinAngle(wheelAngle, slot);
  return out.makeTranslation(
    WHEEL.center.x + WHEEL.radiusM * Math.sin(angle) + WHEEL_SEAT.x,
    WHEEL.hubY - WHEEL.radiusM * Math.cos(angle) + WHEEL_SEAT.y,
    WHEEL.center.z + WHEEL_SEAT.z,
  );
}

/**
 * How high the horse in `slot` stands over its lowest (metres, 0 to twice the amplitude). It depends
 * on where the horse is on the platform (like a cam track under the real ones), and neighbours
 * alternate: so a horse that has stopped at the entrance is where the track puts it.
 */
export function horseBob(carouselAngle: number, slot: number): number {
  const { amplitudeM, cyclesPerTurn } = CAROUSEL.bob;
  const place = carouselAngle + slotAngle(slot, CAROUSEL.horseCount);
  const alternate = slot % 2 === 0 ? 0 : HALF_TURN;
  return amplitudeM * (1 - Math.cos(cyclesPerTurn * place + alternate));
}

/** The height of the horse's saddle seat over the ground (the platform's top, the lift and the bob). */
export function horseSeatY(carouselAngle: number, slot: number): number {
  return (
    CAROUSEL.platformHeightM +
    CAROUSEL.horseBaseM +
    horseBob(carouselAngle, slot) +
    CAROUSEL.horse.seatM
  );
}

/**
 * The horse's matrix in the carousel pivot's frame (the instance matrix): on the ring at its slot,
 * as high as its bob, turned to face the way the platform turns (along the ring).
 */
export function horseMatrix(carouselAngle: number, slot: number, out: Matrix4): Matrix4 {
  const around = slotAngle(slot, CAROUSEL.horseCount);
  const y = CAROUSEL.platformHeightM + CAROUSEL.horseBaseM + horseBob(carouselAngle, slot);
  out.makeRotationY(around + QUARTER_TURN);
  return out.setPosition(
    horseRingM(slot) * Math.sin(around),
    y,
    horseRingM(slot) * Math.cos(around),
  );
}

/** The seat of the horse in `slot` in the world: its saddle, facing the way the horse goes. */
export function horseSeatMatrix(carouselAngle: number, slot: number, out: Matrix4): Matrix4 {
  // The pivot (the platform's turn about its middle), the horse on its ring, the saddle on the horse.
  out.makeRotationY(carouselAngle).setPosition(CAROUSEL.center.x, 0, CAROUSEL.center.z);
  horseMatrix(carouselAngle, slot, scratch);
  scratchB.makeTranslation(0, CAROUSEL.horse.seatM, CAROUSEL.horse.seatZ);
  return out.multiply(scratch).multiply(scratchB);
}

/** The seat of the bench in `slot` in the ship pivot's frame (at rest): on the bench, the hull's keel under it. */
export function benchLocal(slot: number, out: Matrix4): Matrix4 {
  return out.makeTranslation(
    benchXOf(slot),
    -SHIP.armM + SHIP.hull.keelM + SHIP.benches.seatM,
    SHIP.benches.z,
  );
}

/** The seat of the bench in `slot` in the world, with the ship swung by `swingRad` about its axle. */
export function benchSeatMatrix(swingRad: number, slot: number, out: Matrix4): Matrix4 {
  out.makeRotationZ(swingRad).setPosition(SHIP.center.x, SHIP.apexY, SHIP.center.z);
  return out.multiply(benchLocal(slot, scratch));
}

const carAt = new Vector3();
const carAhead = new Vector3();
const carBehind = new Vector3();
const carNose = new Vector3();
const carUp = new Vector3();
const carSide = new Vector3();

/** The point (or the way up) of the closed track at `s` metres along it, between its two neighbours. */
function alongTrack(
  list: readonly { x: number; y: number; z: number }[],
  s: number,
  out: Vector3,
): Vector3 {
  const count = list.length;
  const at = (((s / COASTER_LINE.lengthM) % 1) + 1) * count;
  const index = Math.floor(at);
  const from = list[index % count];
  const to = list[(index + 1) % count];
  if (!from || !to) return out.set(0, 0, 0);
  const t = at - index;
  return out.set(
    from.x + (to.x - from.x) * t,
    from.y + (to.y - from.y) * t,
    from.z + (to.z - from.z) * t,
  );
}

/**
 * The matrix of the train's car in `slot` (0 the front one) in the world, with the front car `trainS`
 * metres from the station: on the chord between its wheels, its nose the way the train goes, its top
 * the track's way up.
 */
export function carMatrix(trainS: number, slot: number, out: Matrix4): Matrix4 {
  const { spacingM, halfBaseM, liftM } = COASTER.train;
  const s = trainS - slot * spacingM;
  alongTrack(COASTER_LINE.points, s + halfBaseM, carAhead);
  alongTrack(COASTER_LINE.points, s - halfBaseM, carBehind);
  carNose.subVectors(carAhead, carBehind).normalize();
  alongTrack(COASTER_LINE.ups, s, carUp);
  carSide.crossVectors(carUp, carNose).normalize();
  carUp.crossVectors(carNose, carSide);
  carAt
    .addVectors(carAhead, carBehind)
    .multiplyScalar(1 / 2)
    .addScaledVector(carUp, liftM);
  return out.makeBasis(carSide, carUp, carNose).setPosition(carAt);
}

/** The seat of the train's car in `slot` in the world, facing its nose. */
export function carSeatMatrix(trainS: number, slot: number, out: Matrix4): Matrix4 {
  const { seat } = COASTER.train;
  return carMatrix(trainS, slot, out).multiply(scratch.makeTranslation(0, seat.y, seat.z));
}
