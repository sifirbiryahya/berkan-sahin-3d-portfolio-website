import {
  BUMPER_AREA,
  BUMPER_BUMP,
  BUMPER_COLORS,
  BUMPER_HOMING,
  BUMPER_PLAYER_COLOR,
  BUMPER_RIVALS,
  BUMPER_SIM,
  BUMPER_VEHICLE,
  type BumperColor,
} from "@/config/lunapark/bumper";
import { AUTOPILOT } from "@/config/pier/boat";
import type { VehicleSpec } from "@/config/vehicleTypes";
import { degToRad } from "@/lib/geometry";

import type { VehicleWorld } from "../collide";
import {
  createVehicleRuntime,
  dockVehicle,
  isDocked,
  stepDriven,
  type VehicleMode,
  type VehicleRuntime,
} from "../vehicleRuntime";
import { stepVehicle, wrapAngle } from "../vehicleSim";
import { createBumperBrain, dazeBrain, think, wakeBrain, type BumperBrain } from "./bumperBrain";

/**
 * The bumper cars' arena (stage 18, docs/adr/0020): the visitor's car and the rivals as plain
 * mutable state, stepped once a frame by `ArenaDriver`. A car's own motion is the simulation every
 * vehicle shares (it goes the way its nose points); what a bump gives it on top of that is a shove
 * (`push`) that dies away, so it can be knocked sideways and backwards. Momentum is kept: two cars
 * weigh the same and trade the speed between them. While the visitor drives, the rivals drive too;
 * otherwise every car goes back to its place and waits. Nothing is allocated per frame.
 */
export interface ArenaCar extends VehicleRuntime {
  color: BumperColor;
  /** Its number among the cars of its colour (they are instances of one mesh). */
  instance: number;
  /** Metres per second on top of its own motion, from bumps. */
  push: { x: number; z: number };
  /** Radians per second it turns from a bump beside its middle. */
  spin: number;
  /** Who drives a rival; null for the visitor's car. */
  brain: BumperBrain | null;
  /** How long it has been on its way back to its place. */
  homingS: number;
  /** Sliding into its place: it is let through (it neither bumps nor is bumped). */
  gliding: boolean;
}

export interface BumperArena {
  /** The car the visitor drives (`life.arena.player`). */
  player: ArenaCar;
  /** Every car, the visitor's first. */
  cars: readonly ArenaCar[];
  /** A round is on: the rivals drive. */
  playing: boolean;
  /** How many times two cars have met hard enough to count. */
  bumps: number;
}

/**
 * The floor as the shared simulation sees it: a little larger than it is. The arena's own wall
 * (`bounceOffWall`) always stops a car first, since it must bounce back and the shared one cannot
 * push a vehicle backwards; the autopilot keeps `detourMarginM` off the edge of its world, so this
 * lets a click right beside the wall be driven to.
 */
const FLOOR: VehicleWorld = {
  area: {
    minX: BUMPER_AREA.minX - AUTOPILOT.detourMarginM,
    maxX: BUMPER_AREA.maxX + AUTOPILOT.detourMarginM,
    minZ: BUMPER_AREA.minZ - AUTOPILOT.detourMarginM,
    maxZ: BUMPER_AREA.maxZ + AUTOPILOT.detourMarginM,
  },
  circles: [],
  rects: [],
};

function createCar(
  spec: VehicleSpec,
  color: BumperColor,
  instance: number,
  brain: BumperBrain | null,
): ArenaCar {
  return {
    ...createVehicleRuntime(spec, FLOOR),
    color,
    instance,
    push: { x: 0, z: 0 },
    spin: 0,
    brain,
    homingS: 0,
    gliding: false,
  };
}

export function createBumperArena(): BumperArena {
  const counts = new Map<BumperColor, number>(BUMPER_COLORS.map((color) => [color, 0]));
  const next = (color: BumperColor): number => {
    const index = counts.get(color) ?? 0;
    counts.set(color, index + 1);
    return index;
  };
  const player = createCar(BUMPER_VEHICLE, BUMPER_PLAYER_COLOR, next(BUMPER_PLAYER_COLOR), null);
  const rivals = BUMPER_RIVALS.map(({ color, x, z, yawDeg }, index) =>
    createCar(
      { ...BUMPER_VEHICLE, dock: { ...BUMPER_VEHICLE.dock, x, z, yawDeg } },
      color,
      next(color),
      createBumperBrain(index),
    ),
  );
  return { player, cars: [player, ...rivals], playing: false, bumps: 0 };
}

/** Is a point on the arena's floor? */
export function isOnArenaFloor(x: number, z: number): boolean {
  const { minX, maxX, minZ, maxZ } = BUMPER_AREA;
  return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
}

