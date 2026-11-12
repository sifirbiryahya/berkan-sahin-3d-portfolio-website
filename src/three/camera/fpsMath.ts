import { degToRad } from "@/lib/geometry";

import { angleDifference, wrapAngle } from "../movement/steering";
import { clamp, damp } from "./rigMath";

/**
 * Pure maths of the first-person room view (docs/adr/0014): no three.js, so it is unit-tested.
 * Headings use the character's convention: yaw 0 looks along +z, a positive yaw turns towards +x;
 * pitch 0 is level, positive looks up.
 */

/** Where the visitor looks. Plain mutable data, shared by the input and the camera. */
export interface RoomLook {
  yaw: number;
  pitch: number;
  /** A pointer is dragging the view: nothing else turns it meanwhile. */
  dragging: boolean;
  /**
   * The heading the view is easing to on its own (a route walk, the turn at its end), until it gets
   * there or the visitor turns it (a drag, a key); null when nothing steers it.
   */
  steer: number | null;
  /**
   * The visitor turned the view during the current route walk: it is theirs until the next route
   * starts (`route` changes), and the walk does not steer it back.
   */
  owned: boolean;
  /** The route walk the view last saw (`PlayerSim.moveVersion`). */
  route: number;
}

export function createRoomLook(yaw: number, route = 0): RoomLook {
  return { yaw, pitch: 0, dragging: false, steer: null, owned: false, route };
}

/** Within this of its heading and level, an eased view has arrived (radians). */
export const LOOK_SETTLED_RAD = 0.002;

/** Whether the view has reached a heading and is level. */
export function lookSettled(look: RoomLook, yaw: number): boolean {
  return (
    Math.abs(angleDifference(look.yaw, yaw)) <= LOOK_SETTLED_RAD &&
    Math.abs(look.pitch) <= LOOK_SETTLED_RAD
  );
}

/**
 * Turns the view by a drag of `dx`, `dy` pixels: the view follows the pointer (dragging right looks
 * right, dragging up looks up). The tilt stops at `pitchLimitRad` either way.
 */
export function applyLook(
  look: RoomLook,
  dx: number,
  dy: number,
  radPerPx: number,
  pitchLimitRad: number,
): void {
  // Turning right is a falling yaw: right of the view is (-cos yaw, 0, sin yaw).
  look.yaw = wrapAngle(look.yaw - dx * radPerPx);
  look.pitch = clamp(look.pitch - dy * radPerPx, -pitchLimitRad, pitchLimitRad);
}

/** The unit vector the view looks along. */
export function lookDirection(look: Pick<RoomLook, "yaw" | "pitch">): {
  x: number;
  y: number;
  z: number;
} {
  const level = Math.cos(look.pitch);
  return {
    x: Math.sin(look.yaw) * level,
    y: Math.sin(look.pitch),
    z: Math.cos(look.yaw) * level,
  };
}

/** The keys held down, by what they do. */
export interface MoveKeys {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  turnLeft: boolean;
  turnRight: boolean;
}

export function createMoveKeys(): MoveKeys {
  return {
    forward: false,
    back: false,
    left: false,
    right: false,
    turnLeft: false,
    turnRight: false,
  };
}

/** Lets go of every key (the window lost the keyboard: no key survives that). */
export function releaseMoveKeys(keys: MoveKeys): void {
  keys.forward = false;
  keys.back = false;
  keys.left = false;
  keys.right = false;
  keys.turnLeft = false;
  keys.turnRight = false;
}

export type MoveAction = keyof MoveKeys;

/**
 * What a key does, by its place on the keyboard (`KeyboardEvent.code`, the same on every layout):
 * W A S D and the up and down arrows walk; the left and right arrows turn.
 */
const KEY_ACTIONS: Readonly<Record<string, MoveAction>> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  KeyD: "right",
  ArrowLeft: "turnLeft",
  ArrowRight: "turnRight",
};

export function moveActionOf(code: string): MoveAction | null {
  return KEY_ACTIONS[code] ?? null;
}

