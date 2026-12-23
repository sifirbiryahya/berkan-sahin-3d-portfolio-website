import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";

import { SEATING } from "@/config/squareLife";

import type { PlayerMount } from "../character/playerSim";

const standing = new Vector3();
const standingTurn = new Quaternion();
const settledTurn = new Quaternion();
const Y_AXIS = new Vector3(0, 1, 0);

/**
 * Sitting down: over the first `SEATING.sitDownS` the body slides
 * and turns from where the character stood (`from`) onto the place `mount` holds, smoothly. Rewrites
 * `mount` in place; once the time is up it is left as it is. Shared by the seats, the
 * boat and the rides (a station of the gym has its own way on: `exercise/stage.ts`).
 */
export function settleMount(
  mount: PlayerMount,
  from: { x: number; y?: number; z: number; yaw: number },
  elapsedS: number,
): void {
  const t = Math.min(elapsedS / SEATING.sitDownS, 1);
  if (t >= 1) return;
  const eased = MathUtils.smoothstep(t, 0, 1);
  standing.set(from.x, from.y ?? 0, from.z);
  standingTurn.setFromAxisAngle(Y_AXIS, from.yaw);
  mount.position.lerpVectors(standing, mount.position, eased);
  // `slerpQuaternions` copies its first argument into the receiver first: the target must be a copy.
  settledTurn.copy(mount.quaternion);
  mount.quaternion.slerpQuaternions(standingTurn, settledTurn, eased);
}

const mountMatrix = new Matrix4();
const mountTurn = new Matrix4();
const mountSink = new Matrix4();
const mountScale = new Vector3();

/**
 * Where the body of a rider is on a seat: the seat's matrix in the world (where the hips rest), the
 * body turned by `turnRad` about the seat's up to face as the rider does, and sunk by `hipM` so the
 * hips, not the feet, rest on the seat. Writes `mount` in place; shared by the bench, the swing and
 * the seesaw, the boat and the rides, so every seat carries its rider the same way.
 */
export function mountOnSeat(
  mount: PlayerMount,
  seat: Matrix4,
  turnRad: number,
  hipM: number,
): void {
  mountTurn.makeRotationY(turnRad);
  mountSink.makeTranslation(0, -hipM, 0);
  mountMatrix.copy(seat).multiply(mountTurn).multiply(mountSink);
  mountMatrix.decompose(mount.position, mount.quaternion, mountScale);
}
