import { Matrix4, type InstancedMesh } from "three";

import { CAROUSEL } from "@/config/lunapark/carousel";
import { COASTER } from "@/config/lunapark/coaster";
import { WHEEL } from "@/config/lunapark/wheel";

import { cabinMatrix, carMatrix, horseMatrix } from "./rideSeats";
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

/** Places the instance of every slot (`rideRuntime.ts`: the slots go to the meshes in turn). */
function placeInstances(
  meshes: readonly InstancedMesh[],
  slots: number,
  angle: number,
  matrixOf: (angle: number, slot: number, out: Matrix4) => Matrix4,
): void {
  for (let slot = 0; slot < slots; slot += 1) {
    const mesh = meshes[slot % meshes.length];
    mesh?.setMatrixAt(Math.floor(slot / meshes.length), matrixOf(angle, slot, scratch));
  }
  for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
}

/** Draws the ride where it is. Returns true when something was written. */
export function applyRidePose(runtime: RideRuntime, force = false): boolean {
  const { pivot, instances } = runtime;
  if (pivot === null) return false;
  const angle = rideAngle(runtime);
  if (!force && drawn.get(runtime) === angle) return false;
  drawn.set(runtime, angle);
  if (runtime.id === "carousel") {
    pivot.rotation.y = angle;
    placeInstances(instances, CAROUSEL.horseCount, angle, horseMatrix);
    return true;
  }
  if (runtime.id === "coaster") {
    // The cars are placed in the world: their pivot stands still at the origin.
    placeInstances(instances, COASTER.train.cars, angle, carMatrix);
    return true;
  }
  pivot.rotation.z = angle;
  if (runtime.id === "wheel") placeInstances(instances, WHEEL.cabinCount, angle, cabinMatrix);
  return true;
}

/** Forget what was drawn (the scene was rebuilt): the next call writes again. */
export function forgetDrawnPose(runtime: RideRuntime): void {
  drawn.delete(runtime);
}