/** Forward and sideways intent from the keys held, each in -1..1 (opposite keys cancel). */
export function moveIntent(keys: MoveKeys): { forward: number; strafe: number } {
  return {
    forward: (keys.forward ? 1 : 0) - (keys.back ? 1 : 0),
    strafe: (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
  };
}

/** Whether any key that walks is held (turning on the spot does not walk). */
export function walksWith(keys: MoveKeys): boolean {
  const { forward, strafe } = moveIntent(keys);
  return forward !== 0 || strafe !== 0;
}

/** One frame of turning with the arrow keys: left turns left (a rising yaw). */
export function stepKeyTurn(look: RoomLook, keys: MoveKeys, rateDegPerS: number, dt: number): void {
  const turn = (keys.turnLeft ? 1 : 0) - (keys.turnRight ? 1 : 0);
  if (turn !== 0) look.yaw = wrapAngle(look.yaw + turn * degToRad(rateDegPerS) * dt);
}

export interface WalkConfig {
  maxSpeedMps: number;
  accelerationMps2: number;
  decelerationMps2: number;
}

/** Position and velocity of the visitor on the floor (metres, metres per second). */
export interface FloorMotion {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

const EPSILON = 1e-9;

/** Moves `value` towards `goal` by at most `step`. */
function approach(value: number, goal: number, step: number): number {
  if (value < goal) return Math.min(goal, value + step);
  return Math.max(goal, value - step);
}

/**
 * One frame of walking with the keys. The velocity eases towards the intent (seen from the view's
 * heading, diagonals no faster than straight) at the acceleration, or towards rest at the
 * deceleration; then the position moves one axis at a time, and an axis whose step would leave the
 * walkable floor is stopped: walking into a wall at an angle slides along it. A visitor who
 * somehow stands outside the walkable floor may always move (out of it). Returns whether it moved.
 */
export function stepFloorWalk(
  motion: FloorMotion,
  intent: { forward: number; strafe: number },
  yaw: number,
  dt: number,
  walk: WalkConfig,
  walkable: (x: number, z: number) => boolean,
): boolean {
  const length = Math.hypot(intent.forward, intent.strafe);
  let goalX = 0;
  let goalZ = 0;
  if (length > EPSILON) {
    const forward = intent.forward / length;
    const strafe = intent.strafe / length;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    // Forward is (sin, cos); right is (-cos, sin).
    goalX = (forward * sin - strafe * cos) * walk.maxSpeedMps;
    goalZ = (forward * cos + strafe * sin) * walk.maxSpeedMps;
  }
  const rate = length > EPSILON ? walk.accelerationMps2 : walk.decelerationMps2;
  // The whole velocity vector eases at one rate, so it turns without speeding up.
  const dvx = goalX - motion.vx;
  const dvz = goalZ - motion.vz;
  const change = Math.hypot(dvx, dvz);
  const step = rate * dt;
  if (change <= step || change < EPSILON) {
    motion.vx = goalX;
    motion.vz = goalZ;
  } else {
    motion.vx = approach(motion.vx, goalX, (Math.abs(dvx) / change) * step);
    motion.vz = approach(motion.vz, goalZ, (Math.abs(dvz) / change) * step);
  }

  const free = !walkable(motion.x, motion.z);
  let moved = false;
  const nextX = motion.x + motion.vx * dt;
  if (Math.abs(motion.vx) > EPSILON) {
    if (free || walkable(nextX, motion.z)) {
      motion.x = nextX;
      moved = true;
    } else {
      motion.vx = 0;
    }
  }
  const nextZ = motion.z + motion.vz * dt;
  if (Math.abs(motion.vz) > EPSILON) {
    if (free || walkable(motion.x, nextZ)) {
      motion.z = nextZ;
      moved = true;
    } else {
      motion.vz = 0;
    }
  }
  return moved;
}

/** One frame of easing the view towards a heading and a tilt (a route walk, the end of one). */
export function easeLook(
  look: RoomLook,
  yaw: number,
  pitch: number,
  turnRate: number,
  pitchRate: number,
  dt: number,
): void {
  look.yaw = wrapAngle(look.yaw + angleDifference(look.yaw, yaw) * (1 - Math.exp(-turnRate * dt)));
  look.pitch = damp(look.pitch, pitch, pitchRate, dt);
}

/** Faces the view along a heading at once, level, with nothing steering it (a placement). */
export function placeLook(look: RoomLook, yaw: number): void {
  look.yaw = yaw;
  look.pitch = 0;
  look.steer = null;
}

/**
 * The visitor took the view over (a drag, a key): nothing steers it any more, and the route walk
 * under way (with the turn at its end) leaves it alone.
 */
export function releaseLook(look: RoomLook): void {
  look.steer = null;
  look.owned = true;
}

export interface AutoLookRates {
  autoTurnRate: number;
  autoPitchRate: number;
}

/**
 * One frame of the view going along with the character on its own: during a route walk it eases
 * to the way the character walks, then to the heading the character turns to at the end (`turnTo`),
 * and finishes that turn even after the character's own turn has snapped home. Under reduced motion
 * it is there at once. Once the visitor turned the view (a drag, a key: `releaseLook`) it is left
 * alone until the next route walk starts (`route`, the character's walk counter, changes).
 */
export function stepAutoLook(
  look: RoomLook,
  character: { moving: boolean; yaw: number },
  turnTo: number | null,
  route: number,
  reducedMotion: boolean,
  rates: AutoLookRates,
  dt: number,
): void {
  if (route !== look.route) {
    look.route = route;
    look.owned = false;
  }
  if (look.dragging || look.owned) {
    look.steer = null;
    return;
  }
  if (character.moving) look.steer = character.yaw;
  else if (turnTo !== null) look.steer = turnTo;
  const steer = look.steer;
  if (steer === null) return;
  if (reducedMotion) {
    look.yaw = steer;
    look.pitch = 0;
  } else {
    easeLook(look, steer, 0, rates.autoTurnRate, rates.autoPitchRate, dt);
  }
  if (!character.moving && turnTo === null && lookSettled(look, steer)) look.steer = null;
}

/** Brings the key walk to rest where the character stands now (a route walk or a placement moved it). */
export function syncFloorMotion(motion: FloorMotion, x: number, z: number, stop: boolean): void {
  motion.x = x;
  motion.z = z;
  if (stop) {
    motion.vx = 0;
    motion.vz = 0;
  }
}