function calm(car: ArenaCar): void {
  car.push.x = 0;
  car.push.z = 0;
  car.spin = 0;
  car.homingS = 0;
  car.gliding = false;
}

/** Puts a car in its place, at rest. */
export function parkCar(car: ArenaCar): void {
  dockVehicle(car);
  calm(car);
}

const HALF = 1 / 2;

/** A car's whole velocity: along its nose, and the shove. Written to module scratch. */
const velocity = { x: 0, z: 0 };

function readVelocity(car: ArenaCar): void {
  const { yaw, speed } = car.state;
  velocity.x = Math.sin(yaw) * speed + car.push.x;
  velocity.z = Math.cos(yaw) * speed + car.push.z;
}

/** Gives a car the whole velocity `(x, z)`: what is along its nose is its own speed, the rest a shove. */
function writeVelocity(car: ArenaCar, x: number, z: number): void {
  const { state } = car;
  const sin = Math.sin(state.yaw);
  const cos = Math.cos(state.yaw);
  // It cannot reverse by itself, nor go faster than it can: the rest is the shove's.
  state.speed = Math.min(Math.max(x * sin + z * cos, 0), BUMPER_SIM.maxSpeedMps);
  car.push.x = x - sin * state.speed;
  car.push.z = z - cos * state.speed;
}

/** The wall along one axis: the car is put inside it and the part of its velocity into it turns round. */
function bounceOffWall(car: ArenaCar): void {
  const { state } = car;
  const r = BUMPER_SIM.radiusM;
  const x = Math.min(Math.max(state.x, BUMPER_AREA.minX + r), BUMPER_AREA.maxX - r);
  const z = Math.min(Math.max(state.z, BUMPER_AREA.minZ + r), BUMPER_AREA.maxZ - r);
  if (x === state.x && z === state.z) return;
  readVelocity(car);
  const back = -BUMPER_BUMP.wallRestitution;
  let { x: vx, z: vz } = velocity;
  if ((x - state.x) * vx < 0) vx *= back;
  if ((z - state.z) * vz < 0) vz *= back;
  state.x = x;
  state.z = z;
  writeVelocity(car, vx, vz);
}

/** The shove and the turn of a bump carry the car on, and die away. */
function stepShove(car: ArenaCar, dt: number): void {
  const { state, push } = car;
  const { pushDampPerS, stillPushMps, spinDampPerS, stillSpinRadS } = BUMPER_BUMP;
  if (push.x !== 0 || push.z !== 0) {
    state.x += push.x * dt;
    state.z += push.z * dt;
    const kept = Math.exp(-pushDampPerS * dt);
    push.x *= kept;
    push.z *= kept;
    if (Math.hypot(push.x, push.z) < stillPushMps) {
      push.x = 0;
      push.z = 0;
    }
  }
  if (car.spin !== 0) {
    state.yaw = wrapAngle(state.yaw + car.spin * dt);
    car.spin *= Math.exp(-spinDampPerS * dt);
    if (Math.abs(car.spin) < stillSpinRadS) car.spin = 0;
  }
}

/** Turns a car hit by `impulse` along `(nx, nz)`: a hit beside its nose swings the nose away from it. */
function kick(car: ArenaCar, nx: number, nz: number, impulse: number): void {
  const { yaw } = car.state;
  const side = Math.cos(yaw) * nx - Math.sin(yaw) * nz;
  const { spinPerMps, maxSpinRadS } = BUMPER_BUMP;
  const spin = car.spin + side * impulse * spinPerMps;
  car.spin = Math.min(Math.max(spin, -maxSpinRadS), maxSpinRadS);
}

/**
 * Two cars that touch: pushed apart, and the speed they meet with is traded between them. `fixed`:
 * the second one does not move (a parked rival under reduced motion). Returns how fast they met.
 */
function meet(a: ArenaCar, b: ArenaCar, fixed: boolean): number {
  const reach = BUMPER_SIM.radiusM * 2;
  const dx = b.state.x - a.state.x;
  const dz = b.state.z - a.state.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= reach) return 0;
  // On the very same spot: apart along x.
  const nx = distance > 0 ? dx / distance : 1;
  const nz = distance > 0 ? dz / distance : 0;
  const overlap = reach - distance;
  const share = fixed ? 1 : HALF;
  a.state.x -= nx * overlap * share;
  a.state.z -= nz * overlap * share;
  if (!fixed) {
    b.state.x += nx * overlap * share;
    b.state.z += nz * overlap * share;
  }
  readVelocity(a);
  const ax = velocity.x;
  const az = velocity.z;
  readVelocity(b);
  const bx = velocity.x;
  const bz = velocity.z;
  const closing = (ax - bx) * nx + (az - bz) * nz;
  if (closing <= 0) return 0;
  const impulse = (1 + BUMPER_BUMP.carRestitution) * closing * share;
  writeVelocity(a, ax - impulse * nx, az - impulse * nz);
  if (!fixed) writeVelocity(b, bx + impulse * nx, bz + impulse * nz);
  return closing;
}

