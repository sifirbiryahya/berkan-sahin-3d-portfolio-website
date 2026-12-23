import { Matrix4, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CAROUSEL, horseRingM } from "@/config/lunapark/carousel";
import { COASTER, COASTER_LINE, COASTER_STATION } from "@/config/lunapark/coaster";
import { SHIP, benchXOf } from "@/config/lunapark/ship";
import { WHEEL } from "@/config/lunapark/wheel";
import { FULL_TURN, degToRad } from "@/lib/geometry";

import {
  benchSeatMatrix,
  cabinMatrix,
  cabinSeatMatrix,
  carMatrix,
  carSeatMatrix,
  horseBob,
  horseMatrix,
  horseSeatMatrix,
  horseSeatY,
} from "./rideSeats";

const STEP_RAD = 0.1;
const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();

function decompose(m: Matrix4): { position: Vector3; rotation: Quaternion } {
  m.decompose(position, rotation, scale);
  return { position, rotation };
}

describe("the wheel's cabins", () => {
  it("stay upright at every angle of the wheel: only their place changes", () => {
    for (let angle = 0; angle < FULL_TURN * 2; angle += STEP_RAD) {
      for (let slot = 0; slot < WHEEL.cabinCount; slot += 1) {
        for (const make of [cabinMatrix, cabinSeatMatrix]) {
          const { rotation: turn } = decompose(make(angle, slot, matrix));
          expect(turn.x).toBeCloseTo(0, 9);
          expect(turn.y).toBeCloseTo(0, 9);
          expect(turn.z).toBeCloseTo(0, 9);
          expect(Math.abs(turn.w)).toBeCloseTo(1, 9);
        }
      }
    }
  });

  it("ride on the wheel's circle, round the hub", () => {
    for (let angle = 0; angle < FULL_TURN; angle += STEP_RAD) {
      const { position: hook } = decompose(cabinMatrix(angle, 0, matrix));
      expect(Math.hypot(hook.x, hook.y)).toBeCloseTo(WHEEL.radiusM, 9);
      expect(hook.z).toBe(0);
    }
  });

  it("hang the lowest cabin's floor a step over the deck, and the topmost near 26 m", () => {
    // Slot 0 at the entrance (wheel angle 0) is at the bottom.
    const { position: seat } = decompose(cabinSeatMatrix(0, 0, matrix));
    const floorTop = WHEEL.hubY - WHEEL.radiusM - WHEEL.cabin.hangM + WHEEL.cabin.floorM;
    expect(floorTop).toBeGreaterThan(WHEEL.deck.topM);
    expect(floorTop).toBeLessThan(WHEEL.deck.topM + 0.8);
    expect(seat.y).toBeCloseTo(floorTop + WHEEL.cabin.benchHeightM, 6);
    // Half a turn on, the same cabin is at the top.
    const { position: top } = decompose(cabinSeatMatrix(Math.PI, 0, matrix));
    expect(top.y).toBeGreaterThan(WHEEL.hubY + WHEEL.radiusM - WHEEL.cabin.hangM);
    expect(WHEEL.hubY + WHEEL.radiusM).toBeGreaterThan(24);
    expect(WHEEL.hubY + WHEEL.radiusM).toBeLessThan(27);
  });

  it("seat the rider inside the cabin: the head clears the roof, the hips lie between its walls", () => {
    const { cabin } = WHEEL;
    // A seated rider: the hat tops the hips by about 1.1 m (the model is drawn 1.3 times larger).
    const seatedHeightM = 1.1;
    const roofUnderside = -cabin.hookBeamM * 2 - cabin.roofM;
    const seatY = -cabin.hangM + cabin.floorM + cabin.benchHeightM;
    expect(seatY + seatedHeightM).toBeLessThan(roofUnderside);
    const { position: seat } = decompose(cabinSeatMatrix(0, 0, matrix));
    expect(Math.abs(seat.z - WHEEL.center.z)).toBeLessThan(cabin.depth / 2);
  });

  it("keep the cabins clear of the two rims (the cabin is narrower than the gap)", () => {
    expect(WHEEL.cabin.depth / 2).toBeLessThan(WHEEL.rimOffsetZ - WHEEL.rimBeamM / 2);
  });
});

