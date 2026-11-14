import { MathUtils, Quaternion, Vector3 } from "three";

import { SEATING } from "@/config/squareLife";

import type { PlayerMount } from "../character/playerSim";

const standing = new Vector3();
const standingTurn = new Quaternion();
const settledTurn = new Quaternion();
const Y_AXIS = new Vector3(0, 1, 0);

/**
 * Sitting down, or taking a station of the gym: over the first `SEATING.sitDownS` the body slides
 * and turns from where the character stood (`from`) onto the place `mount` holds, smoothly. Rewrites
 * `mount` in place; once the time is up it is left as it is. Shared by the seats and the stations
 * so both settle the same way.
 */
export function settleMount(
  mount: PlayerMount,
  from: { x: number; z: number; yaw: number },
  elapsedS: number,
): void {
  const t = Math.min(elapsedS / SEATING.sitDownS, 1);
  if (t >= 1) return;
  const eased = MathUtils.smoothstep(t, 0, 1);
  standing.set(from.x, 0, from.z);
  standingTurn.setFromAxisAngle(Y_AXIS, from.yaw);
  mount.position.lerpVectors(standing, mount.position, eased);
  // `slerpQuaternions` copies its first argument into the receiver first: the target must be a copy.
  settledTurn.copy(mount.quaternion);
  mount.quaternion.slerpQuaternions(standingTurn, settledTurn, eased);
}
