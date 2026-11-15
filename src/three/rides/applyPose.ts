import { Matrix4 } from "three";

import { CAROUSEL } from "@/config/lunapark/carousel";
import { WHEEL } from "@/config/lunapark/wheel";

import { cabinMatrix, horseMatrix } from "./rideSeats";
import { rideAngle, type RideRuntime } from "./rideRuntime";

/**
 * Writes where a ride is into the built scene (stage 12F): turns the pivot of the wheel, the
 * carousel or the ship and places the cabins and the horses (instances) where the ride has got to.
 * The seats the riders sit on are computed from the same state by `rideSeats.ts`, so the body and
 * what it sits on always agree. Nothing is allocated; nothing is written when the ride has not
 * moved since the last write.
 */

const scratch = new Matrix4();

/** The angle last written to the scene, per ride runtime (so an unchanged ride writes nothing). */
const drawn = new WeakMap<RideRuntime, number>();

/** Draws the ride where it is. Returns true when something was written. */
export function applyRidePose(runtime: RideRuntime, force = false): boolean {
  const { pivot, instances } = runtime;
  if (pivot === null) return false;
  const angle = rideAngle(runtime);
  if (!force && drawn.get(runtime) === angle) return false;
  drawn.set(runtime, angle);
  if (runtime.id === "carousel") {
    pivot.rotation.y = angle;
    if (instances) {
      for (let slot = 0; slot < CAROUSEL.horseCount; slot += 1) {
        instances.setMatrixAt(slot, horseMatrix(angle, slot, scratch));
      }
      instances.instanceMatrix.needsUpdate = true;
    }
    return true;
  }
  pivot.rotation.z = angle;
  if (runtime.id === "wheel" && instances) {
    for (let slot = 0; slot < WHEEL.cabinCount; slot += 1) {
      instances.setMatrixAt(slot, cabinMatrix(angle, slot, scratch));
    }
    instances.instanceMatrix.needsUpdate = true;
  }
  return true;
}

/** Forget what was drawn (the scene was rebuilt): the next call writes again. */
export function forgetDrawnPose(runtime: RideRuntime): void {
  drawn.delete(runtime);
}