describe("the carousel's horses", () => {
  it("stay inside their bob range at every angle: the platform top plus the lift, up to twice the amplitude", () => {
    const low = CAROUSEL.platformHeightM + CAROUSEL.horseBaseM + CAROUSEL.horse.seatM;
    const high = low + CAROUSEL.bob.amplitudeM * 2;
    for (let angle = 0; angle < FULL_TURN * 2; angle += STEP_RAD) {
      for (let slot = 0; slot < CAROUSEL.horseCount; slot += 1) {
        const bob = horseBob(angle, slot);
        expect(bob).toBeGreaterThanOrEqual(0);
        expect(bob).toBeLessThanOrEqual(CAROUSEL.bob.amplitudeM * 2 + 1e-9);
        expect(horseSeatY(angle, slot)).toBeGreaterThanOrEqual(low - 1e-9);
        expect(horseSeatY(angle, slot)).toBeLessThanOrEqual(high + 1e-9);
      }
    }
  });

  it("do not all rise and fall together: neighbours alternate, and each moves as it goes round", () => {
    expect(horseBob(0, 0)).toBeCloseTo(0, 9);
    expect(horseBob(0, 1)).not.toBeCloseTo(horseBob(0, 0), 3);
    const heights = new Set<number>();
    for (let angle = 0; angle < FULL_TURN; angle += STEP_RAD) heights.add(horseBob(angle, 4));
    expect(heights.size).toBeGreaterThan(10);
  });

  it("carry the rider on the ring of the platform, turned with it, and face along the ring", () => {
    for (let angle = 0; angle < FULL_TURN; angle += STEP_RAD) {
      for (let slot = 0; slot < CAROUSEL.horseCount; slot += 1) {
        const { position: seat } = decompose(horseSeatMatrix(angle, slot, matrix));
        // The saddle is a little behind the pole, along the ring.
        expect(Math.hypot(seat.x - CAROUSEL.center.x, seat.z - CAROUSEL.center.z)).toBeCloseTo(
          Math.hypot(horseRingM(slot), CAROUSEL.horse.seatZ),
          9,
        );
        expect(Number.isFinite(seat.y)).toBe(true);
      }
    }
    // The instance matrix (in the pivot's frame) and the seat (in the world) agree at angle 0.
    const local = decompose(horseMatrix(0, 0, matrix)).position.clone();
    const seat = decompose(horseSeatMatrix(0, 0, matrix)).position;
    expect(seat.x).toBeCloseTo(CAROUSEL.center.x + local.x + CAROUSEL.horse.seatZ, 9);
    expect(seat.z).toBeCloseTo(CAROUSEL.center.z + local.z, 9);
    expect(seat.y).toBeCloseTo(local.y + CAROUSEL.horse.seatM, 9);
  });

  it("stands the horse at the entrance (angle 0, the +z side) at the camera's side of the platform", () => {
    const { position: seat } = decompose(horseSeatMatrix(0, 0, matrix));
    expect(seat.z).toBeGreaterThan(CAROUSEL.center.z);
    expect(seat.x).toBeCloseTo(CAROUSEL.center.x + CAROUSEL.horse.seatZ, 9);
  });
});

