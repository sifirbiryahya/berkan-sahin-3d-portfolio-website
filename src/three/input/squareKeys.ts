import { CAMERA } from "@/config/camera";
import { degToRad } from "@/lib/geometry";

/**
 * Walking the outdoor world with the keyboard (stage 12A, docs/adr/0019). The camera's angle is
 * fixed, so the keys move the character the way they point on the screen: up is away from the
 * camera, left is left. Keys are read by their place (`KeyboardEvent.code`), so every layout walks
 * the same. Pure: the component in `SquareKeyboardInput.tsx` feeds it the events.
 */
export type ScreenDirection = "up" | "down" | "left" | "right";

const SQUARE_KEYS: Readonly<Record<string, ScreenDirection>> = {
  KeyW: "up",
  ArrowUp: "up",
  KeyS: "down",
  ArrowDown: "down",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
};

export function screenDirectionOf(code: string): ScreenDirection | null {
  return SQUARE_KEYS[code] ?? null;
}

/** Shift (either side) runs. */
export function isRunKey(code: string): boolean {
  return code === "ShiftLeft" || code === "ShiftRight";
}

export interface SquareKeys {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
}

export function createSquareKeys(): SquareKeys {
  return { up: false, down: false, left: false, right: false, run: false };
}

export function releaseSquareKeys(keys: SquareKeys): void {
  keys.up = false;
  keys.down = false;
  keys.left = false;
  keys.right = false;
  keys.run = false;
}

/** Forward (away from the camera) and sideways (to the right) intent, each in -1..1. */
export function squareIntent(keys: SquareKeys): { forward: number; strafe: number } {
  return {
    forward: (keys.up ? 1 : 0) - (keys.down ? 1 : 0),
    strafe: (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
  };
}

/** The same intent written into `out` (the frame loop allocates nothing). */
export function writeSquareIntent(
  keys: SquareKeys,
  out: { forward: number; strafe: number },
): { forward: number; strafe: number } {
  out.forward = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
  out.strafe = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  return out;
}

/** Do the held keys lead anywhere? Two opposite ones do not. Allocates nothing (the frame loop asks). */
export function walksWithSquareKeys(keys: SquareKeys): boolean {
  return keys.up !== keys.down || keys.left !== keys.right;
}

/**
 * The heading "away from the camera" (radians, 0 = +z, the convention of `pointAhead`): the camera
 * at azimuth 0 stands south of the character and looks north (-z).
 */
export function cameraForwardYaw(azimuthDeg: number = CAMERA.azimuthDeg): number {
  return Math.PI - degToRad(azimuthDeg);
}
