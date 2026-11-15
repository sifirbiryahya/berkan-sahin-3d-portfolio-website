import { writeSquareIntent, type SquareKeys } from "../input/squareKeys";
import type { VehicleInput } from "./vehicleSim";

/**
 * Driving with the keys (stage 12E, docs/adr/0020): like walking, the keys point the way they point
 * on the screen: "up" heads away from the camera (north), "left" to the left. The keyboard input
 * writes what is held into a `VehicleControl` every frame while the character drives (it does not
 * stand the character up then); the boat's driver reads it. Pure.
 */
export interface VehicleControl {
  /** -1..1: away from the camera (up) or towards it (down). */
  forward: number;
  /** -1..1: to the left or to the right of the screen. */
  strafe: number;
  boost: boolean;
}

export function createVehicleControl(): VehicleControl {
  return { forward: 0, strafe: 0, boost: false };
}

const intent = { forward: 0, strafe: 0 };

/** Copies what the keys ask for into the control (nothing is allocated). */
export function controlFromKeys(keys: SquareKeys, out: VehicleControl): VehicleControl {
  writeSquareIntent(keys, intent);
  out.forward = intent.forward;
  out.strafe = intent.strafe;
  out.boost = keys.run;
  return out;
}

export function clearControl(control: VehicleControl): void {
  control.forward = 0;
  control.strafe = 0;
  control.boost = false;
}

/** Is any direction held? */
export function isSteering(control: VehicleControl): boolean {
  return control.forward !== 0 || control.strafe !== 0;
}

/**
 * The input the held keys make: the heading they point at (the screen's up is `forwardYaw`, as in
 * the walk of `SquareKeyboardInput`: forward is (sin, cos), right is (-cos, sin) of that yaw) at
 * full throttle, or no throttle when nothing is held. "Down" turns the boat round and drives it
 * towards the camera, it does not reverse.
 */
export function steerInput(
  control: VehicleControl,
  forwardYaw: number,
  out: VehicleInput,
): VehicleInput {
  const length = Math.hypot(control.forward, control.strafe);
  if (length === 0) {
    out.headingX = 0;
    out.headingZ = 0;
    out.throttle = 0;
    out.boost = false;
    return out;
  }
  const forward = control.forward / length;
  const strafe = control.strafe / length;
  const sin = Math.sin(forwardYaw);
  const cos = Math.cos(forwardYaw);
  out.headingX = forward * sin - strafe * cos;
  out.headingZ = forward * cos + strafe * sin;
  out.throttle = 1;
  out.boost = control.boost;
  return out;
}