/** Every pair of cars that touch, a few rounds, so a crowd in a corner comes apart too. */
function bumpCars(arena: BumperArena, still: boolean): void {
  const { cars } = arena;
  for (let pass = 0; pass < BUMPER_BUMP.passes; pass += 1) {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        if (!a || !b || a.gliding || b.gliding) continue;
        const closing = meet(a, b, still);
        if (closing < BUMPER_BUMP.countedMps) continue;
        arena.bumps += 1;
        if (still) continue;
        const nx = (b.state.x - a.state.x) / (BUMPER_SIM.radiusM * 2);
        const nz = (b.state.z - a.state.z) / (BUMPER_SIM.radiusM * 2);
        kick(a, -nx, -nz, closing);
        kick(b, nx, nz, closing);
        if (a.brain) dazeBrain(a.brain);
        if (b.brain) dazeBrain(b.brain);
      }
    }
    for (const car of cars) if (!car.gliding) bounceOffWall(car);
  }
}

function toward(value: number, goal: number, step: number): number {
  return value < goal ? Math.min(value + step, goal) : Math.max(value - step, goal);
}

/** Is it in its place, at rest and turned the way it parks? */
export function isParked(car: ArenaCar): boolean {
  const { state, spec } = car;
  const turn = wrapAngle(degToRad(spec.dock.yawDeg) - state.yaw);
  return isDocked(car) && Math.abs(turn) <= BUMPER_HOMING.parkedTurnRad;
}

/** The last bit into its place: a slide and a turn, then it is parked. */
function glideHome(car: ArenaCar, dt: number): void {
  const { state, spec } = car;
  const dx = spec.dock.x - state.x;
  const dz = spec.dock.z - state.z;
  const left = Math.hypot(dx, dz);
  const turn = wrapAngle(degToRad(spec.dock.yawDeg) - state.yaw);
  const move = BUMPER_HOMING.glideMps * dt;
  const limit = BUMPER_HOMING.turnRadS * dt;
  state.speed = 0;
  if (left <= move && Math.abs(turn) <= limit) {
    parkCar(car);
    return;
  }
  if (left > 0) {
    const share = Math.min(move / left, 1);
    state.x += dx * share;
    state.z += dz * share;
  }
  state.yaw = wrapAngle(state.yaw + toward(0, turn, limit));
}

/** An empty car on its way back to its place. */
function driveHome(car: ArenaCar, dt: number): void {
  if (isParked(car)) return;
  const { state, spec, input } = car;
  const dx = spec.dock.x - state.x;
  const dz = spec.dock.z - state.z;
  const left = Math.hypot(dx, dz);
  car.homingS += dt;
  if (left <= BUMPER_HOMING.nearM || car.homingS >= BUMPER_HOMING.timeoutS) {
    car.gliding = true;
    glideHome(car, dt);
    return;
  }
  input.headingX = dx;
  input.headingZ = dz;
  // Slower the nearer it is: it can still stop there.
  const stoppable = Math.sqrt(2 * BUMPER_SIM.brakeMps2 * left) / BUMPER_SIM.maxSpeedMps;
  input.throttle = Math.max(BUMPER_HOMING.minThrottle, Math.min(BUMPER_HOMING.throttle, stoppable));
  input.boost = false;
  stepVehicle(state, input, dt, BUMPER_SIM, FLOOR);
}

/**
 * One frame of the arena. `mode` is how the visitor drives (`vehicleModeOf`). Under reduced motion
 * (`still`) only the visitor's car moves: the rivals stand in their places, solid, and an empty car
 * is in its place at once.
 */
export function stepArena(arena: BumperArena, mode: VehicleMode, dt: number, still: boolean): void {
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  const step = Math.min(dt, BUMPER_SIM.maxStepS);
  const { player, cars } = arena;
  const playing = mode !== "idle";
  const starts = playing && !arena.playing;
  arena.playing = playing;
  for (const car of cars) {
    const { brain } = car;
    if (still && (car !== player || !playing)) {
      if (!isParked(car)) parkCar(car);
      continue;
    }
    if (!playing) {
      driveHome(car, step);
    } else {
      car.homingS = 0;
      car.gliding = false;
      if (brain) {
        if (starts) wakeBrain(brain);
        think(brain, car.state, player.state, step, car.input);
        stepVehicle(car.state, car.input, step, BUMPER_SIM, FLOOR);
      } else {
        stepDriven(car, mode, step);
      }
    }
    if (!car.gliding) {
      stepShove(car, step);
      bounceOffWall(car);
    }
  }
  bumpCars(arena, still);
}