describe("the ship's benches", () => {
  it("are spread along the hull, inside it", () => {
    for (let slot = 0; slot < SHIP.benches.xs.length; slot += 1) {
      expect(Math.abs(benchXOf(slot))).toBeLessThan(SHIP.hull.lengthM / 2);
      if (slot > 0) {
        expect(benchXOf(slot) - benchXOf(slot - 1)).toBeGreaterThanOrEqual(SHIP.benches.lengthM);
      }
    }
  });

  it("hang from the axle: at rest straight below it, swung they stay one arm's length from it", () => {
    const slot = SHIP.boardingBench;
    // `position` is shared: keep the numbers of the rest pose.
    const rest = decompose(benchSeatMatrix(0, slot, matrix)).position.clone();
    const armM = Math.hypot(rest.x - SHIP.center.x, rest.y - SHIP.apexY);
    expect(rest.x).toBeCloseTo(SHIP.center.x + benchXOf(slot), 9);
    expect(rest.y).toBeCloseTo(SHIP.apexY - SHIP.armM + SHIP.hull.keelM + SHIP.benches.seatM, 9);
    const maxSwing = degToRad(SHIP.motion.maxAmplitudeDeg);
    for (let swing = -maxSwing; swing <= maxSwing; swing += 0.05) {
      const seat = decompose(benchSeatMatrix(swing, slot, matrix)).position;
      const dx = seat.x - SHIP.center.x;
      const dy = seat.y - SHIP.apexY;
      expect(Math.hypot(dx, dy)).toBeCloseTo(armM, 6);
      expect(seat.y).toBeLessThan(SHIP.apexY);
    }
  });

  it("tilt with the swing: the rider leans as the hull does", () => {
    const swing = degToRad(40);
    const { rotation: turn } = decompose(benchSeatMatrix(swing, 2, matrix));
    const euler = new Vector3(0, 1, 0).applyQuaternion(turn);
    // The seat's up has tilted by the swing about z.
    expect(Math.acos(euler.y)).toBeCloseTo(swing, 6);
  });

  it("has no NaN anywhere on the ride", () => {
    for (let swing = -1; swing <= 1; swing += 0.1) {
      for (let slot = 0; slot < SHIP.benches.xs.length; slot += 1) {
        for (const value of benchSeatMatrix(swing, slot, matrix).elements) {
          expect(Number.isFinite(value)).toBe(true);
        }
      }
    }
  });
});

describe("the train's cars", () => {
  const { cars, spacingM, liftM } = COASTER.train;
  const up = () => new Vector3(0, 1, 0).transformDirection(matrix);
  const nose = () => new Vector3(0, 0, 1).transformDirection(matrix);

  it("lie on the track all the way round, a car's length apart, never mirrored", () => {
    for (let s = 0; s < COASTER_LINE.lengthM; s += 0.9) {
      const places: Vector3[] = [];
      for (let slot = 0; slot < cars; slot += 1) {
        carMatrix(s, slot, matrix);
        expect(matrix.determinant()).toBeCloseTo(1, 6);
        const at = new Vector3().setFromMatrixPosition(matrix);
        const nearest = Math.min(
          ...COASTER_LINE.points.map((p) => at.distanceTo(new Vector3(p.x, p.y, p.z))),
        );
        // Near a point of the line: half the way between two of them, the lift and the chord's sag.
        expect(nearest).toBeLessThan(0.3 + liftM + 0.12);
        places.push(at);
      }
      for (let slot = 1; slot < cars; slot += 1) {
        const apart = places[slot]!.distanceTo(places[slot - 1]!);
        expect(apart).toBeGreaterThan(spacingM * 0.8);
        expect(apart).toBeLessThan(spacingM * 1.02);
      }
    }
  });

  it("stand upright at the station, beside the platform, and upside down at the top of the loop", () => {
    carMatrix(0, 0, matrix);
    expect(up().y).toBeGreaterThan(0.95);
    expect(nose().z).toBeLessThan(-0.9);
    const { position: seat } = decompose(carSeatMatrix(0, 0, matrix));
    const { beside } = COASTER_STATION;
    expect(Math.hypot(seat.x - beside.x, seat.z - beside.z)).toBeLessThan(1.6);
    const lowest = Math.min(
      ...Array.from({ length: 240 }, (_, i) => {
        carMatrix((i * COASTER_LINE.lengthM) / 240, 0, matrix);
        return up().y;
      }),
    );
    expect(lowest).toBeLessThan(-0.8);
  });
});
